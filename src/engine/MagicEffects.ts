import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Points,
  PointsMaterial,
  RingGeometry,
  Sprite,
  SpriteMaterial,
  Vector3,
} from 'three/webgpu';
import { getAstrolabeRingTexture, getGlowSpriteTexture } from '../materials/proceduralTextures';
import { normalizeGlowBrightness, resolveCoreColors } from '../materials/materialFactory';
import type { CoreVariant, ParticleStyle } from '../types/wand';

interface TipParticle {
  pos: Vector3;
  vel: Vector3;
  life: number;
  maxLife: number;
  phase: number;
  isSecondary: boolean;
}

export class MagicEffects {
  public readonly group = new Group();
  private readonly dustCount = 240;
  private readonly tipCount = 150;

  private dustPositions!: Float32Array;
  private dustPhases!: Float32Array;
  private dustGeom!: BufferGeometry;

  private tipPositions!: Float32Array;
  private tipColors!: Float32Array;
  private tipGeom!: BufferGeometry;
  private tipParticles: TipParticle[] = [];

  private tipGlowInner!: Sprite;
  private tipGlowOuter!: Sprite;
  private tipGlowMatInner!: SpriteMaterial;
  private tipGlowMatOuter!: SpriteMaterial;

  private pedestalGroup = new Group();
  private outerRingMesh!: Mesh;
  private innerRingMesh!: Mesh;
  private innerRingMat!: MeshBasicMaterial;
  private pedestalGlowMat!: MeshBasicMaterial;
  private tipPointsMat!: PointsMaterial;

  private tipWorldPos = new Vector3(6, 1.5, 0);
  private primaryColor = new Color('#ff7b29');
  private secondaryColor = new Color('#ffd466');
  private glowBrightness = 1;
  private particleStyle: ParticleStyle = 'embers';
  private swapBurstTimer = 0;

  constructor() {
    this.group.name = 'WorkshopMagicEffects';
    this.initAmbientDust();
    this.initTipParticles();
    this.initTipGlow();
    this.initAstrolabePedestal();
  }

  private initAmbientDust(): void {
    const tex = getGlowSpriteTexture();
    this.dustPositions = new Float32Array(this.dustCount * 3);
    this.dustPhases = new Float32Array(this.dustCount);

    for (let i = 0; i < this.dustCount; i++) {
      this.dustPositions[i * 3] = (Math.random() - 0.5) * 26;
      this.dustPositions[i * 3 + 1] = (Math.random() - 0.5) * 14;
      this.dustPositions[i * 3 + 2] = (Math.random() - 0.5) * 18 - 1;
      this.dustPhases[i] = Math.random() * Math.PI * 2;
    }

    this.dustGeom = new BufferGeometry();
    this.dustGeom.setAttribute('position', new BufferAttribute(this.dustPositions, 3));

    const dustMat = new PointsMaterial({
      size: 0.14,
      map: tex,
      color: new Color('#f6c978'),
      transparent: true,
      opacity: 0.55,
      blending: AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });

    const points = new Points(this.dustGeom, dustMat);
    points.name = 'WorkshopDustMotes';
    this.group.add(points);
  }

