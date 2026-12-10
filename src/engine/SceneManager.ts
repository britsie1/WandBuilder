import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { pass } from 'three/tsl';
import {
  ACESFilmicToneMapping,
  Color,
  DirectionalLight,
  HemisphereLight,
  PerspectiveCamera,
  PMREMGenerator,
  PointLight,
  PostProcessing,
  Scene,
  Vector3,
  WebGPURenderer,
} from 'three/webgpu';
import { MATERIAL_BY_ID } from '../data/materialsCatalog';
import { getCoreVariant } from '../data/partsCatalog';
import { WandAssembler } from '../geometry/WandAssembler';
import {
  getMaterialFeatureSignature,
  normalizeGlowBrightness,
  resolveCoreColors,
} from '../materials/materialFactory';
import { hasProceduralTextures } from '../materials/proceduralTextures';
import type { CameraFocusTarget, WandConfig } from '../types/wand';
import { MagicEffects } from './MagicEffects';
import { WorkshopEnvironment } from './WorkshopEnvironment';
import { WorkshopPedestal } from './WorkshopPedestal';

export type RendererBackendName = 'WebGPU' | 'WebGL2';

export class SceneManager {
  private container: HTMLElement;
  private renderer!: WebGPURenderer;
  private scene!: Scene;
  private camera!: PerspectiveCamera;
  private controls!: OrbitControls;
  private postProcessing: PostProcessing | null = null;

  public readonly assembler = new WandAssembler();
  private magicEffects = new MagicEffects();
  private workshopEnv: WorkshopEnvironment | null = null;
  private workshopPedestal: WorkshopPedestal | null = null;

  private candleKeyLight!: PointLight;
  private candleWarmLight!: PointLight;
  private coreGlowLight!: PointLight;
  private rimLight!: DirectionalLight;

  private autoOrbit = true;
  private xrayTarget = 0;
  private xrayCurrent = 0;
  private backendName: RendererBackendName = 'WebGL2';

  // Camera focus tweening
  private focusAnimating = false;
  private focusProgress = 0;
  private focusStartCam = new Vector3();
  private focusEndCam = new Vector3();
  private focusStartTarget = new Vector3();
  private focusEndTarget = new Vector3();

  private lastTime = performance.now();
  private elapsed = 0;
  private pendingCaptureResolve: ((blob: Blob | null) => void) | null = null;
  private warmedMaterialSignatures = new Set<string>();
  private postRenderResolvers: Array<() => void> = [];
  private isDisposed = false;

  constructor(container: HTMLElement) {
    this.container = container;
  }

  public async init(initialConfig: WandConfig): Promise<RendererBackendName> {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;

    this.scene = new Scene();
    this.scene.background = new Color('#3b333d');

    this.camera = new PerspectiveCamera(38, width / height, 0.1, 150);
    this.camera.position.set(9.2, 2.5, 26.5);

    this.renderer = new WebGPURenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;

    await this.renderer.init();

    const backend = (this.renderer as unknown as { backend?: { isWebGPUBackend?: boolean } })
      .backend;
    this.backendName = backend?.isWebGPUBackend === true ? 'WebGPU' : 'WebGL2';

    this.container.appendChild(this.renderer.domElement);

    // Out-of-focus arcane room backdrop + matching PMREM reflections
    this.workshopEnv = new WorkshopEnvironment();
    this.scene.background = this.workshopEnv.backgroundTexture;
    this.scene.backgroundBlurriness = 0;
    this.scene.backgroundIntensity = 1.0;

    try {
      const pmrem = new PMREMGenerator(this.renderer);
      try {
        const equirectPmrem = pmrem as PMREMGenerator & {
          fromEquirectangularAsync: (
            tex: WorkshopEnvironment['environmentTexture'],
          ) => Promise<{ texture: Scene['environment'] }>;
        };
        const envTarget = await equirectPmrem.fromEquirectangularAsync(
          this.workshopEnv.environmentTexture,
        );
        this.scene.environment = envTarget.texture;
        this.scene.environmentIntensity = 0.95;
      } catch {
        const envTarget = await pmrem.fromSceneAsync(new RoomEnvironment(), 0.04);
        this.scene.environment = envTarget.texture;
        this.scene.environmentIntensity = 0.85;
      }
      pmrem.dispose();
    } catch {
      // Fallback: lights alone still illuminate cleanly
    }

    this.scene.add(this.workshopEnv.bokehGroup);
    this.workshopPedestal = new WorkshopPedestal();
    this.scene.add(this.workshopPedestal.group);
    this.setupLighting();
    this.setupControls();

    this.scene.add(this.assembler.rootGroup);
    this.scene.add(this.magicEffects.group);
    this.applyWandConfig(initialConfig, false);

    // Post-processing bloom (safe fallback to direct render if unsupported)
    try {
      const pp = new PostProcessing(this.renderer);
      const scenePass = pass(this.scene, this.camera);
      const scenePassColor = scenePass.getTextureNode('output');
      const bloomPass = bloom(scenePassColor, 0.34, 0.5, 0.9);
      pp.outputNode = scenePassColor.add(bloomPass);
      this.postProcessing = pp;
    } catch {
      this.postProcessing = null;
    }

    window.addEventListener('resize', this.handleResize);
    this.renderer.setAnimationLoop(this.animate);

    return this.backendName;
  }

