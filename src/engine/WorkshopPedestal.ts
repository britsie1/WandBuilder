import {
  AdditiveBlending,
  CanvasTexture,
  Color,
  Group,
  LatheGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  NoColorSpace,
  NormalBlending,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
  TorusGeometry,
  Vector2,
} from 'three/webgpu';

const TABLE_TOP_Y = -3.45;
const TABLE_INLAY_Y = -3.47;
const TABLE_OUTER_R = 7.85;

export class WorkshopPedestal {
  public readonly group = new Group();

  private readonly albedoTex: CanvasTexture;
  private readonly roughnessTex: CanvasTexture;
  private readonly shadowTex: CanvasTexture;
  private readonly bounceTex: CanvasTexture;

  private readonly tableMat: MeshPhysicalMaterial;
  private readonly brassTrimMat: MeshPhysicalMaterial;
  private readonly shadowMat: MeshBasicMaterial;
  private readonly bounceMat: MeshBasicMaterial;

  private readonly shadowMesh: Mesh;
  private readonly bounceMesh: Mesh;
  private coreBounceScale = 1;

  private readonly geometries: Array<{ dispose: () => void }> = [];

  constructor() {
    this.group.name = 'WorkshopDisplayPedestal';

    const { albedoTex, roughnessTex } = this.createTabletopTextures();
    this.albedoTex = albedoTex;
    this.roughnessTex = roughnessTex;
    this.shadowTex = this.createContactShadowTexture();
    this.bounceTex = this.createBounceGlowTexture();

    this.tableMat = new MeshPhysicalMaterial({
      color: new Color('#ffffff'),
      map: this.albedoTex,
      roughnessMap: this.roughnessTex,
      bumpMap: this.roughnessTex,
      bumpScale: 0.008,
      roughness: 0.68,
      metalness: 0.06,
      clearcoat: 0.18,
      clearcoatRoughness: 0.48,
      envMapIntensity: 0.55,
    });

    this.brassTrimMat = new MeshPhysicalMaterial({
      color: new Color('#9a7b44'),
      roughness: 0.42,
      metalness: 0.72,
      clearcoat: 0.25,
      clearcoatRoughness: 0.35,
      envMapIntensity: 0.75,
    });

    // Sculpted tabletop & turned pedestal column (bottom -> up -> inward to center well)
    const profile: Vector2[] = [
      new Vector2(2.6, -13.5),
      new Vector2(2.45, -10.5),
      new Vector2(2.25, -7.2),
      new Vector2(2.48, -5.2),
      new Vector2(2.85, -4.65),
      new Vector2(3.12, -4.55), // subtle decorative collar ring
      new Vector2(2.92, -4.42),
      new Vector2(4.2, -4.22),
      new Vector2(6.2, -4.08),
      new Vector2(7.55, -3.98),
      new Vector2(7.85, -3.94),
      new Vector2(7.85, -3.56),
      new Vector2(7.65, TABLE_TOP_Y),
      new Vector2(5.64, TABLE_TOP_Y),
      new Vector2(5.58, TABLE_INLAY_Y),
      new Vector2(0.001, TABLE_INLAY_Y),
    ];

    const latheGeom = new LatheGeometry(profile, 72);
    this.applyPlanarTopUVs(latheGeom);
    latheGeom.computeVertexNormals();
    this.geometries.push(latheGeom);

    const pedestalMesh = new Mesh(latheGeom, this.tableMat);
    pedestalMesh.name = 'WorkshopTabletop';
    this.group.add(pedestalMesh);

    // Subtle antique brass inlay ring framing the astrolabe well
    const innerRingGeom = new TorusGeometry(5.61, 0.032, 14, 96);
    this.geometries.push(innerRingGeom);
    const innerRing = new Mesh(innerRingGeom, this.brassTrimMat);
    innerRing.rotation.x = Math.PI / 2;
    innerRing.position.y = -3.455;
    innerRing.name = 'PedestalInnerBrassTrim';
    this.group.add(innerRing);

    // Delicate outer rim brass pinstripe
    const outerRingGeom = new TorusGeometry(7.76, 0.022, 12, 96);
    this.geometries.push(outerRingGeom);
    const outerRing = new Mesh(outerRingGeom, this.brassTrimMat);
    outerRing.rotation.x = Math.PI / 2;
    outerRing.position.y = -3.49;
    outerRing.name = 'PedestalOuterBrassTrim';
    this.group.add(outerRing);

    // Soft levitation contact shadow plane along the wand's X span
    const shadowGeom = new PlaneGeometry(14.2, 4.4);
    this.geometries.push(shadowGeom);
    this.shadowMat = new MeshBasicMaterial({
      map: this.shadowTex,
      color: new Color('#140f12'),
      transparent: true,
      opacity: 0.42,
      blending: NormalBlending,
      depthWrite: false,
    });
    this.shadowMesh = new Mesh(shadowGeom, this.shadowMat);
    this.shadowMesh.rotation.x = -Math.PI / 2;
    this.shadowMesh.position.y = -3.462;
    this.shadowMesh.name = 'WandContactShadow';
    this.group.add(this.shadowMesh);

    // Subtle core-colored bounce glow onto the tabletop
    const bounceGeom = new PlaneGeometry(11.5, 5.4);
    this.geometries.push(bounceGeom);
    this.bounceMat = new MeshBasicMaterial({
      map: this.bounceTex,
      color: new Color('#ff7b29'),
      transparent: true,
      opacity: 0.12,
      blending: AdditiveBlending,
      depthWrite: false,
    });
    this.bounceMesh = new Mesh(bounceGeom, this.bounceMat);
    this.bounceMesh.rotation.x = -Math.PI / 2;
    this.bounceMesh.position.y = -3.458;
    this.bounceMesh.name = 'WandCoreBounce';
    this.group.add(this.bounceMesh);
  }