  private initTipParticles(): void {
    const tex = getGlowSpriteTexture();
    this.tipPositions = new Float32Array(this.tipCount * 3);
    this.tipColors = new Float32Array(this.tipCount * 3);

    for (let i = 0; i < this.tipCount; i++) {
      const p: TipParticle = {
        pos: new Vector3(),
        vel: new Vector3(),
        life: Math.random() * 1.8,
        maxLife: 1.0 + Math.random() * 1.1,
        phase: Math.random() * Math.PI * 2,
        isSecondary: i % 3 === 0,
      };
      this.respawnTipParticle(p);
      this.tipParticles.push(p);
    }

    this.tipGeom = new BufferGeometry();
    this.tipGeom.setAttribute('position', new BufferAttribute(this.tipPositions, 3));
    this.tipGeom.setAttribute('color', new BufferAttribute(this.tipColors, 3));

    const tipMat = new PointsMaterial({
      size: 0.24,
      map: tex,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      blending: AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.tipPointsMat = tipMat;

    const points = new Points(this.tipGeom, tipMat);
    points.name = 'WandTipParticles';
    this.group.add(points);
  }

  private initTipGlow(): void {
    const tex = getGlowSpriteTexture();
    this.tipGlowMatInner = new SpriteMaterial({
      map: tex,
      color: this.secondaryColor.clone(),
      transparent: true,
      opacity: 0.9,
      blending: AdditiveBlending,
      depthWrite: false,
    });
    this.tipGlowMatOuter = new SpriteMaterial({
      map: tex,
      color: this.primaryColor.clone(),
      transparent: true,
      opacity: 0.48,
      blending: AdditiveBlending,
      depthWrite: false,
    });

    this.tipGlowInner = new Sprite(this.tipGlowMatInner);
    this.tipGlowInner.scale.set(0.65, 0.65, 1);
    this.tipGlowOuter = new Sprite(this.tipGlowMatOuter);
    this.tipGlowOuter.scale.set(1.85, 1.85, 1);

    this.group.add(this.tipGlowOuter, this.tipGlowInner);
  }

  private initAstrolabePedestal(): void {
    const ringTex = getAstrolabeRingTexture();

    const outerMat = new MeshBasicMaterial({
      map: ringTex,
      color: new Color('#e8c170'),
      transparent: true,
      opacity: 0.44,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
    });
    this.outerRingMesh = new Mesh(new PlaneGeometry(10.5, 10.5), outerMat);
    this.outerRingMesh.rotation.x = -Math.PI / 2;

    const innerMat = new MeshBasicMaterial({
      map: ringTex,
      color: new Color('#ff9b42'),
      transparent: true,
      opacity: 0.34,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
    });
    this.innerRingMat = innerMat;
    this.innerRingMesh = new Mesh(new PlaneGeometry(6.8, 6.8), innerMat);
    this.innerRingMesh.rotation.x = -Math.PI / 2;
    this.innerRingMesh.position.y = 0.04;

    this.pedestalGlowMat = new MeshBasicMaterial({
      color: new Color('#ff7b29'),
      transparent: true,
      opacity: 0.28,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
    });
    const haloRing = new Mesh(new RingGeometry(2.6, 2.75, 64), this.pedestalGlowMat);
    haloRing.rotation.x = -Math.PI / 2;
    haloRing.position.y = 0.02;

    this.pedestalGroup.position.y = -3.35;
    this.pedestalGroup.add(this.outerRingMesh, this.innerRingMesh, haloRing);
    this.group.add(this.pedestalGroup);
  }

  public setCoreStyle(
    core: CoreVariant,
    glowColor?: string | null,
    glowBrightness = 1,
  ): void {
    const resolved = resolveCoreColors(core, glowColor);
    this.primaryColor.copy(resolved.primary);
    this.secondaryColor.copy(resolved.secondary);
    this.glowBrightness = normalizeGlowBrightness(glowBrightness);
    this.particleStyle = core.particleStyle;

    this.tipGlowMatInner.color.copy(this.secondaryColor);
    this.tipGlowMatOuter.color.copy(this.primaryColor);
    this.pedestalGlowMat.color.copy(this.primaryColor);
    this.innerRingMat.color.copy(this.primaryColor);
  }

  public setTipWorldPosition(pos: Vector3): void {
    this.tipWorldPos.copy(pos);
    this.tipGlowInner.position.copy(pos);
    this.tipGlowOuter.position.copy(pos);
  }

  public triggerEnchantBurst(): void {
    this.swapBurstTimer = 1.0;
    for (let i = 0; i < Math.min(48, this.tipCount); i++) {
      const p = this.tipParticles[i];
      p.life = 0;
      p.maxLife = 0.75 + Math.random() * 0.55;
      p.pos.copy(this.tipWorldPos);
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 1.6 + Math.random() * 2.2;
      p.vel.set(
        Math.sin(phi) * Math.cos(theta) * speed,
        Math.cos(phi) * speed + 0.6,
        Math.sin(phi) * Math.sin(theta) * speed,
      );
    }
  }

  private respawnTipParticle(p: TipParticle): void {
    p.life = 0;
    p.maxLife = 0.9 + Math.random() * 1.1;
    const jitter = 0.09;
    p.pos.set(
      this.tipWorldPos.x + (Math.random() - 0.5) * jitter,
      this.tipWorldPos.y + (Math.random() - 0.5) * jitter,
      this.tipWorldPos.z + (Math.random() - 0.5) * jitter,
    );

    const a = Math.random() * Math.PI * 2;
    switch (this.particleStyle) {
      case 'embers':
        p.vel.set(Math.cos(a) * 0.35, 0.75 + Math.random() * 0.85, Math.sin(a) * 0.35);
        break;
      case 'lightning':
        p.vel.set((Math.random() - 0.5) * 2.4, (Math.random() - 0.5) * 2.4, (Math.random() - 0.5) * 2.4);
        p.maxLife = 0.35 + Math.random() * 0.4;
        break;
      case 'stars':
      case 'motes':
        p.vel.set(Math.cos(a) * 0.55, (Math.random() - 0.3) * 0.45, Math.sin(a) * 0.55);
        break;
      case 'petals':
        p.vel.set(Math.cos(a) * 0.45, 0.25 - Math.random() * 0.35, Math.sin(a) * 0.45);
        break;
      case 'bubbles':
        p.vel.set(Math.cos(a) * 0.25, 0.5 + Math.random() * 0.65, Math.sin(a) * 0.25);
        break;
      case 'smoke':
        p.vel.set(Math.cos(a) * 0.22, 0.42 + Math.random() * 0.35, Math.sin(a) * 0.22);
        p.maxLife = 1.4 + Math.random() * 1.0;
        break;
      default:
        p.vel.set(Math.cos(a) * 0.6, 0.45 + Math.random() * 0.55, Math.sin(a) * 0.6);
        break;
    }
  }

  public update(elapsed: number, dt: number): void {
    // 1. Update ambient workshop dust motes
    const dPos = this.dustGeom.getAttribute('position') as BufferAttribute;
    for (let i = 0; i < this.dustCount; i++) {
      const ph = this.dustPhases[i];
      let y = this.dustPositions[i * 3 + 1] + dt * 0.16;
      const x = this.dustPositions[i * 3] + Math.sin(elapsed * 0.45 + ph) * dt * 0.14;
      if (y > 7) y = -7;
      this.dustPositions[i * 3] = x;
      this.dustPositions[i * 3 + 1] = y;
    }
    dPos.needsUpdate = true;

    // 2. Update tip particles
    const tPos = this.tipGeom.getAttribute('position') as BufferAttribute;
    const tCol = this.tipGeom.getAttribute('color') as BufferAttribute;

    const b = this.glowBrightness;
    const particleGain = fadeOrScale(b);

    for (let i = 0; i < this.tipCount; i++) {
      const p = this.tipParticles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.respawnTipParticle(p);
      }

      const norm = p.life / p.maxLife;
      const fade = Math.sin(norm * Math.PI) * particleGain;

      // Gentle swirl for stars/wisps/petals
      if (
        this.particleStyle === 'stars' ||
        this.particleStyle === 'wisps' ||
        this.particleStyle === 'petals'
      ) {
        const swirl = 1.6 * dt;
        const dx = p.pos.x - this.tipWorldPos.x;
        const dz = p.pos.z - this.tipWorldPos.z;
        p.pos.x += -dz * swirl;
        p.pos.z += dx * swirl;
      }

      p.pos.addScaledVector(p.vel, dt);

      this.tipPositions[i * 3] = p.pos.x;
      this.tipPositions[i * 3 + 1] = p.pos.y;
      this.tipPositions[i * 3 + 2] = p.pos.z;

      const c = p.isSecondary ? this.secondaryColor : this.primaryColor;
      this.tipColors[i * 3] = c.r * fade;
      this.tipColors[i * 3 + 1] = c.g * fade;
      this.tipColors[i * 3 + 2] = c.b * fade;
    }
    tPos.needsUpdate = true;
    tCol.needsUpdate = true;
    this.tipPointsMat.opacity = b <= 0.01 ? 0 : Math.min(1, 0.92 * Math.min(1.25, b));

    // 3. Pulse tip glow + swap burst flare
    if (this.swapBurstTimer > 0) {
      this.swapBurstTimer = Math.max(0, this.swapBurstTimer - dt * 1.8);
    }
    const pulse = 1 + Math.sin(elapsed * 3.8) * 0.14 + this.swapBurstTimer * 0.85;
    const glowVisible = b > 0.01;
    const glowScale = glowVisible ? (0.75 + 0.25 * b) * pulse : 0.001;
    this.tipGlowInner.visible = glowVisible;
    this.tipGlowOuter.visible = glowVisible;
    this.tipGlowInner.scale.set(0.65 * glowScale, 0.65 * glowScale, 1);
    this.tipGlowOuter.scale.set(1.85 * glowScale, 1.85 * glowScale, 1);
    this.tipGlowMatInner.opacity = Math.min(1, (0.85 + this.swapBurstTimer * 0.15) * b);
    this.tipGlowMatOuter.opacity = Math.min(0.95, (0.42 + this.swapBurstTimer * 0.35) * b);

    // 4. Rotate hovering astrolabe pedestal rings
    this.outerRingMesh.rotation.z += dt * 0.08;
    this.innerRingMesh.rotation.z -= dt * 0.14;
    this.pedestalGlowMat.opacity = Math.min(0.75, (0.24 + Math.sin(elapsed * 2.0) * 0.06) * b);
    this.innerRingMat.opacity = Math.min(0.75, 0.34 * b);
  }
}

function fadeOrScale(b: number): number {
  return b <= 0.01 ? 0 : Math.min(1.8, b);
}