  private setupLighting(): void {
    const hemi = new HemisphereLight('#fff2dc', '#4b3e4f', 0.95);
    this.scene.add(hemi);

    // Warm flickering workshop candle key light
    this.candleKeyLight = new PointLight('#ffbb6e', 28, 40, 1.35);
    this.candleKeyLight.position.set(-4.5, 4.5, 6.5);
    this.scene.add(this.candleKeyLight);

    // Secondary amber lantern fill from lower right
    this.candleWarmLight = new PointLight('#ff9345', 16, 32, 1.4);
    this.candleWarmLight.position.set(6.0, -2.2, 5.4);
    this.scene.add(this.candleWarmLight);

    // Cool daylight/astral rim light matching arched windows to carve silhouettes
    this.rimLight = new DirectionalLight('#a8c4ff', 2.7);
    this.rimLight.position.set(-4.5, 6.5, -9);
    this.scene.add(this.rimLight);

    // Dynamic core-colored light anchored near tip/joint
    this.coreGlowLight = new PointLight('#ff7b29', 9, 18, 1.6);
    this.coreGlowLight.position.set(5.5, 1.4, 0.6);
    this.scene.add(this.coreGlowLight);
  }

  private setupControls(): void {
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(3.6, -1.4, 0);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.065;
    this.controls.minDistance = 2.6;
    this.controls.maxDistance = 36;
    this.controls.maxPolarAngle = Math.PI * 0.88;
    this.controls.minPolarAngle = Math.PI * 0.12;
    this.controls.autoRotate = this.autoOrbit;
    this.controls.autoRotateSpeed = 0.6;

    // Cancel camera tween if user manually grabs orbit
    this.controls.addEventListener('start', () => {
      this.focusAnimating = false;
    });
  }

  public willConfigTriggerSlowUpdate(config: WandConfig): boolean {
    const outerCats = ['pommel', 'handle', 'joint', 'tip'] as const;
    for (const cat of outerCats) {
      const matDef = MATERIAL_BY_ID[config[cat].materialId];
      if (!matDef) continue;
      if (!this.warmedMaterialSignatures.has(getMaterialFeatureSignature(matDef))) {
        return true;
      }
    }

    const uncachedMats = new Set<string>();
    for (const cat of ['pommel', 'handle', 'joint', 'tip'] as const) {
      const matId = config[cat].materialId;
      if (matId && !hasProceduralTextures(matId)) {
        uncachedMats.add(matId);
      }
    }
    return uncachedMats.size >= 2;
  }

  public markConfigWarmed(config: WandConfig): void {
    for (const cat of ['pommel', 'handle', 'joint', 'tip'] as const) {
      const matDef = MATERIAL_BY_ID[config[cat].materialId];
      if (matDef) {
        this.warmedMaterialSignatures.add(getMaterialFeatureSignature(matDef));
      }
    }
  }

  public waitForNextRenderedFrame(): Promise<void> {
    if (this.isDisposed) return Promise.resolve();
    return new Promise((resolve) => {
      this.postRenderResolvers.push(resolve);
    });
  }

  private syncCoreAtmosphere(config: WandConfig): void {
    const core = getCoreVariant(config.core.variantId);
    const resolved = resolveCoreColors(core, config.core.glowColor);
    const glowBrightness = normalizeGlowBrightness(config.core.glowBrightness);

    this.magicEffects.setCoreStyle(core, config.core.glowColor, glowBrightness);
    this.workshopPedestal?.setCoreAppearance(resolved.primaryHex, glowBrightness);
    this.coreGlowLight.color.set(resolved.primaryHex);
    this.coreGlowLight.intensity = 9 * glowBrightness;
  }

  public applyWandConfig(config: WandConfig, withBurst = true): void {
    this.assembler.rebuild(config);
    this.syncCoreAtmosphere(config);
    this.syncTipPositions();
    if (withBurst) {
      this.magicEffects.triggerEnchantBurst();
    }
  }

  public applyWandAppearance(config: WandConfig): void {
    this.assembler.applyAppearance(config);
    this.syncCoreAtmosphere(config);
  }

  public applyWandMorphs(config: WandConfig): void {
    this.assembler.applyMorphs(config);
    this.assembler.rootGroup.updateMatrixWorld(true);
    this.syncTipPositions();
  }

  public setXRay(enabled: boolean): void {
    this.xrayTarget = enabled ? 1 : 0;
  }

  public isXRayEnabled(): boolean {
    return this.xrayTarget > 0.5;
  }

  public setAutoOrbit(enabled: boolean): void {
    this.autoOrbit = enabled;
    if (this.controls) {
      this.controls.autoRotate = enabled;
    }
  }

