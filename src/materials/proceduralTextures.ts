import {
  CanvasTexture,
  Color,
  LinearFilter,
  LinearMipmapLinearFilter,
  NoColorSpace,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three/webgpu';
import type { MaterialDef } from '../types/wand';

export interface ProceduralTextureSet {
  map: CanvasTexture;
  roughnessMap: CanvasTexture;
  bumpMap: CanvasTexture;
}

const textureCache = new Map<string, ProceduralTextureSet>();

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function hash2D(ix: number, iy: number, seed: number): number {
  let n = (ix * 374761393 + iy * 668265263 + seed * 1442695041) | 0;
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function valueNoise2D(x: number, y: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;

  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);

  const a = hash2D(xi, yi, seed);
  const b = hash2D(xi + 1, yi, seed);
  const c = hash2D(xi, yi + 1, seed);
  const d = hash2D(xi + 1, yi + 1, seed);

  return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
}

function fbm(x: number, y: number, seed: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise2D(x * freq, y * freq, seed + i * 31) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.02;
  }
  return sum / norm;
}

function configureTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX = 2,
  repeatY = 2,
): CanvasTexture {
  const tex = new CanvasTexture(canvas);
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? SRGBColorSpace : NoColorSpace;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.magFilter = LinearFilter;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not create 2D canvas context');
  return [canvas, ctx];
}

export function hasProceduralTextures(materialId: string): boolean {
  return textureCache.has(materialId);
}

