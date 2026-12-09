import { Color, DoubleSide, MeshPhysicalMaterial } from 'three/webgpu';
import type { CoreVariant, MaterialDef } from '../types/wand';
import { getProceduralTextures } from './proceduralTextures';

const shellMaterialCache = new Map<string, MeshPhysicalMaterial>();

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

export function getShellMaterial(matDef: MaterialDef): MeshPhysicalMaterial {
  const existing = shellMaterialCache.get(matDef.id);
  if (existing) return existing;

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

  shellMaterialCache.set(matDef.id, material);
  return material;
}

export function createCoreMaterial(
  coreVariant: CoreVariant,
  matDef: MaterialDef,
): MeshPhysicalMaterial {
  const mat = new MeshPhysicalMaterial({
    clearcoatRoughness: 0.1,
    envMapIntensity: 1.4,
    side: DoubleSide,
  });
  mat.userData.isCoreMaterial = true;
  updateCoreMaterial(mat, coreVariant, matDef);
  return mat;
}

export function updateCoreMaterial(
  mat: MeshPhysicalMaterial,
  coreVariant: CoreVariant,
  matDef: MaterialDef,
): void {
  const textures = getProceduralTextures(matDef);
  const corePrimary = new Color(coreVariant.primaryColor);
  const coreSecondary = new Color(coreVariant.secondaryColor);
  const matTint = new Color(matDef.baseColor);

  // Blend material hue into the core's radiant color so material swaps visibly alter core luster
  const blendedBase = corePrimary.clone().lerp(matTint, 0.36);
  const blendedEmissive = corePrimary.clone().lerp(coreSecondary, 0.25).lerp(matTint, 0.18);

  mat.color.copy(blendedBase);
  mat.map = textures.map;
  mat.roughnessMap = textures.roughnessMap;
  mat.bumpMap = textures.bumpMap;
  mat.bumpScale = matDef.bumpScale * 0.7;
  mat.roughness = Math.min(0.45, matDef.roughness * 0.65);
  mat.metalness = Math.max(0.15, matDef.metalness * 0.55);
  mat.clearcoat = Math.max(0.55, matDef.clearcoat);
  mat.iridescence = Math.max(0.35, matDef.iridescence);
  mat.emissive.copy(blendedEmissive);
  mat.emissiveIntensity = coreVariant.emissiveIntensity * 0.78;
  mat.userData.baseEmissiveIntensity = mat.emissiveIntensity;
}

export function createRuneAccentMaterial(coreVariant: CoreVariant): MeshPhysicalMaterial {
  const mat = new MeshPhysicalMaterial({
    roughness: 0.22,
    metalness: 0.3,
    clearcoat: 0.8,
    side: DoubleSide,
  });
  mat.userData.isRuneAccent = true;
  updateRuneAccentMaterial(mat, coreVariant);
  return mat;
}

export function updateRuneAccentMaterial(
  mat: MeshPhysicalMaterial,
  coreVariant: CoreVariant,
): void {
  mat.color.set(coreVariant.secondaryColor);
  mat.emissive.set(coreVariant.primaryColor);
  mat.emissiveIntensity = 1.45;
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
