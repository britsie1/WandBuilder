import { Color, DoubleSide, MeshPhysicalMaterial } from 'three/webgpu';
import type { CoreVariant, MaterialDef, OuterPartCategory } from '../types/wand';
import { getProceduralTextures } from './proceduralTextures';

const shellMaterialCache = new Map<string, MeshPhysicalMaterial>();

export function normalizeMaterialBrightness(val?: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 0;
  return Math.max(-1, Math.min(1, val));
}

export function normalizeGlowBrightness(val?: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 1;
  return Math.max(0, Math.min(2, val));
}

export function resolveCoreColors(
  coreVariant: CoreVariant,
  customGlowColor?: string | null,
): { primaryHex: string; secondaryHex: string; primary: Color; secondary: Color } {
  if (typeof customGlowColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(customGlowColor)) {
    const primary = new Color(customGlowColor);
    const secondary = primary.clone().lerp(new Color('#ffffff'), 0.45);
    return {
      primaryHex: `#${primary.getHexString()}`,
      secondaryHex: `#${secondary.getHexString()}`,
      primary,
      secondary,
    };
  }

  const primary = new Color(coreVariant.primaryColor);
  const secondary = new Color(coreVariant.secondaryColor);
  return {
    primaryHex: coreVariant.primaryColor,
    secondaryHex: coreVariant.secondaryColor,
    primary,
    secondary,
  };
}

export function getMaterialFeatureSignature(matDef: MaterialDef): string {
  return (
    (matDef.clearcoat > 0 ? 'C' : '') +
    (matDef.iridescence > 0 ? 'I' : '') +
    (matDef.transmission > 0 ? 'T' : '') +
    (matDef.emissiveIntensity > 0 ? 'E' : '')
  );
}

export interface SavedShellMaterialState {
  opacity: number;
  transparent: boolean;
  depthWrite: boolean;
  emissive: Color;
  emissiveIntensity: number;
  roughness: number;
  metalness: number;
}

export function applyBrightnessToShellMaterial(
  mat: MeshPhysicalMaterial,
  matDef: MaterialDef,
  brightness = 0,
): void {
  const b = normalizeMaterialBrightness(brightness);
  const cBase = new Color(matDef.baseColor);
  const linLum = 0.2126 * cBase.r + 0.7152 * cBase.g + 0.0722 * cBase.b;
  const gpuLum = Math.pow(Math.max(0.001, linLum), 2.2);

  let colorScale = 1;
  if (b < -1e-4) {
    colorScale = Math.pow(0.12, -b);
  } else if (b > 1e-4) {
    const maxScale = Math.min(8.0, Math.max(1.35, 0.78 / Math.max(0.04, Math.sqrt(gpuLum))));
    colorScale = Math.pow(maxScale, b);
  }

  mat.color.setRGB(colorScale, colorScale, colorScale);

  const baseEnv = matDef.category === 'metal' ? 1.35 : 0.95;
  const darkFactor = Math.max(0, Math.min(1, (0.08 - linLum) / 0.08));
  mat.envMapIntensity =
    baseEnv * (b >= 0 ? 1 + b * (0.6 + darkFactor * 1.0) : Math.pow(0.28, -b));

  const saved = mat.userData.originalState as SavedShellMaterialState | undefined;
  const baseEmissive = new Color(matDef.emissiveColor);
  let nextEmissiveIntensity =
    matDef.emissiveIntensity * (b >= 0 ? 1 + b * 0.65 : Math.pow(0.18, -b));

  const nextEmissive = baseEmissive.clone();
  if (b > 0 && darkFactor > 0) {
    const hsl = { h: 0, s: 0, l: 0 };
    cBase.getHSL(hsl);
    const liftedTint = new Color().setHSL(hsl.h, hsl.s * 0.85, Math.max(hsl.l, 0.32));
    if (matDef.emissiveIntensity === 0) {
      nextEmissive.copy(liftedTint);
    } else {
      nextEmissive.lerp(liftedTint, 0.65);
    }
    nextEmissiveIntensity += darkFactor * 0.18 * b;
  }

  if (saved) {
    saved.emissive.copy(nextEmissive);
    saved.emissiveIntensity = nextEmissiveIntensity;
  }
  mat.emissive.copy(nextEmissive);
  mat.emissiveIntensity = nextEmissiveIntensity;
}

export function getPartShellMaterial(
  partCat: OuterPartCategory,
  matDef: MaterialDef,
  brightness = 0,
): MeshPhysicalMaterial {
  const cacheKey = `${partCat}:${matDef.id}`;
  const existing = shellMaterialCache.get(cacheKey);
  if (existing) {
    applyBrightnessToShellMaterial(existing, matDef, brightness);
    return existing;
  }

  const textures = getProceduralTextures(matDef);

  const material = new MeshPhysicalMaterial({
    color: new Color('#ffffff'),
    map: textures.map,
    roughnessMap: textures.roughnessMap,
    bumpMap: textures.bumpMap,
    bumpScale: matDef.bumpScale,
    roughness: matDef.roughness,
    metalness: matDef.metalness,
    clearcoat: matDef.clearcoat,
    clearcoatRoughness: matDef.clearcoatRoughness,
    ior: matDef.ior,
    iridescence: matDef.iridescence,
    iridescenceIOR: 1.38,
    emissive: new Color(matDef.emissiveColor),
    emissiveIntensity: matDef.emissiveIntensity,
    envMapIntensity: matDef.category === 'metal' ? 1.35 : 0.95,
    side: DoubleSide,
  });

  if (matDef.transmission > 0) {
    material.transmission = matDef.transmission;
    material.thickness = 0.6;
  }

  const saved: SavedShellMaterialState = {
    opacity: 1,
    transparent: material.transparent,
    depthWrite: true,
    emissive: material.emissive.clone(),
    emissiveIntensity: material.emissiveIntensity,
    roughness: material.roughness,
    metalness: material.metalness,
  };
  material.userData.originalState = saved;
  material.userData.isShellMaterial = true;

  applyBrightnessToShellMaterial(material, matDef, brightness);
  shellMaterialCache.set(cacheKey, material);
  return material;
}

