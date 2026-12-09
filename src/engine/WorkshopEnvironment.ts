import {
  AdditiveBlending,
  CanvasTexture,
  Color,
  EquirectangularReflectionMapping,
  Group,
  LinearFilter,
  NormalBlending,
  SRGBColorSpace,
  Sprite,
  SpriteMaterial,
} from 'three/webgpu';

type CubeFaceKey = 'nz' | 'pz' | 'px' | 'nx' | 'py' | 'ny';

interface BokehOrbAnim {
  sprite: Sprite;
  baseOpacity: number;
  baseScale: number;
  phase: number;
  speed: number;
  flickerAmp: number;
}

interface BokehPoint {
  face: CubeFaceKey;
  u: number;
  v: number;
  radiusPx: number;
  color: string;
  alpha: number;
}

const FACE_SIZE = 512;
const EQUI_WIDTH = 1024;
const EQUI_HEIGHT = 512;

export class WorkshopEnvironment {
  public readonly environmentTexture: CanvasTexture;
  public readonly backgroundTexture: CanvasTexture;
  public readonly bokehGroup = new Group();

  private readonly bokehDiscTexture: CanvasTexture;
  private readonly bokehMaterials: SpriteMaterial[] = [];
  private readonly bokehAnims: BokehOrbAnim[] = [];

  constructor() {
    this.bokehGroup.name = 'WorkshopBokehOrbs';

    const faces = this.paintRoomFaces();
    const sharpEqui = this.projectCubeToEquirectangular(faces);

    this.environmentTexture = this.buildEnvironmentTexture(sharpEqui);

    const bokehPoints = this.collectLightPoints();
    this.backgroundTexture = this.buildDefocusedBackgroundTexture(sharpEqui, bokehPoints);

    this.bokehDiscTexture = this.createBokehDiscTexture();
    this.populateParallaxBokeh();
  }

  private createFaceContext(): CanvasRenderingContext2D {
    const canvas = document.createElement('canvas');
    canvas.width = FACE_SIZE;
    canvas.height = FACE_SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Failed to create 2D context for workshop cube face');
    return ctx;
  }

  private paintRoomFaces(): Record<CubeFaceKey, ImageData> {
    const nz = this.createFaceContext();
    const pz = this.createFaceContext();
    const px = this.createFaceContext();
    const nx = this.createFaceContext();
    const py = this.createFaceContext();
    const ny = this.createFaceContext();

    this.paintWallBase(nz, 'cool-warm');
    this.paintHeroNorthWall(nz);

    this.paintWallBase(px, 'hearth-warm');
    this.paintHearthEastWall(px);

    this.paintWallBase(pz, 'warm-wood');
    this.paintCabinetSouthWall(pz);

    this.paintWallBase(nx, 'daylight');
    this.paintBayWindowWestWall(nx);

    this.paintCeiling(py);
    this.paintFloor(ny);

    return {
      nz: nz.getImageData(0, 0, FACE_SIZE, FACE_SIZE),
      pz: pz.getImageData(0, 0, FACE_SIZE, FACE_SIZE),
      px: px.getImageData(0, 0, FACE_SIZE, FACE_SIZE),
      nx: nx.getImageData(0, 0, FACE_SIZE, FACE_SIZE),
      py: py.getImageData(0, 0, FACE_SIZE, FACE_SIZE),
      ny: ny.getImageData(0, 0, FACE_SIZE, FACE_SIZE),
    };
  }

