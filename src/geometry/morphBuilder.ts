import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Matrix4,
  Mesh,
  Vector3,
} from 'three/webgpu';
import type { MorphSliderSpec, PartCategory, PartMorphValues } from '../types/wand';
import { R_HJ, R_PH } from './geometryUtils';

export const MORPH_SPECS_BY_CATEGORY: Record<PartCategory, MorphSliderSpec[]> = {
  pommel: [
    { id: 'length', label: 'Length', minLabel: 'Compact', maxLabel: 'Elongated' },
    { id: 'scale', label: 'Bulk & Scale', minLabel: 'Delicate', maxLabel: 'Bold' },
    { id: 'flare', label: 'Ornament Flare', minLabel: 'Tucked', maxLabel: 'Flared' },
  ],
  handle: [
    { id: 'length', label: 'Grip Length', minLabel: 'Short', maxLabel: 'Long' },
    { id: 'girth', label: 'Grip Girth', minLabel: 'Slender', maxLabel: 'Full' },
    { id: 'sculpt', label: 'Carving Depth', minLabel: 'Subtle', maxLabel: 'Deep' },
  ],
  joint: [
    { id: 'length', label: 'Collar Length', minLabel: 'Compact', maxLabel: 'Tall' },
    { id: 'spread', label: 'Ornament Spread', minLabel: 'Tight', maxLabel: 'Wide' },
    { id: 'width', label: 'Collar Width', minLabel: 'Trim', maxLabel: 'Broad' },
  ],
  tip: [
    { id: 'length', label: 'Shaft Length', minLabel: 'Short', maxLabel: 'Long' },
    { id: 'taper', label: 'Shaft Thickness', minLabel: 'Needle', maxLabel: 'Stout' },
    { id: 'curve', label: 'Arc & Sweep', minLabel: 'Swept Left', maxLabel: 'Swept Right' },
  ],
  core: [
    { id: 'spread', label: 'Core Spread', minLabel: 'Tight', maxLabel: 'Wide' },
    { id: 'intensity', label: 'Filament Boldness', minLabel: 'Fine', maxLabel: 'Lush' },
  ],
};

export const PART_LENGTH_MORPH_AMP: Record<PartCategory, number> = {
  pommel: 0.28,
  handle: 0.24,
  joint: 0.28,
  tip: 0.26,
  core: 0,
};