  public focusOn(target: CameraFocusTarget): void {
    const floatY = this.assembler.rootGroup.position.y;
    const targetPoint = new Vector3();
    let offset = new Vector3(0.5, 2.2, 13.8);

    switch (target) {
      case 'pommel':
        targetPoint.copy(this.assembler.pommelCenterLocal);
        offset = new Vector3(-1.4, 0.9, 3.6);
        break;
      case 'handle':
        targetPoint.copy(this.assembler.handleCenterLocal);
        offset = new Vector3(-0.6, 1.1, 5.2);
        break;
      case 'joint':
        targetPoint.copy(this.assembler.jointCenterLocal);
        offset = new Vector3(0.4, 0.9, 3.5);
        break;
      case 'tip':
        targetPoint.copy(this.assembler.tipCenterLocal);
        offset = new Vector3(1.8, 1.2, 5.4);
        break;
      case 'full':
      default:
        targetPoint.set(3.6, -1.4, 0);
        offset = new Vector3(5.6, 3.9, 26.5);
        break;
    }

    targetPoint.y += floatY;
    this.focusStartCam.copy(this.camera.position);
    this.focusEndCam.copy(targetPoint).add(offset);
    this.focusStartTarget.copy(this.controls.target);
    this.focusEndTarget.copy(targetPoint);
    this.focusProgress = 0;
    this.focusAnimating = true;
  }

  public async capturePngBlob(): Promise<Blob | null> {
    return new Promise((resolve) => {
      this.pendingCaptureResolve = resolve;
    });
  }

  private syncTipPositions(): void {
    const tipWorld = this.assembler.tipApexLocal
      .clone()
      .applyMatrix4(this.assembler.rootGroup.matrixWorld);
    this.magicEffects.setTipWorldPosition(tipWorld);
    this.coreGlowLight.position.copy(tipWorld).add(new Vector3(0, 0.25, 0.65));
  }

  private handleResize = (): void => {
    if (this.isDisposed) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  private animate = (): void => {
    if (this.isDisposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.elapsed += dt;

    // Gentle arcane levitation & subtle breathing roll
    this.assembler.rootGroup.position.y = Math.sin(this.elapsed * 1.15) * 0.16;
    this.assembler.rootGroup.rotation.x = Math.sin(this.elapsed * 0.7) * 0.04;
    this.assembler.rootGroup.updateMatrixWorld();
    this.syncTipPositions();

    // Animate core & astrolabe joint
    this.assembler.updateAnimations(this.elapsed, dt);

    // Smooth X-Ray transition
    if (Math.abs(this.xrayTarget - this.xrayCurrent) > 0.002) {
      this.xrayCurrent += (this.xrayTarget - this.xrayCurrent) * Math.min(1, dt * 8);
      if (Math.abs(this.xrayTarget - this.xrayCurrent) <= 0.002) {
        this.xrayCurrent = this.xrayTarget;
      }
      this.assembler.applyXRay(this.xrayCurrent);
    }

    // Candle flicker
    this.candleKeyLight.intensity =
      28 + Math.sin(this.elapsed * 7.3) * 1.2 + Math.cos(this.elapsed * 13.1) * 0.65;
    this.candleWarmLight.intensity = 16 + Math.sin(this.elapsed * 5.9 + 1.2) * 0.85;

    // Camera focus tweening
    if (this.focusAnimating) {
      this.focusProgress = Math.min(1, this.focusProgress + dt * 2.1);
      const ease = 1 - Math.pow(1 - this.focusProgress, 3);
      this.camera.position.lerpVectors(this.focusStartCam, this.focusEndCam, ease);
      this.controls.target.lerpVectors(this.focusStartTarget, this.focusEndTarget, ease);
      if (this.focusProgress >= 1) {
        this.focusAnimating = false;
      }
    }

    this.controls.update();
    this.magicEffects.update(this.elapsed, dt);
    this.workshopEnv?.update(this.elapsed);
    this.workshopPedestal?.update(this.elapsed, this.assembler.rootGroup.position.y);

    if (this.postProcessing) {
      try {
        this.postProcessing.render();
      } catch {
        this.postProcessing = null;
        this.renderer.render(this.scene, this.camera);
      }
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    if (this.pendingCaptureResolve) {
      const resolve = this.pendingCaptureResolve;
      this.pendingCaptureResolve = null;
      this.renderer.domElement.toBlob((blob) => resolve(blob), 'image/png');
    }

    if (this.postRenderResolvers.length > 0) {
      const resolvers = this.postRenderResolvers.splice(0, this.postRenderResolvers.length);
      for (const resolve of resolvers) resolve();
    }
  };

  public dispose(): void {
    this.isDisposed = true;
    if (this.postRenderResolvers.length > 0) {
      const resolvers = this.postRenderResolvers.splice(0, this.postRenderResolvers.length);
      for (const resolve of resolvers) resolve();
    }
    window.removeEventListener('resize', this.handleResize);
    this.renderer.setAnimationLoop(null);
    this.assembler.dispose();
    this.controls?.dispose();
    this.workshopEnv?.dispose();
    this.workshopPedestal?.dispose();
    this.postProcessing?.dispose();
    this.renderer?.dispose();
  }
}