  private paintWallBase(
    ctx: CanvasRenderingContext2D,
    tone: 'cool-warm' | 'hearth-warm' | 'warm-wood' | 'daylight',
  ): void {
    const s = FACE_SIZE;

    // Upper plaster gradient
    const wallGrad = ctx.createLinearGradient(0, 0, 0, s * 0.72);
    if (tone === 'daylight') {
      wallGrad.addColorStop(0, '#62687a');
      wallGrad.addColorStop(0.45, '#7e7d87');
      wallGrad.addColorStop(1, '#756868');
    } else if (tone === 'hearth-warm') {
      wallGrad.addColorStop(0, '#5f535b');
      wallGrad.addColorStop(0.5, '#7b6862');
      wallGrad.addColorStop(1, '#715b52');
    } else if (tone === 'warm-wood') {
      wallGrad.addColorStop(0, '#5d535c');
      wallGrad.addColorStop(0.5, '#766562');
      wallGrad.addColorStop(1, '#685650');
    } else {
      wallGrad.addColorStop(0, '#5e5b6c');
      wallGrad.addColorStop(0.45, '#7a7076');
      wallGrad.addColorStop(1, '#6e5f5b');
    }
    ctx.fillStyle = wallGrad;
    ctx.fillRect(0, 0, s, s * 0.72);

    // Soft plaster mottling blocks for organic stone/plaster texture
    for (let i = 0; i < 18; i++) {
      const rx = ((i * 137) % 100) * 0.01 * s;
      const ry = ((i * 73) % 68) * 0.01 * s;
      const rad = 55 + (i % 5) * 24;
      const g = ctx.createRadialGradient(rx, ry, 4, rx, ry, rad);
      g.addColorStop(0, i % 2 === 0 ? 'rgba(220, 204, 188, 0.09)' : 'rgba(65, 55, 68, 0.11)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s * 0.72);
    }

    // Lower wainscot oak paneling
    const wainscotTop = s * 0.68;
    const oakGrad = ctx.createLinearGradient(0, wainscotTop, 0, s);
    oakGrad.addColorStop(0, '#624d3f');
    oakGrad.addColorStop(0.35, '#523f34');
    oakGrad.addColorStop(1, '#3e2f28');
    ctx.fillStyle = oakGrad;
    ctx.fillRect(0, wainscotTop, s, s - wainscotTop);

    // Wainscot recessed panels & rail
    ctx.fillStyle = '#755c4a';
    ctx.fillRect(0, wainscotTop - 6, s, 10);
    ctx.fillStyle = '#362822';
    ctx.fillRect(0, wainscotTop + 4, s, 3);

    const panelCount = 4;
    const padX = 18;
    const panelW = (s - padX * (panelCount + 1)) / panelCount;
    for (let i = 0; i < panelCount; i++) {
      const px = padX + i * (panelW + padX);
      ctx.fillStyle = '#47362d';
      ctx.fillRect(px, wainscotTop + 20, panelW, s - wainscotTop - 36);
      ctx.strokeStyle = 'rgba(145, 114, 88, 0.35)';
      ctx.lineWidth = 2;
      ctx.strokeRect(px, wainscotTop + 20, panelW, s - wainscotTop - 36);
    }

    // Timber corner pilasters + crown molding
    ctx.fillStyle = '#45352d';
    ctx.fillRect(0, 0, 18, s);
    ctx.fillRect(s - 18, 0, 18, s);
    ctx.fillRect(0, 0, s, 22);

    // Subtle corner ambient occlusion so walls turn smoothly
    const leftAO = ctx.createLinearGradient(0, 0, 56, 0);
    leftAO.addColorStop(0, 'rgba(26, 20, 26, 0.34)');
    leftAO.addColorStop(1, 'rgba(26, 20, 26, 0)');
    ctx.fillStyle = leftAO;
    ctx.fillRect(0, 0, 56, s);

    const rightAO = ctx.createLinearGradient(s - 56, 0, s, 0);
    rightAO.addColorStop(0, 'rgba(26, 20, 26, 0)');
    rightAO.addColorStop(1, 'rgba(26, 20, 26, 0.34)');
    ctx.fillStyle = rightAO;
    ctx.fillRect(s - 56, 0, 56, s);

    const floorAO = ctx.createLinearGradient(0, s - 46, 0, s);
    floorAO.addColorStop(0, 'rgba(22, 16, 18, 0)');
    floorAO.addColorStop(1, 'rgba(22, 16, 18, 0.36)');
    ctx.fillStyle = floorAO;
    ctx.fillRect(0, s - 46, s, 46);
  }

  private drawArchedWindow(
    ctx: CanvasRenderingContext2D,
    cx: number,
    topY: number,
    width: number,
    height: number,
    skyTop: string,
    skyBottom: string,
  ): void {
    const halfW = width * 0.5;
    const archR = halfW;
    const archCenterY = topY + archR;
    const bottomY = topY + height;

    // Soft sky/daylight spill onto surrounding stone wall
    const spill = ctx.createRadialGradient(cx, topY + height * 0.45, halfW * 0.3, cx, topY + height * 0.45, width * 1.45);
    spill.addColorStop(0, 'rgba(225, 228, 242, 0.38)');
    spill.addColorStop(0.6, 'rgba(182, 188, 210, 0.14)');
    spill.addColorStop(1, 'rgba(182, 188, 210, 0)');
    ctx.fillStyle = spill;
    ctx.fillRect(cx - width * 1.6, topY - 60, width * 3.2, height + 140);

    // Stone arch surround
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, archCenterY, archR + 10, Math.PI, 0);
    ctx.lineTo(cx + halfW + 10, bottomY + 6);
    ctx.lineTo(cx - halfW - 10, bottomY + 6);
    ctx.closePath();
    ctx.fillStyle = '#4f4448';
    ctx.fill();

    // Inner glass arch path
    ctx.beginPath();
    ctx.arc(cx, archCenterY, archR, Math.PI, 0);
    ctx.lineTo(cx + halfW, bottomY);
    ctx.lineTo(cx - halfW, bottomY);
    ctx.closePath();
    ctx.clip();

    const skyGrad = ctx.createLinearGradient(0, topY, 0, bottomY);
    skyGrad.addColorStop(0, skyTop);
    skyGrad.addColorStop(0.55, '#dde3ee');
    skyGrad.addColorStop(1, skyBottom);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(cx - halfW, topY, width, height);

    // Soft distant cloud/foliage wash at bottom of window
    const foliage = ctx.createLinearGradient(0, bottomY - height * 0.28, 0, bottomY);
    foliage.addColorStop(0, 'rgba(148, 152, 168, 0)');
    foliage.addColorStop(1, 'rgba(128, 122, 134, 0.42)');
    ctx.fillStyle = foliage;
    ctx.fillRect(cx - halfW, bottomY - height * 0.28, width, height * 0.28);

    // Dark timber mullions
    ctx.strokeStyle = '#3b2e2a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx, topY);
    ctx.lineTo(cx, bottomY);
    ctx.moveTo(cx - halfW * 0.48, topY + 12);
    ctx.lineTo(cx - halfW * 0.48, bottomY);
    ctx.moveTo(cx + halfW * 0.48, topY + 12);
    ctx.lineTo(cx + halfW * 0.48, bottomY);
    for (let row = 1; row <= 3; row++) {
      const ry = topY + (height * row) / 4;
      ctx.moveTo(cx - halfW, ry);
      ctx.lineTo(cx + halfW, ry);
    }
    ctx.stroke();
    ctx.restore();

    // Window sill
    ctx.fillStyle = '#5e493b';
    ctx.fillRect(cx - halfW - 14, bottomY, width + 28, 9);
  }