export const TIP_CURVE_APEX_X = 0.56;
export const TIP_CURVE_APEX_Z = 0.14;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(1e-6, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function createDefaultMorphs(category: PartCategory): PartMorphValues {
  const out: PartMorphValues = {};
  for (const spec of MORPH_SPECS_BY_CATEGORY[category]) {
    out[spec.id] = 0;
  }
  return out;
}

export function normalizeMorphs(
  category: PartCategory,
  partial?: PartMorphValues,
): PartMorphValues {
  const out: PartMorphValues = {};
  for (const spec of MORPH_SPECS_BY_CATEGORY[category]) {
    const raw = partial?.[spec.id];
    out[spec.id] = typeof raw === 'number' && Number.isFinite(raw) ? clamp(raw, -1, 1) : 0;
  }
  return out;
}

export function computeTipCurveOffset(t: number): { x: number; z: number } {
  const clamped = clamp(t, 0, 1);
  const fade = smoothstep(0, 0.16, clamped);
  return {
    x: fade * Math.pow(clamped, 1.35) * TIP_CURVE_APEX_X,
    z: fade * Math.sin(clamped * Math.PI * 1.15) * TIP_CURVE_APEX_Z,
  };
}

function computeSeamFade(category: PartCategory, t: number): number {
  switch (category) {
    case 'pommel':
      return 1 - smoothstep(0.76, 1.0, t);
    case 'handle':
      return smoothstep(0, 0.14, t) * (1 - smoothstep(0.86, 1.0, t));
    case 'joint':
      return smoothstep(0, 0.15, t) * (1 - smoothstep(0.85, 1.0, t));
    case 'tip':
      return smoothstep(0, 0.14, t);
    case 'core':
    default:
      return 1;
  }
}

function computePartDisplacement(
  category: PartCategory,
  morphId: string,
  x: number,
  y: number,
  z: number,
  partLength: number,
): { dx: number; dy: number; dz: number } {
  const safeLen = Math.max(0.001, partLength);
  const t = clamp(y / safeLen, 0, 1);
  const seamFade = computeSeamFade(category, t);
  const r = Math.hypot(x, z);
  const ux = r > 1e-5 ? x / r : 0;
  const uz = r > 1e-5 ? z / r : 0;

  if (morphId === 'length') {
    return { dx: 0, dy: y * PART_LENGTH_MORPH_AMP[category], dz: 0 };
  }

  switch (category) {
    case 'pommel': {
      if (morphId === 'scale') {
        const dr = r * 0.28 * seamFade;
        return { dx: ux * dr, dy: 0, dz: uz * dr };
      }
      if (morphId === 'flare') {
        const outerWeight = smoothstep(0.16, 0.42, r) * (1 - smoothstep(0.68, 0.96, t));
        const dr = (0.12 + r * 0.28) * outerWeight;
        const dy = -0.06 * outerWeight * (1 - t);
        return { dx: ux * dr, dy, dz: uz * dr };
      }
      return { dx: 0, dy: 0, dz: 0 };
    }

    case 'handle': {
      if (morphId === 'girth') {
        const dr = r * 0.25 * seamFade;
        return { dx: ux * dr, dy: 0, dz: uz * dr };
      }
      if (morphId === 'sculpt') {
        const rCanon = R_PH * (1 - t) + R_HJ * t;
        const relief = r - rCanon;
        const palmContour = Math.sin(t * Math.PI) * 0.045;
        const dr = (relief * 0.72 + palmContour) * seamFade;
        return { dx: ux * dr, dy: 0, dz: uz * dr };
      }
      return { dx: 0, dy: 0, dz: 0 };
    }

    case 'joint': {
      if (morphId === 'spread') {
        const outerWeight = smoothstep(0.24, 0.42, r) * seamFade;
        const dr = (0.11 + r * 0.3) * outerWeight;
        return { dx: ux * dr, dy: 0, dz: uz * dr };
      }
      if (morphId === 'width') {
        const dr = r * 0.24 * seamFade;
        return { dx: ux * dr, dy: 0, dz: uz * dr };
      }
      return { dx: 0, dy: 0, dz: 0 };
    }

    case 'tip': {
      if (morphId === 'taper') {
        const dr = r * 0.32 * seamFade;
        return { dx: ux * dr, dy: 0, dz: uz * dr };
      }
      if (morphId === 'curve') {
        const off = computeTipCurveOffset(t);
        return { dx: off.x, dy: 0, dz: off.z };
      }
      return { dx: 0, dy: 0, dz: 0 };
    }

    case 'core': {
      if (morphId === 'spread') {
        const dr = r * 0.36;
        return { dx: ux * dr, dy: 0, dz: uz * dr };
      }
      if (morphId === 'intensity') {
        const dr = 0.018 + r * 0.24;
        return { dx: ux * dr, dy: 0, dz: uz * dr };
      }
      return { dx: 0, dy: 0, dz: 0 };
    }
  }
}

export interface CoreTipMapping {
  coreStartY: number;
  tipStartY: number;
  tipLength: number;
}

interface CpuMorphTarget {
  id: string;
  deltaPositions: Float32Array;
  deltaNormals: Float32Array;
}

interface CpuMorphData {
  basePositions: Float32Array;
  baseNormals: Float32Array;
  targets: CpuMorphTarget[];
  lastApplied: Record<string, number> | null;
}

interface PartMorphMeta {
  partLength: number;
  category: PartCategory;
  coreTipMapping?: CoreTipMapping;
  baked: boolean;
}

function getCategorySpecs(category: PartCategory, coreTipMapping?: CoreTipMapping): MorphSliderSpec[] {
  if (category === 'core' && coreTipMapping) {
    return [
      ...MORPH_SPECS_BY_CATEGORY.core,
      { id: 'curve', label: 'Tip Curve Sync', minLabel: 'Left', maxLabel: 'Right' },
    ];
  }
  return MORPH_SPECS_BY_CATEGORY[category];
}

function getSelfAnimatedRadialScale(morphId: string): number {
  if (morphId === 'scale' || morphId === 'width' || morphId === 'taper') return 0.22;
  if (morphId === 'girth') return 0.24;
  if (morphId === 'flare' || morphId === 'spread') return 0.28;
  if (morphId === 'intensity') return 0.25;
  return 0;
}

/**
 * Records base transforms on animated sub-meshes/groups and registers lazy CPU morph metadata
 * without creating GPU MorphNode shader variants.
 */
export function preparePartForMorphs(
  partGroup: Group,
  partLength: number,
  category: PartCategory,
  coreTipMapping?: CoreTipMapping,
): void {
  const meta: PartMorphMeta = {
    partLength,
    category,
    coreTipMapping,
    baked: false,
  };
  partGroup.userData.morphMeta = meta;

  partGroup.traverse((obj) => {
    if ((obj as Mesh).isMesh) {
      const mesh = obj as Mesh;
      mesh.frustumCulled = false;
      const isSelfAnimated = Boolean(mesh.userData.animate || mesh.userData.coreAnim);
      if (isSelfAnimated) {
        mesh.userData.baseLocalPos = mesh.position.clone();
        mesh.userData.baseLocalScale = mesh.scale.clone();
        mesh.userData.morphScale = mesh.scale.clone();
        mesh.userData.morphCategory = category;
      }
    } else if (
      (obj.userData.animate === 'gear' || obj.userData.animate === 'astrolabe') &&
      !obj.userData.baseLocalPos
    ) {
      obj.userData.baseLocalPos = obj.position.clone();
      obj.userData.baseLocalScale = obj.scale.clone();
      obj.userData.morphCategory = category;
    }
  });
}

function bakePartCpuMorphs(partGroup: Group): void {
  const meta = partGroup.userData.morphMeta as PartMorphMeta | undefined;
  if (!meta || meta.baked) return;

  partGroup.updateMatrixWorld(true);
  const invPartWorld = partGroup.matrixWorld.clone().invert();
  const seenGeoms = new Set<BufferGeometry>();
  const specs = getCategorySpecs(meta.category, meta.coreTipMapping);

  const vLocal = new Vector3();
  const vPart = new Vector3();
  const vTargetLocal = new Vector3();

  partGroup.traverse((obj) => {
    if (!(obj as Mesh).isMesh) return;
    const mesh = obj as Mesh;
    const isSelfAnimated = Boolean(mesh.userData.animate || mesh.userData.coreAnim);
    const isGearChild = Boolean(
      mesh.userData.isGearChild ||
        (mesh.parent &&
          mesh.parent !== partGroup &&
          (mesh.parent.userData.animate === 'gear' || mesh.parent.userData.animate === 'astrolabe')),
    );
    if (isSelfAnimated || isGearChild) return;

    if (seenGeoms.has(mesh.geometry)) {
      mesh.geometry = mesh.geometry.clone();
    }
    seenGeoms.add(mesh.geometry);

    const geom = mesh.geometry;
    const posAttr = geom.getAttribute('position');
    if (!posAttr) return;

    if (!geom.getAttribute('normal')) {
      geom.computeVertexNormals();
    }
    const baseNormAttr = geom.getAttribute('normal');

    const meshToPart = new Matrix4().multiplyMatrices(invPartWorld, mesh.matrixWorld);
    const partToMesh = meshToPart.clone().invert();

    const vertexCount = posAttr.count;
    const basePositions = new Float32Array(vertexCount * 3);
    const baseNormals = new Float32Array(vertexCount * 3);
    for (let i = 0; i < vertexCount; i++) {
      const i3 = i * 3;
      basePositions[i3] = posAttr.getX(i);
      basePositions[i3 + 1] = posAttr.getY(i);
      basePositions[i3 + 2] = posAttr.getZ(i);
      baseNormals[i3] = baseNormAttr.getX(i);
      baseNormals[i3 + 1] = baseNormAttr.getY(i);
      baseNormals[i3 + 2] = baseNormAttr.getZ(i);
    }

    const indexAttr = geom.getIndex();
    const targets: CpuMorphTarget[] = [];

    for (const spec of specs) {
      const targetPositions = new Float32Array(vertexCount * 3);
      const deltaPositions = new Float32Array(vertexCount * 3);

      for (let i = 0; i < vertexCount; i++) {
        vLocal.fromBufferAttribute(posAttr, i);
        vPart.copy(vLocal).applyMatrix4(meshToPart);

        if (meta.category === 'core' && spec.id === 'curve' && meta.coreTipMapping) {
          const yWand = meta.coreTipMapping.coreStartY + vPart.y;
          const tTip = clamp(
            (yWand - meta.coreTipMapping.tipStartY) / Math.max(0.001, meta.coreTipMapping.tipLength),
            0,
            1,
          );
          const off = computeTipCurveOffset(tTip);
          vPart.x += off.x;
          vPart.z += off.z;
          vTargetLocal.copy(vPart).applyMatrix4(partToMesh);
        } else {
          const disp = computePartDisplacement(
            meta.category,
            spec.id,
            vPart.x,
            vPart.y,
            vPart.z,
            meta.partLength,
          );
          vPart.x += disp.dx;
          vPart.y += disp.dy;
          vPart.z += disp.dz;
          vTargetLocal.copy(vPart).applyMatrix4(partToMesh);
        }

        const i3 = i * 3;
        targetPositions[i3] = vTargetLocal.x;
        targetPositions[i3 + 1] = vTargetLocal.y;
        targetPositions[i3 + 2] = vTargetLocal.z;

        deltaPositions[i3] = vTargetLocal.x - vLocal.x;
        deltaPositions[i3 + 1] = vTargetLocal.y - vLocal.y;
        deltaPositions[i3 + 2] = vTargetLocal.z - vLocal.z;
      }

      const tmpGeom = new BufferGeometry();
      tmpGeom.setAttribute('position', new Float32BufferAttribute(targetPositions, 3));
      if (indexAttr) {
        tmpGeom.setIndex(indexAttr);
      }
      tmpGeom.computeVertexNormals();
      const targetNormAttr = tmpGeom.getAttribute('normal');
      const deltaNormals = new Float32Array(vertexCount * 3);

      for (let i = 0; i < vertexCount; i++) {
        const i3 = i * 3;
        deltaNormals[i3] = targetNormAttr.getX(i) - baseNormAttr.getX(i);
        deltaNormals[i3 + 1] = targetNormAttr.getY(i) - baseNormAttr.getY(i);
        deltaNormals[i3 + 2] = targetNormAttr.getZ(i) - baseNormAttr.getZ(i);
      }
      tmpGeom.dispose();

      targets.push({
        id: spec.id,
        deltaPositions,
        deltaNormals,
      });
    }

    const cpuData: CpuMorphData = {
      basePositions,
      baseNormals,
      targets,
      lastApplied: null,
    };
    geom.userData.cpuMorphData = cpuData;
  });

  meta.baked = true;
}

function morphMapsEqual(a: Record<string, number> | null, b: Record<string, number>): boolean {
  if (!a) return false;
  const keys = Object.keys(b);
  if (Object.keys(a).length !== keys.length) return false;
  for (const k of keys) {
    if (Math.abs((a[k] ?? 0) - (b[k] ?? 0)) > 1e-6) return false;
  }
  return true;
}

/**
 * Applies morph slider values to animated child transforms and lazily-baked CPU vertex buffers.
 */
export function applyPartMorphs(
  partGroup: Group,
  category: PartCategory,
  morphs: Record<string, number>,
  tipCurveVal: number,
  baseLengths: Record<PartCategory, number>,
): void {
  const meta = partGroup.userData.morphMeta as PartMorphMeta | undefined;
  const lenAmp = PART_LENGTH_MORPH_AMP[category];
  const lenVal = morphs.length ?? 0;
  const baseLen = Math.max(0.001, baseLengths[category]);

  const effectiveMorphs: Record<string, number> = { ...morphs };
  if (category === 'core') {
    effectiveMorphs.curve = tipCurveVal;
  }

  let hasActiveMorph = false;
  for (const val of Object.values(effectiveMorphs)) {
    if (Math.abs(val) > 1e-5) {
      hasActiveMorph = true;
      break;
    }
  }

  // Always update rigid positions & radial scales for animated sub-meshes and gear hubs
  partGroup.traverse((obj) => {
    const baseLocalPos = obj.userData.baseLocalPos as Vector3 | undefined;
    if (baseLocalPos) {
      obj.position.copy(baseLocalPos);
      obj.position.y = baseLocalPos.y * (1 + lenAmp * lenVal);
      if (category === 'tip') {
        const t = Math.max(0, Math.min(1, baseLocalPos.y / baseLen));
        const curveOff = computeTipCurveOffset(t);
        const curveVal = morphs.curve ?? 0;
        obj.position.x += curveOff.x * curveVal;
        obj.position.z += curveOff.z * curveVal;
      } else if (category === 'core') {
        const spreadVal = morphs.spread ?? 0;
        obj.position.x = baseLocalPos.x * (1 + spreadVal * 0.36);
        obj.position.z = baseLocalPos.z * (1 + spreadVal * 0.36);
        const coreStartBase = baseLengths.pommel * 0.65;
        const tipStartBase = baseLengths.pommel + baseLengths.handle + baseLengths.joint;
        const tTip = Math.max(
          0,
          Math.min(
            1,
            (coreStartBase + baseLocalPos.y - tipStartBase) / Math.max(0.001, baseLengths.tip),
          ),
        );
        const curveOff = computeTipCurveOffset(tTip);
        obj.position.x += curveOff.x * tipCurveVal;
        obj.position.z += curveOff.z * tipCurveVal;
      } else if ((category === 'joint' || category === 'handle') && (obj.userData.animate === 'gear' || obj.userData.animate === 'astrolabe')) {
        let radialSum = 0;
        for (const [morphId, val] of Object.entries(effectiveMorphs)) {
          radialSum += val * getSelfAnimatedRadialScale(morphId);
        }
        const offsetScale = Math.max(0.55, 1 + radialSum * 0.72);
        obj.position.x = baseLocalPos.x * offsetScale;
        obj.position.z = baseLocalPos.z * offsetScale;
      }
    }

    if ((obj as Mesh).isMesh) {
      const mesh = obj as Mesh;
      const isSelfAnimated = Boolean(mesh.userData.animate || mesh.userData.coreAnim);
      const baseScale = mesh.userData.baseLocalScale as Vector3 | undefined;
      if (isSelfAnimated && baseScale) {
        let radialSum = 0;
        for (const [morphId, val] of Object.entries(effectiveMorphs)) {
          radialSum += val * getSelfAnimatedRadialScale(morphId);
        }
        const sx = Math.max(0.25, 1 + radialSum);
        const sy = Math.max(0.25, 1 + radialSum * 0.5);
        const sz = Math.max(0.25, 1 + radialSum);
        mesh.scale.set(baseScale.x * sx, baseScale.y * sy, baseScale.z * sz);
        (mesh.userData.morphScale as Vector3).copy(mesh.scale);
      }
    } else if (obj.userData.animate === 'gear' || obj.userData.animate === 'astrolabe') {
      const baseScale = obj.userData.baseLocalScale as Vector3 | undefined;
      if (baseScale) {
        let radialSum = 0;
        for (const [morphId, val] of Object.entries(effectiveMorphs)) {
          radialSum += val * getSelfAnimatedRadialScale(morphId);
        }
        const isOffset = Math.hypot(obj.position.x, obj.position.z) > 0.05;
        const s = Math.max(0.45, 1 + radialSum * (isOffset ? 0.65 : 0.95));
        obj.scale.set(baseScale.x * s, baseScale.y * s, baseScale.z * s);
      }
    }
  });

  if (meta && !meta.baked) {
    if (!hasActiveMorph) {
      return;
    }
    bakePartCpuMorphs(partGroup);
  }

  partGroup.traverse((obj) => {
    if (!(obj as Mesh).isMesh) return;
    const mesh = obj as Mesh;
    const cpuData = mesh.geometry.userData.cpuMorphData as CpuMorphData | undefined;
    if (!cpuData) return;
    if (morphMapsEqual(cpuData.lastApplied, effectiveMorphs)) return;

    const posAttr = mesh.geometry.getAttribute('position') as Float32BufferAttribute;
    const normAttr = mesh.geometry.getAttribute('normal') as Float32BufferAttribute;
    const posArr = posAttr.array as Float32Array;
    const normArr = normAttr.array as Float32Array;

    posArr.set(cpuData.basePositions);
    normArr.set(cpuData.baseNormals);

    for (const target of cpuData.targets) {
      const w = effectiveMorphs[target.id] ?? 0;
      if (Math.abs(w) <= 1e-6) continue;
      const dp = target.deltaPositions;
      const dn = target.deltaNormals;
      for (let i = 0; i < posArr.length; i++) {
        posArr[i] += dp[i] * w;
        normArr[i] += dn[i] * w;
      }
    }

    for (let i = 0; i < normArr.length; i += 3) {
      const nx = normArr[i];
      const ny = normArr[i + 1];
      const nz = normArr[i + 2];
      const len = Math.hypot(nx, ny, nz);
      if (len > 1e-6) {
        const inv = 1 / len;
        normArr[i] = nx * inv;
        normArr[i + 1] = ny * inv;
        normArr[i + 2] = nz * inv;
      }
    }

    posAttr.needsUpdate = true;
    normAttr.needsUpdate = true;
    cpuData.lastApplied = { ...effectiveMorphs };
  });
}