export function getProceduralTextures(mat: MaterialDef): ProceduralTextureSet {
  const cached = textureCache.get(mat.id);
  if (cached) return cached;

  const size = 256;
  const [albedoCanvas, aCtx] = createCanvas(size);
  const [roughCanvas, rCtx] = createCanvas(size);
  const [bumpCanvas, bCtx] = createCanvas(size);

  const aImg = aCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);

  const c1 = new Color(mat.baseColor);
  const c2 = new Color(mat.secondaryColor);
  const c1r = c1.r * 255;
  const c1g = c1.g * 255;
  const c1b = c1.b * 255;
  const c2r = c2.r * 255;
  const c2g = c2.g * 255;
  const c2b = c2.b * 255;
  const seed = hashString(mat.id);
  const rng = mulberry32(seed);
  const scale = mat.patternScale;

  // Precompute random pyrite/star flecks for certain materials
  const flecks: Array<{ x: number; y: number; r: number; b: number }> = [];
  if (
    mat.proceduralType === 'stone-lapis' ||
    mat.proceduralType === 'arcane-void' ||
    mat.proceduralType === 'arcane-ember'
  ) {
    const count = mat.proceduralType === 'arcane-void' ? 140 : 65;
    for (let i = 0; i < count; i++) {
      flecks.push({
        x: rng() * size,
        y: rng() * size,
        r: 0.7 + rng() * 1.9,
        b: 0.5 + rng() * 0.5,
      });
    }
  }

  const baseRoughByte = Math.round(Math.min(1, Math.max(0.05, mat.roughness)) * 255);

  for (let y = 0; y < size; y++) {
    const ny = y / size;
    for (let x = 0; x < size; x++) {
      const nx = x / size;
      const idx = (y * size + x) * 4;

      let blend = 0.5;
      let bumpVal = 0.5;
      let roughOffset = 0;

      switch (mat.proceduralType) {
        case 'wood': {
          const warp = fbm(nx * 3.5 * scale, ny * 1.6 * scale, seed, 3) * 0.45;
          const rings = Math.sin((nx * 10 * scale + warp * 8) * Math.PI);
          const grain = fbm(nx * 24 * scale, ny * 3.2 * scale, seed + 7, 3);
          const pore = valueNoise2D(nx * 55 * scale, ny * 14 * scale, seed + 19);
          blend = Math.min(1, Math.max(0, 0.5 + rings * 0.3 + (grain - 0.5) * 0.38));
          bumpVal = 0.5 + rings * 0.16 + (pore - 0.5) * 0.28;
          roughOffset = (0.5 - blend) * 40 + (pore - 0.5) * 28;
          break;
        }
        case 'wood-burl': {
          const n1 = fbm(nx * 4.5 * scale, ny * 4.5 * scale, seed, 4);
          const swirl = Math.sin((n1 * 12 + nx * 2) * Math.PI);
          const fine = fbm(nx * 18 * scale, ny * 8 * scale, seed + 13, 3);
          blend = Math.min(1, Math.max(0, 0.5 + swirl * 0.28 + (fine - 0.5) * 0.35));
          bumpVal = 0.5 + swirl * 0.2 + (fine - 0.5) * 0.3;
          roughOffset = (1 - blend) * 35;
          break;
        }
        case 'wood-birch': {
          const grain = fbm(nx * 16 * scale, ny * 4 * scale, seed, 3);
          const band = fbm(nx * 2.2 * scale, ny * 14 * scale, seed + 29, 3);
          const lenticel = band > 0.67 ? (band - 0.67) * 3.0 : 0;
          blend = Math.min(1, Math.max(0, 0.78 - lenticel * 0.75 + (grain - 0.5) * 0.18));
          bumpVal = 0.58 - lenticel * 0.35 + (grain - 0.5) * 0.14;
          roughOffset = lenticel * 55;
          break;
        }
        case 'metal-brushed': {
          const streak = fbm(nx * 6 * scale, ny * 54 * scale, seed, 3);
          const micro = valueNoise2D(nx * 28 * scale, ny * 72 * scale, seed + 5);
          blend = 0.3 + streak * 0.55 + (micro - 0.5) * 0.15;
          bumpVal = 0.5 + (streak - 0.5) * 0.24 + (micro - 0.5) * 0.16;
          roughOffset = (streak - 0.5) * 36;
          break;
        }
        case 'metal-damascus': {
          const w = fbm(nx * 4 * scale, ny * 4 * scale, seed, 4);
          const band = Math.sin((nx * 8 + ny * 3 + w * 7) * Math.PI * 1.4);
          blend = Math.min(1, Math.max(0, 0.5 + band * 0.44));
          bumpVal = 0.5 + band * 0.24;
          roughOffset = band * 34;
          break;
        }
        case 'metal-oxidized': {
          const patina = fbm(nx * 5 * scale, ny * 5 * scale, seed, 4);
          const pit = valueNoise2D(nx * 24 * scale, ny * 24 * scale, seed + 17);
          blend = patina > 0.54 ? Math.min(1, (patina - 0.54) * 2.3) : 0.12 * patina;
          bumpVal = 0.5 + (patina - 0.5) * 0.35 + (pit - 0.5) * 0.22;
          roughOffset = blend * 85;
          break;
        }
        case 'metal-meteorite': {
          const d1 = Math.abs(Math.sin((nx * 9 + ny * 9) * Math.PI * scale));
          const d2 = Math.abs(Math.sin((nx * 9 - ny * 9) * Math.PI * scale));
          const n = fbm(nx * 6 * scale, ny * 6 * scale, seed, 3);
          const lattice = d1 * 0.45 + d2 * 0.45 + n * 0.25;
          blend = Math.min(1, Math.max(0, lattice * 0.78));
          bumpVal = 0.5 + (d1 - d2) * 0.22 + (n - 0.5) * 0.2;
          roughOffset = (0.5 - lattice) * 36;
          break;
        }
        case 'stone-bone': {
          const stria = fbm(nx * 3 * scale, ny * 26 * scale, seed, 3);
          const age = fbm(nx * 4 * scale, ny * 4 * scale, seed + 23, 3);
          blend = Math.min(1, Math.max(0, 0.4 + stria * 0.35 + (age - 0.5) * 0.35));
          bumpVal = 0.5 + (stria - 0.5) * 0.22;
          roughOffset = (0.5 - age) * 38;
          break;
        }
        case 'stone-obsidian': {
          const conch = Math.sin(fbm(nx * 3.2 * scale, ny * 3.2 * scale, seed, 4) * 14);
          const sheen = fbm(nx * 7 * scale, ny * 7 * scale, seed + 11, 2);
          blend = Math.min(1, Math.max(0, 0.48 + conch * 0.24 + (sheen - 0.5) * 0.24));
          bumpVal = 0.5 + conch * 0.14;
          roughOffset = conch * 16;
          break;
        }
        case 'stone-marble':
        case 'stone-lapis': {
          const warp = fbm(nx * 3.5 * scale, ny * 3.5 * scale, seed, 4);
          const vein = 1 - Math.abs(Math.sin((nx * 4 + ny * 3 + warp * 5.2) * Math.PI));
          const veinSharp = Math.pow(vein, 3.2);
          const cloud = fbm(nx * 6 * scale, ny * 6 * scale, seed + 37, 3);
          blend = Math.min(1, Math.max(0, cloud * 0.65 + veinSharp * 0.45));
          bumpVal = 0.5 + veinSharp * 0.2 + (cloud - 0.5) * 0.14;
          roughOffset = (0.5 - veinSharp) * 24;
          break;
        }
        case 'arcane-crystal': {
          const fx = Math.floor(nx * 6 * scale) / (6 * scale);
          const fy = Math.floor(ny * 6 * scale) / (6 * scale);
          const facet = valueNoise2D(fx * 20, fy * 20, seed);
          const shimmer = fbm(nx * 8 * scale, ny * 8 * scale, seed + 41, 3);
          blend = Math.min(1, Math.max(0, facet * 0.6 + shimmer * 0.4));
          bumpVal = 0.4 + facet * 0.35;
          roughOffset = (facet - 0.5) * 20;
          break;
        }
        case 'arcane-opal': {
          const swirl = fbm(nx * 4 * scale, ny * 4 * scale, seed, 4);
          const shimmer = Math.sin((nx * 5 + swirl * 6) * Math.PI);
          blend = 0.5 + shimmer * 0.35;
          bumpVal = 0.5 + swirl * 0.12;
          roughOffset = shimmer * 12;
          break;
        }
        case 'arcane-ember': {
          const warp = fbm(nx * 4 * scale, ny * 4 * scale, seed, 4);
          const crack = 1 - Math.abs(Math.sin((nx * 3.5 - ny * 2.5 + warp * 5) * Math.PI));
          const magma = Math.pow(crack, 4.5);
          blend = Math.min(1, Math.max(0, magma * 0.9 + warp * 0.15));
          bumpVal = 0.55 - magma * 0.38;
          roughOffset = (1 - magma) * 28;
          break;
        }
        case 'arcane-void': {
          const neb = fbm(nx * 3.6 * scale, ny * 3.6 * scale, seed, 4);
          const dust = fbm(nx * 10 * scale, ny * 10 * scale, seed + 53, 3);
          blend = Math.min(1, Math.max(0, neb * 0.65 + dust * 0.35));
          bumpVal = 0.5 + (neb - 0.5) * 0.16;
          roughOffset = (0.5 - neb) * 18;
          break;
        }
      }

      const invBlend = 1 - blend;
      const r = Math.round(c2r * invBlend + c1r * blend);
      const g = Math.round(c2g * invBlend + c1g * blend);
      const b = Math.round(c2b * invBlend + c1b * blend);

      aImg.data[idx] = Math.min(255, Math.max(0, r));
      aImg.data[idx + 1] = Math.min(255, Math.max(0, g));
      aImg.data[idx + 2] = Math.min(255, Math.max(0, b));
      aImg.data[idx + 3] = 255;

      const roughByte = Math.min(248, Math.max(12, Math.round(baseRoughByte + roughOffset)));
      rImg.data[idx] = roughByte;
      rImg.data[idx + 1] = roughByte;
      rImg.data[idx + 2] = roughByte;
      rImg.data[idx + 3] = 255;

      const bumpByte = Math.min(255, Math.max(0, Math.round(bumpVal * 255)));
      bImg.data[idx] = bumpByte;
      bImg.data[idx + 1] = bumpByte;
      bImg.data[idx + 2] = bumpByte;
      bImg.data[idx + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  // Paint flecks (gold pyrite in lapis, stars in void, hot embers in emberglass)
  if (flecks.length > 0) {
    for (const f of flecks) {
      if (mat.proceduralType === 'stone-lapis') {
        aCtx.fillStyle = `rgba(225, 190, 92, ${f.b * 0.85})`;
      } else if (mat.proceduralType === 'arcane-void') {
        aCtx.fillStyle = `rgba(205, 224, 255, ${f.b * 0.9})`;
      } else {
        aCtx.fillStyle = `rgba(255, 195, 85, ${f.b * 0.9})`;
      }
      aCtx.beginPath();
      aCtx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      aCtx.fill();
    }
  }

  const set: ProceduralTextureSet = {
    map: configureTexture(albedoCanvas, true, 2, 2),
    roughnessMap: configureTexture(roughCanvas, false, 2, 2),
    bumpMap: configureTexture(bumpCanvas, false, 2, 2),
  };
  textureCache.set(mat.id, set);
  return set;
}

let glowSpriteCache: CanvasTexture | null = null;
export function getGlowSpriteTexture(): CanvasTexture {
  if (glowSpriteCache) return glowSpriteCache;
  const size = 128;
  const [canvas, ctx] = createCanvas(size);
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.22, 'rgba(255, 248, 232, 0.85)');
  grad.addColorStop(0.55, 'rgba(255, 220, 160, 0.28)');
  grad.addColorStop(1, 'rgba(255, 200, 120, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.needsUpdate = true;
  glowSpriteCache = tex;
  return tex;
}

let runeRingCache: CanvasTexture | null = null;
export function getAstrolabeRingTexture(): CanvasTexture {
  if (runeRingCache) return runeRingCache;
  const size = 512;
  const [canvas, ctx] = createCanvas(size);
  const cx = size / 2;
  const cy = size / 2;

  ctx.clearRect(0, 0, size, size);

  // Outer brass rings
  ctx.strokeStyle = 'rgba(225, 186, 112, 0.72)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 240, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(225, 186, 112, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 204, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, 174, 0, Math.PI * 2);
  ctx.stroke();

  // Radial degree ticks & arcane runes
  const glyphs = ['᚛', '᚜', '✦', '☉', '☽', '✧', 'ᚐ', 'ᚔ', '◈', '✶', 'ᚖ', '⊹'];
  ctx.font = '20px serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(245, 212, 146, 0.8)';

  for (let i = 0; i < 48; i++) {
    const angle = (i / 48) * Math.PI * 2;
    const innerR = i % 4 === 0 ? 204 : 216;
    const outerR = 236;
    ctx.strokeStyle = i % 4 === 0 ? 'rgba(245, 212, 146, 0.75)' : 'rgba(225, 186, 112, 0.38)';
    ctx.lineWidth = i % 4 === 0 ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * innerR, cy + Math.sin(angle) * innerR);
    ctx.lineTo(cx + Math.cos(angle) * outerR, cy + Math.sin(angle) * outerR);
    ctx.stroke();

    if (i % 4 === 2) {
      const gx = cx + Math.cos(angle) * 189;
      const gy = cy + Math.sin(angle) * 189;
      ctx.save();
      ctx.translate(gx, gy);
      ctx.rotate(angle + Math.PI / 2);
      ctx.fillText(glyphs[(i / 4) | 0], 0, 0);
      ctx.restore();
    }
  }

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.needsUpdate = true;
  runeRingCache = tex;
  return tex;
}