  private drawBookshelfUnit(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    shelves: number,
  ): void {
    // Back recess
    ctx.fillStyle = '#322521';
    ctx.fillRect(x, y, w, h);

    // Outer frame
    ctx.strokeStyle = '#5c4435';
    ctx.lineWidth = 6;
    ctx.strokeRect(x, y, w, h);

    const bookPalette = [
      '#8f4435',
      '#a87b3e',
      '#4f6b66',
      '#5b6285',
      '#7a526a',
      '#b89b72',
      '#6b4437',
      '#7c8566',
    ];

    const shelfH = h / shelves;
    for (let sIdx = 0; sIdx < shelves; sIdx++) {
      const shelfBottom = y + (sIdx + 1) * shelfH;
      let bx = x + 6;
      let bIdx = sIdx * 7;
      while (bx < x + w - 12) {
        const bw = 6 + ((bIdx * 5) % 6);
        const bh = shelfH * (0.58 + ((bIdx * 3) % 4) * 0.08);
        if (sIdx === 1 && bIdx % 5 === 2) {
          // Glowing apothecary bottle on shelf
          const gx = bx + bw * 0.5;
          const gy = shelfBottom - bh * 0.45;
          const glow = ctx.createRadialGradient(gx, gy, 1, gx, gy, 18);
          const bottleCol = bIdx % 2 === 0 ? 'rgba(130, 224, 212, 0.72)' : 'rgba(245, 190, 110, 0.78)';
          glow.addColorStop(0, bottleCol);
          glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = glow;
          ctx.fillRect(gx - 18, gy - 18, 36, 36);
          ctx.fillStyle = bIdx % 2 === 0 ? '#9be8dc' : '#f7c97e';
          ctx.fillRect(bx + 1, shelfBottom - bh * 0.65, bw, bh * 0.6);
        } else {
          ctx.fillStyle = bookPalette[(bIdx + sIdx) % bookPalette.length];
          ctx.fillRect(bx, shelfBottom - bh - 3, bw, bh);
          // Subtle gold spine band
          if (bIdx % 3 === 0) {
            ctx.fillStyle = 'rgba(232, 196, 128, 0.55)';
            ctx.fillRect(bx + 1, shelfBottom - bh + 4, bw - 2, 2);
          }
        }
        bx += bw + 2;
        bIdx++;
      }

      // Wooden shelf plank
      ctx.fillStyle = '#634938';
      ctx.fillRect(x, shelfBottom - 4, w, 5);
    }
  }

  private drawCandleSconce(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius = 58): void {
    const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, radius);
    glow.addColorStop(0, 'rgba(255, 244, 206, 0.96)');
    glow.addColorStop(0.22, 'rgba(255, 196, 110, 0.62)');
    glow.addColorStop(0.55, 'rgba(255, 146, 66, 0.22)');
    glow.addColorStop(1, 'rgba(255, 130, 50, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

    // Brass sconce arm & candle body
    ctx.fillStyle = '#b48a46';
    ctx.fillRect(cx - 4, cy + 8, 8, 18);
    ctx.fillStyle = '#f2e4c9';
    ctx.fillRect(cx - 3, cy + 1, 6, 9);
  }

  private paintHeroNorthWall(ctx: CanvasRenderingContext2D): void {
    // Two tall arched atelier windows (-Z wall facing initial camera)
    this.drawArchedWindow(ctx, 152, 86, 112, 246, '#b9cbe3', '#f4dfbe');
    this.drawArchedWindow(ctx, 360, 86, 112, 246, '#c2d3ea', '#f7e5c5');

    // Central tall wandmaker bookcase between windows
    this.drawBookshelfUnit(ctx, 224, 128, 64, 214, 4);

    // Flanking narrow shelves near edges
    this.drawBookshelfUnit(ctx, 26, 150, 56, 192, 4);
    this.drawBookshelfUnit(ctx, 430, 150, 56, 192, 4);

    // Warm wall sconces between windows & shelves
    this.drawCandleSconce(ctx, 256, 94, 52);
    this.drawCandleSconce(ctx, 88, 198, 46);
    this.drawCandleSconce(ctx, 424, 198, 46);

    // Workbench silhouette along lower wainscot
    ctx.fillStyle = '#48352b';
    ctx.fillRect(102, 370, 308, 20);
    ctx.fillStyle = '#5e4638';
    ctx.fillRect(96, 364, 320, 9);
  }