  private applyPlanarTopUVs(geom: LatheGeometry): void {
    const pos = geom.getAttribute('position');
    const uv = geom.getAttribute('uv');
    const span = TABLE_OUTER_R * 2;

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);

      if (y > -3.57) {
        uv.setXY(i, 0.5 + x / span, 0.5 + z / span);
      } else {
        const angle = Math.atan2(z, x) / (Math.PI * 2) + 0.5;
        const v = Math.max(0, Math.min(1, (y + 13.5) / 10.0));
        uv.setXY(i, angle, v * 0.25);
      }
    }
    uv.needsUpdate = true;
  }

  private createCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Failed to create 2D canvas context for WorkshopPedestal');
    return [canvas, ctx];
  }

  private createTabletopTextures(): { albedoTex: CanvasTexture; roughnessTex: CanvasTexture } {
    const size = 512;
    const [albedoCanvas, aCtx] = this.createCanvas(size);
    const [roughCanvas, rCtx] = this.createCanvas(size);

    const c = size * 0.5;
    // Quiet honed dark slate-walnut radial gradient
    const bgGrad = aCtx.createRadialGradient(c, c, size * 0.04, c, c, size * 0.52);
    bgGrad.addColorStop(0, '#3c3336');
    bgGrad.addColorStop(0.55, '#31292c');
    bgGrad.addColorStop(0.84, '#282124');
    bgGrad.addColorStop(1, '#241e21');
    aCtx.fillStyle = bgGrad;
    aCtx.fillRect(0, 0, size, size);

    // Subtle low-contrast wood/slate grain lines
    const aImg = aCtx.getImageData(0, 0, size, size);
    const rImg = rCtx.createImageData(size, size);
    const ad = aImg.data;
    const rd = rImg.data;

    for (let y = 0; y < size; y++) {
      const ny = y / size;
      for (let x = 0; x < size; x++) {
        const nx = x / size;
        const idx = (y * size + x) * 4;

        const dx = nx - 0.5;
        const dy = ny - 0.5;
        const rad = Math.hypot(dx, dy);

        // Gentle linear slate-walnut micro-grain + subtle radial polish
        const wave1 = Math.sin((ny * 26 + Math.sin(nx * 5) * 0.6) * Math.PI);
        const wave2 = Math.sin((nx * 19 + ny * 7) * Math.PI);
        const hash = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
        const grain = hash - Math.floor(hash);

        const mod = wave1 * 3.2 + wave2 * 1.8 + (grain - 0.5) * 4.5;
        ad[idx] = Math.max(0, Math.min(255, ad[idx] + mod));
        ad[idx + 1] = Math.max(0, Math.min(255, ad[idx + 1] + mod * 0.95));
        ad[idx + 2] = Math.max(0, Math.min(255, ad[idx + 2] + mod * 0.92));

        // Subtle satin roughness map (center slightly smoother than outer rim)
        const roughByte = Math.round(
          Math.max(115, Math.min(220, 165 + rad * 40 + wave1 * 6 + (grain - 0.5) * 14)),
        );
        rd[idx] = roughByte;
        rd[idx + 1] = roughByte;
        rd[idx + 2] = roughByte;
        rd[idx + 3] = 255;
      }
    }

    aCtx.putImageData(aImg, 0, 0);
    rCtx.putImageData(rImg, 0, 0);

    const albedoTex = new CanvasTexture(albedoCanvas);
    albedoTex.colorSpace = SRGBColorSpace;
    albedoTex.wrapS = RepeatWrapping;
    albedoTex.wrapT = RepeatWrapping;
    albedoTex.minFilter = LinearMipmapLinearFilter;
    albedoTex.magFilter = LinearFilter;
    albedoTex.needsUpdate = true;

    const roughnessTex = new CanvasTexture(roughCanvas);
    roughnessTex.colorSpace = NoColorSpace;
    roughnessTex.wrapS = RepeatWrapping;
    roughnessTex.wrapT = RepeatWrapping;
    roughnessTex.minFilter = LinearMipmapLinearFilter;
    roughnessTex.magFilter = LinearFilter;
    roughnessTex.needsUpdate = true;

    return { albedoTex, roughnessTex };
  }

  private createContactShadowTexture(): CanvasTexture {
    const size = 256;
    const [canvas, ctx] = this.createCanvas(size);
    const c = size * 0.5;
    const grad = ctx.createRadialGradient(c, c, size * 0.02, c, c, c);
    grad.addColorStop(0, 'rgba(12, 8, 12, 0.92)');
    grad.addColorStop(0.38, 'rgba(14, 10, 14, 0.62)');
    grad.addColorStop(0.72, 'rgba(16, 12, 16, 0.22)');
    grad.addColorStop(1, 'rgba(16, 12, 16, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    const tex = new CanvasTexture(canvas);
    tex.colorSpace = SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  private createBounceGlowTexture(): CanvasTexture {
    const size = 256;
    const [canvas, ctx] = this.createCanvas(size);
    const c = size * 0.5;
    const grad = ctx.createRadialGradient(c, c, 0, c, c, c);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
    grad.addColorStop(0.45, 'rgba(255, 248, 236, 0.42)');
    grad.addColorStop(0.8, 'rgba(255, 240, 220, 0.1)');
    grad.addColorStop(1, 'rgba(255, 240, 220, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    const tex = new CanvasTexture(canvas);
    tex.colorSpace = SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  public setCoreColor(hex: string): void {
    this.setCoreAppearance(hex, this.coreBounceScale);
  }

  public setCoreAppearance(hex: string, brightness = 1): void {
    this.bounceMat.color.set(hex);
    this.coreBounceScale = Math.max(0, Math.min(2, Number.isFinite(brightness) ? brightness : 1));
  }

  public update(elapsed: number, wandFloatY: number): void {
    const shadowScale = 1 + wandFloatY * 0.25;
    this.shadowMesh.scale.set(shadowScale, shadowScale, 1);
    this.shadowMat.opacity = Math.max(0.24, Math.min(0.55, 0.42 - wandFloatY * 0.28));

    this.bounceMat.opacity = Math.min(
      0.45,
      (0.1 + Math.sin(elapsed * 2.1) * 0.025) * this.coreBounceScale,
    );
  }

  public dispose(): void {
    for (const geom of this.geometries) {
      geom.dispose();
    }
    this.geometries.length = 0;

    this.tableMat.dispose();
    this.brassTrimMat.dispose();
    this.shadowMat.dispose();
    this.bounceMat.dispose();

    this.albedoTex.dispose();
    this.roughnessTex.dispose();
    this.shadowTex.dispose();
    this.bounceTex.dispose();
  }
}