export function getShellMaterial(matDef: MaterialDef): MeshPhysicalMaterial {
  return getPartShellMaterial('handle', matDef, 0);
}

export function createCoreMaterial(
  coreVariant: CoreVariant,
  glowColor?: string | null,
  glowBrightness = 1,
): MeshPhysicalMaterial {
  const mat = new MeshPhysicalMaterial({
    roughness: 0.16,
    metalness: 0.22,
    clearcoat: 0.9,
    clearcoatRoughness: 0.1,
    iridescence: 0.42,
    envMapIntensity: 1.4,
    side: DoubleSide,
  });
  mat.userData.isCoreMaterial = true;
  updateCoreMaterial(mat, coreVariant, glowColor, glowBrightness);
  return mat;
}

export function updateCoreMaterial(
  mat: MeshPhysicalMaterial,
  coreVariant: CoreVariant,
  glowColor?: string | null,
  glowBrightness = 1,
): void {
  const { primary, secondary } = resolveCoreColors(coreVariant, glowColor);
  const gb = normalizeGlowBrightness(glowBrightness);

  mat.color.copy(primary).lerp(secondary, 0.22);
  mat.map = null;
  mat.roughnessMap = null;
  mat.bumpMap = null;
  mat.roughness = 0.16;
  mat.metalness = 0.22;
  mat.clearcoat = 0.9;
  mat.iridescence = 0.42;
  mat.emissive.copy(primary).lerp(secondary, 0.25);
  mat.emissiveIntensity = coreVariant.emissiveIntensity * 0.85 * gb;
  mat.userData.baseEmissiveIntensity = mat.emissiveIntensity;
}

export function createRuneAccentMaterial(
  coreVariant: CoreVariant,
  glowColor?: string | null,
  glowBrightness = 1,
): MeshPhysicalMaterial {
  const mat = new MeshPhysicalMaterial({
    roughness: 0.22,
    metalness: 0.3,
    clearcoat: 0.8,
    side: DoubleSide,
  });
  mat.userData.isRuneAccent = true;
  updateRuneAccentMaterial(mat, coreVariant, glowColor, glowBrightness);
  return mat;
}

export function updateRuneAccentMaterial(
  mat: MeshPhysicalMaterial,
  coreVariant: CoreVariant,
  glowColor?: string | null,
  glowBrightness = 1,
): void {
  const { primary, secondary } = resolveCoreColors(coreVariant, glowColor);
  const gb = normalizeGlowBrightness(glowBrightness);
  const colorBlend = Math.min(1, gb);

  mat.color.copy(primary).lerp(secondary, 0.3 + 0.7 * colorBlend);
  mat.emissive.copy(primary);
  mat.emissiveIntensity = 1.45 * gb;
  mat.userData.baseEmissiveIntensity = mat.emissiveIntensity;
}

export function applyXRayToShellMaterial(
  mat: MeshPhysicalMaterial,
  xrayFactor: number,
  coreColorHex: string,
): void {
  const saved = mat.userData.originalState as SavedShellMaterialState | undefined;
  if (!saved) return;

  const prevTransparent = mat.transparent;
  const prevDepthWrite = mat.depthWrite;

  if (xrayFactor <= 0.005) {
    mat.opacity = saved.opacity;
    mat.transparent = saved.transparent;
    mat.depthWrite = saved.depthWrite;
    mat.emissive.copy(saved.emissive);
    mat.emissiveIntensity = saved.emissiveIntensity;
    mat.roughness = saved.roughness;
    mat.metalness = saved.metalness;
    if (mat.transparent !== prevTransparent || mat.depthWrite !== prevDepthWrite) {
      mat.needsUpdate = true;
    }
    return;
  }

  const coreTint = new Color(coreColorHex);
  const ghostEmissive = saved.emissive.clone().lerp(coreTint, 0.38 * xrayFactor);

  mat.transparent = true;
  mat.depthWrite = false;
  mat.opacity = 1 - xrayFactor * 0.84; // down to ~0.16 at full X-Ray
  mat.emissive.copy(ghostEmissive);
  mat.emissiveIntensity = saved.emissiveIntensity + xrayFactor * 0.36;
  mat.roughness = saved.roughness * (1 - xrayFactor * 0.55) + 0.08 * xrayFactor;
  mat.metalness = saved.metalness * (1 - xrayFactor * 0.65);
  if (mat.transparent !== prevTransparent || mat.depthWrite !== prevDepthWrite) {
    mat.needsUpdate = true;
  }
}