  private paintHearthEastWall(ctx: CanvasRenderingContext2D): void {
    const s = FACE_SIZE;
    // Stone chimney breast
    const stoneGrad = ctx.createLinearGradient(140, 0, 372, 0);
    stoneGrad.addColorStop(0, '#5a4e50');
    stoneGrad.addColorStop(0.5, '#716362');
    stoneGrad.addColorStop(1, '#584b4d');
    ctx.fillStyle = stoneGrad;
    ctx.fillRect(156, 24, 200, s - 46);

    // Warm firelight wash up chimney
    const hearthWash = ctx.createRadialGradient(256, 405, 16, 256, 360, 210);
    hearthWash.addColorStop(0, 'rgba(255, 168, 76, 0.55)');
    hearthWash.addColorStop(0.5, 'rgba(235, 120, 52, 0.2)');
    hearthWash.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = hearthWash;
    ctx.fillRect(40, 140, 432, 360);

    // Arched firebox opening
    ctx.beginPath();
    ctx.arc(256, 396, 56, Math.PI, 0);
    ctx.lineTo(312, 474);
    ctx.lineTo(200, 474);
    ctx.closePath();
    ctx.fillStyle = '#241815';
    ctx.fill();

    // Glowing hearth embers & flames
    const fireGlow = ctx.createRadialGradient(256, 436, 8, 256, 424, 72);
    fireGlow.addColorStop(0, 'rgba(255, 242, 185, 0.98)');
    fireGlow.addColorStop(0.32, 'rgba(255, 158, 58, 0.85)');
    fireGlow.addColorStop(0.7, 'rgba(214, 78, 28, 0.35)');
    fireGlow.addColorStop(1, 'rgba(214, 78, 28, 0)');
    ctx.fillStyle = fireGlow;
    ctx.fillRect(184, 352, 144, 122);

    // Oak mantelpiece
    ctx.fillStyle = '#5e4537';
    ctx.fillRect(140, 316, 232, 16);
    this.drawCandleSconce(ctx, 178, 296, 44);
    this.drawCandleSconce(ctx, 334, 296, 44);

    // Flanking bookshelves
    this.drawBookshelfUnit(ctx, 30, 126, 102, 220, 4);
    this.drawBookshelfUnit(ctx, 380, 126, 102, 220, 4);
  }

  private paintCabinetSouthWall(ctx: CanvasRenderingContext2D): void {
    // High clerestory leaded window
    this.drawArchedWindow(ctx, 256, 54, 152, 118, '#b6c7df', '#ebd7b5');

    // Tall wandmaker cubbyhole & scroll cabinet
    this.drawBookshelfUnit(ctx, 64, 194, 176, 186, 4);
    this.drawBookshelfUnit(ctx, 272, 194, 176, 186, 4);

    // Hanging warm brass pendant lanterns
    this.drawCandleSconce(ctx, 132, 134, 54);
    this.drawCandleSconce(ctx, 380, 134, 54);
    this.drawCandleSconce(ctx, 256, 248, 52);
  }

  private paintBayWindowWestWall(ctx: CanvasRenderingContext2D): void {
    // Broad tall atelier bay window providing bright key reflections
    this.drawArchedWindow(ctx, 256, 68, 208, 276, '#ccdbf0', '#faebd0');

    // Flanking narrow shelves and side sconces
    this.drawBookshelfUnit(ctx, 28, 152, 96, 194, 4);
    this.drawBookshelfUnit(ctx, 388, 152, 96, 194, 4);
    this.drawCandleSconce(ctx, 136, 210, 46);
    this.drawCandleSconce(ctx, 376, 210, 46);
  }

  private paintCeiling(ctx: CanvasRenderingContext2D): void {
    const s = FACE_SIZE;
    const ceilGrad = ctx.createRadialGradient(s * 0.5, s * 0.5, 24, s * 0.5, s * 0.5, s * 0.72);
    ceilGrad.addColorStop(0, '#786c6d');
    ceilGrad.addColorStop(0.6, '#62565b');
    ceilGrad.addColorStop(1, '#50464d');
    ctx.fillStyle = ceilGrad;
    ctx.fillRect(0, 0, s, s);

    // Crossed oak ceiling rafters
    ctx.fillStyle = '#47372f';
    for (let i = 1; i <= 3; i++) {
      const p = (s * i) / 4;
      ctx.fillRect(p - 10, 0, 20, s);
      ctx.fillRect(0, p - 10, s, 20);
    }

    // Central chandelier glow ring
    const ringR = 72;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const lx = s * 0.5 + Math.cos(a) * ringR;
      const ly = s * 0.5 + Math.sin(a) * ringR;
      this.drawCandleSconce(ctx, lx, ly, 58);
    }
  }

  private paintFloor(ctx: CanvasRenderingContext2D): void {
    const s = FACE_SIZE;
    ctx.fillStyle = '#534136';
    ctx.fillRect(0, 0, s, s);

    // Oak plank stripes
    for (let i = 0; i < 16; i++) {
      const y = (s * i) / 16;
      ctx.fillStyle = i % 2 === 0 ? '#5b473b' : '#4b3a30';
      ctx.fillRect(0, y, s, s / 16 - 1);
    }

    // Woven circular arcane workshop rug
    const rugGrad = ctx.createRadialGradient(s * 0.5, s * 0.5, 20, s * 0.5, s * 0.5, 175);
    rugGrad.addColorStop(0, 'rgba(130, 88, 72, 0.75)');
    rugGrad.addColorStop(0.75, 'rgba(98, 66, 62, 0.65)');
    rugGrad.addColorStop(0.9, 'rgba(176, 138, 86, 0.5)');
    rugGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = rugGrad;
    ctx.fillRect(0, 0, s, s);

    // Soft window & hearth light pools on floor
    const coolPool = ctx.createRadialGradient(s * 0.3, s * 0.25, 10, s * 0.3, s * 0.25, 180);
    coolPool.addColorStop(0, 'rgba(205, 214, 232, 0.24)');
    coolPool.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = coolPool;
    ctx.fillRect(0, 0, s, s);

    const warmPool = ctx.createRadialGradient(s * 0.78, s * 0.5, 10, s * 0.78, s * 0.5, 170);
    warmPool.addColorStop(0, 'rgba(255, 168, 88, 0.24)');
    warmPool.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = warmPool;
    ctx.fillRect(0, 0, s, s);
  }

  private sampleFaceBilinear(
    data: ImageData,
    fu: number,
    fv: number,
    out: [number, number, number],
  ): void {
    const maxIdx = FACE_SIZE - 1;
    const fx = Math.max(0, Math.min(maxIdx, fu * maxIdx));
    const fy = Math.max(0, Math.min(maxIdx, fv * maxIdx));
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const x1 = Math.min(maxIdx, x0 + 1);
    const y1 = Math.min(maxIdx, y0 + 1);
    const tx = fx - x0;
    const ty = fy - y0;

    const d = data.data;
    const i00 = (y0 * FACE_SIZE + x0) * 4;
    const i10 = (y0 * FACE_SIZE + x1) * 4;
    const i01 = (y1 * FACE_SIZE + x0) * 4;
    const i11 = (y1 * FACE_SIZE + x1) * 4;

    for (let c = 0; c < 3; c++) {
      const top = d[i00 + c] * (1 - tx) + d[i10 + c] * tx;
      const bot = d[i01 + c] * (1 - tx) + d[i11 + c] * tx;
      out[c] = top * (1 - ty) + bot * ty;
    }
  }

  private dirToFaceUV(dx: number, dy: number, dz: number): { face: CubeFaceKey; fu: number; fv: number } {
    const ax = Math.abs(dx);
    const ay = Math.abs(dy);
    const az = Math.abs(dz);

    if (ax >= ay && ax >= az) {
      if (dx > 0) {
        return { face: 'px', fu: (dz / dx + 1) * 0.5, fv: (1 - dy / dx) * 0.5 };
      }
      return { face: 'nx', fu: (-dz / -dx + 1) * 0.5, fv: (1 - dy / -dx) * 0.5 };
    }
    if (ay >= ax && ay >= az) {
      if (dy > 0) {
        return { face: 'py', fu: (dx / dy + 1) * 0.5, fv: (dz / dy + 1) * 0.5 };
      }
      return { face: 'ny', fu: (dx / -dy + 1) * 0.5, fv: (1 - dz / -dy) * 0.5 };
    }
    if (dz < 0) {
      return { face: 'nz', fu: (dx / -dz + 1) * 0.5, fv: (1 - dy / -dz) * 0.5 };
    }
    return { face: 'pz', fu: (-dx / dz + 1) * 0.5, fv: (1 - dy / dz) * 0.5 };
  }

  private faceUVToEquiXY(face: CubeFaceKey, fu: number, fv: number): { x: number; y: number } {
    const sx = fu * 2 - 1;
    const sy = 1 - fv * 2;
    let dx = 0;
    let dy = 0;
    let dz = 0;

    switch (face) {
      case 'nz':
        dx = sx;
        dy = sy;
        dz = -1;
        break;
      case 'pz':
        dx = -sx;
        dy = sy;
        dz = 1;
        break;
      case 'px':
        dx = 1;
        dy = sy;
        dz = sx;
        break;
      case 'nx':
        dx = -1;
        dy = sy;
        dz = -sx;
        break;
      case 'py':
        dx = sx;
        dy = 1;
        dz = -sy;
        break;
      case 'ny':
        dx = sx;
        dy = -1;
        dz = sy;
        break;
    }

    const len = Math.hypot(dx, dy, dz) || 1;
    dx /= len;
    dy /= len;
    dz /= len;

    const u = Math.atan2(dz, dx) / (Math.PI * 2) + 0.5;
    const v = Math.asin(Math.max(-1, Math.min(1, dy))) / Math.PI + 0.5;
    return {
      x: u * EQUI_WIDTH,
      y: (1 - v) * EQUI_HEIGHT,
    };
  }

  private projectCubeToEquirectangular(faces: Record<CubeFaceKey, ImageData>): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = EQUI_WIDTH;
    canvas.height = EQUI_HEIGHT;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Failed to create equirectangular canvas context');

    const img = ctx.createImageData(EQUI_WIDTH, EQUI_HEIGHT);
    const out = img.data;
    const rgb: [number, number, number] = [0, 0, 0];

    for (let py = 0; py < EQUI_HEIGHT; py++) {
      const v = (py + 0.5) / EQUI_HEIGHT;
      const lat = (0.5 - v) * Math.PI;
      const cosLat = Math.cos(lat);
      const dy = Math.sin(lat);

      for (let px = 0; px < EQUI_WIDTH; px++) {
        const u = (px + 0.5) / EQUI_WIDTH;
        const phi = (u - 0.5) * Math.PI * 2;
        const dx = cosLat * Math.cos(phi);
        const dz = cosLat * Math.sin(phi);

        const mapped = this.dirToFaceUV(dx, dy, dz);
        this.sampleFaceBilinear(faces[mapped.face], mapped.fu, mapped.fv, rgb);

        const idx = (py * EQUI_WIDTH + px) * 4;
        out[idx] = rgb[0];
        out[idx + 1] = rgb[1];
        out[idx + 2] = rgb[2];
        out[idx + 3] = 255;
      }
    }

    ctx.putImageData(img, 0, 0);
    return canvas;
  }

  private createWrapPaddedCanvas(source: HTMLCanvasElement, pad = 96): HTMLCanvasElement {
    const padded = document.createElement('canvas');
    padded.width = EQUI_WIDTH + pad * 2;
    padded.height = EQUI_HEIGHT;
    const pCtx = padded.getContext('2d');
    if (!pCtx) throw new Error('Failed to create wrap-padded canvas context');

    // Left wrap margin = rightmost strip of source; right wrap margin = leftmost strip of source
    pCtx.drawImage(source, EQUI_WIDTH - pad, 0, pad, EQUI_HEIGHT, 0, 0, pad, EQUI_HEIGHT);
    pCtx.drawImage(source, 0, 0, EQUI_WIDTH, EQUI_HEIGHT, pad, 0, EQUI_WIDTH, EQUI_HEIGHT);
    pCtx.drawImage(source, 0, 0, pad, EQUI_HEIGHT, pad + EQUI_WIDTH, 0, pad, EQUI_HEIGHT);
    return padded;
  }

  private buildEnvironmentTexture(sharpEqui: HTMLCanvasElement): CanvasTexture {
    const pad = 32;
    const padded = this.createWrapPaddedCanvas(sharpEqui, pad);

    const envCanvas = document.createElement('canvas');
    envCanvas.width = EQUI_WIDTH;
    envCanvas.height = EQUI_HEIGHT;
    const ctx = envCanvas.getContext('2d');
    if (!ctx) throw new Error('Failed to create environment canvas context');

    ctx.filter = 'blur(2px)';
    ctx.drawImage(padded, pad, 0, EQUI_WIDTH, EQUI_HEIGHT, 0, 0, EQUI_WIDTH, EQUI_HEIGHT);
    ctx.filter = 'none';

    const tex = new CanvasTexture(envCanvas);
    tex.mapping = EquirectangularReflectionMapping;
    tex.colorSpace = SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  private collectLightPoints(): BokehPoint[] {
    return [
      // Hero -Z wall sconces & potion glints (subtle, natural candle bokeh size)
      { face: 'nz', u: 0.5, v: 94 / 512, radiusPx: 11, color: '#ffdf9e', alpha: 0.36 },
      { face: 'nz', u: 88 / 512, v: 198 / 512, radiusPx: 10, color: '#ffd38a', alpha: 0.34 },
      { face: 'nz', u: 424 / 512, v: 198 / 512, radiusPx: 10, color: '#ffd38a', alpha: 0.34 },
      { face: 'nz', u: 152 / 512, v: 175 / 512, radiusPx: 14, color: '#e6efff', alpha: 0.14 },
      { face: 'nz', u: 360 / 512, v: 175 / 512, radiusPx: 14, color: '#e6efff', alpha: 0.14 },
      // +X hearth fire & mantel candles
      { face: 'px', u: 0.5, v: 424 / 512, radiusPx: 18, color: '#ffb55c', alpha: 0.34 },
      { face: 'px', u: 178 / 512, v: 296 / 512, radiusPx: 9, color: '#ffe1a8', alpha: 0.34 },
      { face: 'px', u: 334 / 512, v: 296 / 512, radiusPx: 9, color: '#ffe1a8', alpha: 0.34 },
      // +Z lanterns
      { face: 'pz', u: 132 / 512, v: 134 / 512, radiusPx: 12, color: '#ffd996', alpha: 0.34 },
      { face: 'pz', u: 380 / 512, v: 134 / 512, radiusPx: 12, color: '#ffd996', alpha: 0.34 },
      { face: 'pz', u: 0.5, v: 248 / 512, radiusPx: 10, color: '#ffd996', alpha: 0.3 },
      // -X bay window & side sconces
      { face: 'nx', u: 0.5, v: 185 / 512, radiusPx: 16, color: '#eef4ff', alpha: 0.14 },
      { face: 'nx', u: 136 / 512, v: 210 / 512, radiusPx: 9, color: '#ffd996', alpha: 0.32 },
      { face: 'nx', u: 376 / 512, v: 210 / 512, radiusPx: 9, color: '#ffd996', alpha: 0.32 },
      // +Y chandelier bulbs
      { face: 'py', u: 0.5, v: 0.5, radiusPx: 12, color: '#ffe6b5', alpha: 0.24 },
    ];
  }

  private drawLensBokehDisc(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    hexColor: string,
    alpha: number,
  ): void {
    const col = new Color(hexColor);
    const r = Math.round(col.r * 255);
    const g = Math.round(col.g * 255);
    const b = Math.round(col.b * 255);

    const drawAt = (cx: number) => {
      const grad = ctx.createRadialGradient(cx, y, 0, cx, y, radius);
      grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${alpha * 0.72})`);
      grad.addColorStop(0.45, `rgba(${r}, ${g}, ${b}, ${alpha * 0.58})`);
      grad.addColorStop(0.78, `rgba(${r}, ${g}, ${b}, ${alpha * 0.28})`);
      grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, y, radius, 0, Math.PI * 2);
      ctx.fill();
    };

    drawAt(x);
    if (x < radius) drawAt(x + EQUI_WIDTH);
    if (x > EQUI_WIDTH - radius) drawAt(x - EQUI_WIDTH);
  }

  private buildDefocusedBackgroundTexture(
    sharpEqui: HTMLCanvasElement,
    bokehPoints: BokehPoint[],
  ): CanvasTexture {
    const pad = 64;
    const padded = this.createWrapPaddedCanvas(sharpEqui, pad);

    const bgCanvas = document.createElement('canvas');
    bgCanvas.width = EQUI_WIDTH;
    bgCanvas.height = EQUI_HEIGHT;
    const ctx = bgCanvas.getContext('2d');
    if (!ctx) throw new Error('Failed to create background canvas context');

    // Shallow depth-of-field optical defocus: keeps room architecture recognizable yet softly blurred
    ctx.filter = 'blur(4.5px)';
    ctx.drawImage(padded, pad, 0, EQUI_WIDTH, EQUI_HEIGHT, 0, 0, EQUI_WIDTH, EQUI_HEIGHT);

    // Subtle dreamy lens halation pass
    ctx.globalAlpha = 0.22;
    ctx.filter = 'blur(11px)';
    ctx.drawImage(padded, pad, 0, EQUI_WIDTH, EQUI_HEIGHT, 0, 0, EQUI_WIDTH, EQUI_HEIGHT);
    ctx.filter = 'none';
    ctx.globalAlpha = 1;

    // Seamless circular lens bokeh discs over bright practical lights
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const pt of bokehPoints) {
      const pos = this.faceUVToEquiXY(pt.face, pt.u, pt.v);
      this.drawLensBokehDisc(ctx, pos.x, pos.y, pt.radiusPx, pt.color, pt.alpha);
    }
    ctx.restore();

    const tex = new CanvasTexture(bgCanvas);
    tex.mapping = EquirectangularReflectionMapping;
    tex.colorSpace = SRGBColorSpace;
    tex.minFilter = LinearFilter;
    tex.magFilter = LinearFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    return tex;
  }

  private createBokehDiscTexture(): CanvasTexture {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Failed to create bokeh disc texture context');

    const c = size * 0.5;
    const grad = ctx.createRadialGradient(c, c, 0, c, c, c);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.82)');
    grad.addColorStop(0.42, 'rgba(255, 252, 245, 0.55)');
    grad.addColorStop(0.72, 'rgba(255, 249, 238, 0.28)');
    grad.addColorStop(0.9, 'rgba(255, 246, 232, 0.08)');
    grad.addColorStop(1, 'rgba(255, 246, 232, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    const tex = new CanvasTexture(canvas);
    tex.colorSpace = SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  private populateParallaxBokeh(): void {
    interface OrbSpec {
      x: number;
      y: number;
      z: number;
      scale: number;
      color: string;
      opacity: number;
      additive: boolean;
      flickerAmp: number;
    }

    const specs: OrbSpec[] = [
      // -Z hero wall bokeh (candle sconces, window glints, glowing potion vials)
      { x: -15.5, y: 7.5, z: -41, scale: 2.8, color: '#dce8ff', opacity: 0.16, additive: true, flickerAmp: 0.02 },
      { x: -12.5, y: 2.5, z: -42, scale: 2.2, color: '#fff0d4', opacity: 0.18, additive: true, flickerAmp: 0.03 },
      { x: -1.8, y: 10.5, z: -40, scale: 2.1, color: '#ffcf7d', opacity: 0.24, additive: true, flickerAmp: 0.05 },
      { x: 1.5, y: -2.8, z: -41, scale: 1.7, color: '#8de0d6', opacity: 0.2, additive: true, flickerAmp: 0.03 },
      { x: 14.2, y: 8.2, z: -41, scale: 2.8, color: '#e3ecff', opacity: 0.16, additive: true, flickerAmp: 0.02 },
      { x: 17.5, y: 1.8, z: -40, scale: 2.0, color: '#ffd285', opacity: 0.22, additive: true, flickerAmp: 0.05 },
      { x: -24, y: -2.0, z: -38, scale: 1.9, color: '#ffb969', opacity: 0.22, additive: true, flickerAmp: 0.04 },
      { x: 25, y: -3.2, z: -37, scale: 1.8, color: '#c4a6f2', opacity: 0.18, additive: true, flickerAmp: 0.03 },

      // +X hearth wall bokeh (fireplace embers, mantel candles)
      { x: 42, y: -6.5, z: -2.5, scale: 3.1, color: '#ff9c47', opacity: 0.24, additive: true, flickerAmp: 0.07 },
      { x: 41, y: -5.0, z: 2.5, scale: 2.4, color: '#ffc266', opacity: 0.22, additive: true, flickerAmp: 0.06 },
      { x: 40, y: 3.8, z: -8.5, scale: 1.9, color: '#ffdba1', opacity: 0.22, additive: true, flickerAmp: 0.05 },
      { x: 40, y: 4.0, z: 8.5, scale: 1.9, color: '#ffdba1', opacity: 0.22, additive: true, flickerAmp: 0.05 },
      { x: 39, y: 10.5, z: 0, scale: 2.2, color: '#ffe5ba', opacity: 0.15, additive: false, flickerAmp: 0.03 },
      { x: 38, y: -8.5, z: 13, scale: 1.8, color: '#ffad5c', opacity: 0.2, additive: true, flickerAmp: 0.05 },

      // -X bay window wall bokeh (skylight glints & lantern)
      { x: -42, y: 7.2, z: -3.5, scale: 2.9, color: '#dce8ff', opacity: 0.16, additive: true, flickerAmp: 0.02 },
      { x: -42, y: 1.8, z: 4.5, scale: 2.4, color: '#fff1d9', opacity: 0.16, additive: true, flickerAmp: 0.02 },
      { x: -40, y: 3.0, z: -13, scale: 2.0, color: '#ffd082', opacity: 0.22, additive: true, flickerAmp: 0.04 },
      { x: -40, y: 3.2, z: 14, scale: 2.0, color: '#ffd082', opacity: 0.22, additive: true, flickerAmp: 0.04 },
      { x: -39, y: -4.5, z: -1.5, scale: 2.1, color: '#c8d6ee', opacity: 0.14, additive: false, flickerAmp: 0.02 },
      { x: -38, y: 11.0, z: 2.0, scale: 2.2, color: '#e6eeff', opacity: 0.15, additive: true, flickerAmp: 0.02 },

      // +Z back cabinet wall bokeh (pendant lanterns & clerestory)
      { x: -12, y: 10.5, z: 41, scale: 2.4, color: '#ffd68c', opacity: 0.22, additive: true, flickerAmp: 0.05 },
      { x: 12, y: 10.5, z: 41, scale: 2.4, color: '#ffd68c', opacity: 0.22, additive: true, flickerAmp: 0.05 },
      { x: 0, y: 15.5, z: 40, scale: 2.8, color: '#dee8fb', opacity: 0.16, additive: true, flickerAmp: 0.02 },
      { x: 0, y: 1.5, z: 41, scale: 2.0, color: '#ffca78', opacity: 0.2, additive: true, flickerAmp: 0.04 },
      { x: -24, y: -2.0, z: 38, scale: 1.8, color: '#9de2d4', opacity: 0.18, additive: true, flickerAmp: 0.03 },
      { x: 24, y: -3.0, z: 38, scale: 1.8, color: '#f5b873', opacity: 0.18, additive: true, flickerAmp: 0.04 },

      // Upper chandelier & soft ambient depth discs
      { x: -5.5, y: 36, z: -4.5, scale: 2.4, color: '#ffe3ad', opacity: 0.22, additive: true, flickerAmp: 0.05 },
      { x: 5.5, y: 36, z: -4.5, scale: 2.4, color: '#ffe3ad', opacity: 0.22, additive: true, flickerAmp: 0.05 },
      { x: -5.5, y: 36, z: 5.5, scale: 2.4, color: '#ffe3ad', opacity: 0.22, additive: true, flickerAmp: 0.05 },
      { x: 5.5, y: 36, z: 5.5, scale: 2.4, color: '#ffe3ad', opacity: 0.22, additive: true, flickerAmp: 0.05 },
      { x: 28, y: 8.5, z: 28, scale: 2.2, color: '#ffd699', opacity: 0.18, additive: true, flickerAmp: 0.04 },
      { x: -28, y: 8.0, z: 28, scale: 2.2, color: '#d6e3fa', opacity: 0.16, additive: true, flickerAmp: 0.02 },
    ];

    specs.forEach((spec, idx) => {
      const mat = new SpriteMaterial({
        map: this.bokehDiscTexture,
        color: new Color(spec.color),
        transparent: true,
        opacity: spec.opacity,
        blending: spec.additive ? AdditiveBlending : NormalBlending,
        depthWrite: false,
        fog: false,
      });
      this.bokehMaterials.push(mat);

      const sprite = new Sprite(mat);
      sprite.position.set(spec.x, spec.y, spec.z);
      sprite.scale.set(spec.scale, spec.scale, 1);
      this.bokehGroup.add(sprite);

      this.bokehAnims.push({
        sprite,
        baseOpacity: spec.opacity,
        baseScale: spec.scale,
        phase: idx * 0.93,
        speed: 1.4 + (idx % 5) * 0.35,
        flickerAmp: spec.flickerAmp,
      });
    });
  }

  public update(elapsed: number): void {
    for (const anim of this.bokehAnims) {
      const wave = Math.sin(elapsed * anim.speed + anim.phase);
      const secondary = Math.cos(elapsed * (anim.speed * 1.7) + anim.phase * 0.5);
      const mat = anim.sprite.material as SpriteMaterial;
      mat.opacity = Math.max(0.06, anim.baseOpacity + (wave * 0.65 + secondary * 0.35) * anim.flickerAmp);
      const s = anim.baseScale * (1 + wave * 0.035);
      anim.sprite.scale.set(s, s, 1);
    }
  }

  public dispose(): void {
    this.environmentTexture.dispose();
    this.backgroundTexture.dispose();
    this.bokehDiscTexture.dispose();
    for (const mat of this.bokehMaterials) {
      mat.dispose();
    }
    this.bokehMaterials.length = 0;
    this.bokehAnims.length = 0;
  }
}
