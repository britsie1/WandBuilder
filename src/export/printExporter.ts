import { strToU8, zipSync } from 'three/addons/libs/fflate.module.js';
import { BufferGeometry, Color, Matrix4, Mesh, Vector3 } from 'three/webgpu';
import { MATERIAL_BY_ID } from '../data/materialsCatalog';
import { getCoreVariant } from '../data/partsCatalog';
import type { MaterialRole } from '../geometry/geometryUtils';
import type { WandAssembler } from '../geometry/WandAssembler';
import { normalizeMaterialBrightness, resolveCoreColors } from '../materials/materialFactory';
import type { MaterialDef, OuterPartCategory, WandConfig } from '../types/wand';

export type PrintScalePreset = 'full' | 'bed-220' | 'mini';

export type PrintSectionId = 'pommel' | 'handle' | 'joint' | 'tip' | 'accents' | 'core';

export interface PrintExportOptions {
  scalePreset: PrintScalePreset;
  separateAccents: boolean;
  includeCore: boolean;
}

export const DEFAULT_PRINT_OPTIONS: PrintExportOptions = {
  scalePreset: 'full',
  separateAccents: true,
  includeCore: false,
};

export interface PrintDimensionsMm {
  x: number;
  y: number;
  z: number;
}

export interface PrintMeshData {
  positions: Float32Array;
  indices: Uint32Array;
  vertexCount: number;
  triangleCount: number;
  openEdges: number;
  nonManifoldEdges: number;
}

export interface PrintSection {
  id: PrintSectionId;
  order: number;
  slug: string;
  name: string;
  materialName: string;
  colorHex: string;
  mesh: PrintMeshData;
}

export interface PrintAssembly {
  sections: PrintSection[];
  dimensionsMm: PrintDimensionsMm;
  scaleFactorMmPerUnit: number;
  totalTriangles: number;
  totalVertices: number;
  openEdges: number;
  nonManifoldEdges: number;
}

export interface PrintPreviewSummary {
  dimensionsMm: PrintDimensionsMm;
  sectionLabels: string[];
}

const MM_PER_INCH = 25.4;
const TARGET_BED_MM = 220;
const WELD_QUANTIZE_PER_MM = 1000; // 1 micron quantization
const OUTER_PARTS: OuterPartCategory[] = ['pommel', 'handle', 'joint', 'tip'];

// Pure right-handed rotation (+1 det): maps wand +Y -> bed +X, curve +X -> -Y, +Z -> +Z
const R_PRINT = new Matrix4().makeRotationZ(-Math.PI / 2);

const SECTION_META: Record<PrintSectionId, { order: number; slug: string; name: string }> = {
  pommel: { order: 1, slug: '01-pommel', name: 'Pommel' },
  handle: { order: 2, slug: '02-handle', name: 'Handle' },
  joint: { order: 3, slug: '03-joint', name: 'Joint' },
  tip: { order: 4, slug: '04-tip', name: 'Tip' },
  accents: { order: 5, slug: '05-glow-accents', name: 'Glow Accents' },
  core: { order: 6, slug: '06-internal-core', name: 'Internal Core' },
};

function readMeshVertex(mesh: Mesh, geom: BufferGeometry, vertexIndex: number, out: Vector3): void {
  const posAttr = geom.getAttribute('position');
  let x = posAttr.getX(vertexIndex);
  let y = posAttr.getY(vertexIndex);
  let z = posAttr.getZ(vertexIndex);

  const influences = mesh.morphTargetInfluences;
  const posTargets = geom.morphAttributes?.position;
  if (influences && posTargets && posTargets.length > 0) {
    if (!geom.morphTargetsRelative) {
      let sumW = 0;
      for (let k = 0; k < posTargets.length; k++) {
        sumW += influences[k] ?? 0;
      }
      const baseW = 1 - sumW;
      x *= baseW;
      y *= baseW;
      z *= baseW;
    }
    for (let k = 0; k < posTargets.length; k++) {
      const w = influences[k] ?? 0;
      if (w === 0) continue;
      const targetAttr = posTargets[k];
      x += targetAttr.getX(vertexIndex) * w;
      y += targetAttr.getY(vertexIndex) * w;
      z += targetAttr.getZ(vertexIndex) * w;
    }
  }

  out.set(x, y, z);
}

function collectSectionBuckets(
  assembler: WandAssembler,
  config: WandConfig,
  options: PrintExportOptions,
): Map<PrintSectionId, Mesh[]> {
  const buckets = new Map<PrintSectionId, Mesh[]>();
  const pushMesh = (id: PrintSectionId, mesh: Mesh) => {
    let list = buckets.get(id);
    if (!list) {
      list = [];
      buckets.set(id, list);
    }
    list.push(mesh);
  };

  for (const cat of OUTER_PARTS) {
    const partGroup = assembler.getPartGroup(cat);
    if (!partGroup) continue;
    const glowEnabled = config[cat].glowEnabled !== false;

    partGroup.traverse((node) => {
      const mesh = node as Mesh;
      if (!mesh.isMesh || !mesh.geometry) return;
      const posAttr = mesh.geometry.getAttribute('position');
      if (!posAttr || posAttr.count === 0) return;

      const role = (mesh.userData.materialRole as MaterialRole | undefined) ?? 'shell';
      if (options.separateAccents && glowEnabled && (role === 'accent' || role === 'core')) {
        pushMesh('accents', mesh);
      } else {
        pushMesh(cat, mesh);
      }
    });
  }

  if (options.includeCore) {
    const coreGroup = assembler.getPartGroup('core');
    if (coreGroup) {
      coreGroup.traverse((node) => {
        const mesh = node as Mesh;
        if (!mesh.isMesh || !mesh.geometry) return;
        const posAttr = mesh.geometry.getAttribute('position');
        if (!posAttr || posAttr.count === 0) return;
        pushMesh('core', mesh);
      });
    }
  }

  return buckets;
}

function computeRawBounds(
  buckets: Map<PrintSectionId, Mesh[]>,
  invCenterWorld: Matrix4,
): { minX: number; minY: number; minZ: number; maxX: number; maxY: number; maxZ: number } {
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  const mat = new Matrix4();
  const v = new Vector3();

  for (const meshes of buckets.values()) {
    for (const mesh of meshes) {
      const geom = mesh.geometry;
      const posAttr = geom.getAttribute('position');
      if (!posAttr) continue;

      mat.copy(R_PRINT).multiply(invCenterWorld).multiply(mesh.matrixWorld);
      const indexAttr = geom.getIndex();

      if (indexAttr) {
        for (let i = 0; i < indexAttr.count; i++) {
          readMeshVertex(mesh, geom, indexAttr.getX(i), v);
          v.applyMatrix4(mat);
          if (!Number.isFinite(v.x) || !Number.isFinite(v.y) || !Number.isFinite(v.z)) continue;
          if (v.x < minX) minX = v.x;
          if (v.y < minY) minY = v.y;
          if (v.z < minZ) minZ = v.z;
          if (v.x > maxX) maxX = v.x;
          if (v.y > maxY) maxY = v.y;
          if (v.z > maxZ) maxZ = v.z;
        }
      } else {
        for (let i = 0; i < posAttr.count; i++) {
          readMeshVertex(mesh, geom, i, v);
          v.applyMatrix4(mat);
          if (!Number.isFinite(v.x) || !Number.isFinite(v.y) || !Number.isFinite(v.z)) continue;
          if (v.x < minX) minX = v.x;
          if (v.y < minY) minY = v.y;
          if (v.z < minZ) minZ = v.z;
          if (v.x > maxX) maxX = v.x;
          if (v.y > maxY) maxY = v.y;
          if (v.z > maxZ) maxZ = v.z;
        }
      }
    }
  }

  if (!Number.isFinite(minX)) {
    return { minX: 0, minY: 0, minZ: 0, maxX: 0, maxY: 0, maxZ: 0 };
  }
  return { minX, minY, minZ, maxX, maxY, maxZ };
}

function resolveScaleFactor(
  preset: PrintScalePreset,
  bounds: { minX: number; minY: number; minZ: number; maxX: number; maxY: number; maxZ: number },
): number {
  if (preset === 'mini') return MM_PER_INCH * 0.5;
  if (preset === 'bed-220') {
    const spanX = bounds.maxX - bounds.minX;
    const spanY = bounds.maxY - bounds.minY;
    const spanZ = bounds.maxZ - bounds.minZ;
    const maxSpan = Math.max(1e-4, spanX, spanY, spanZ);
    return TARGET_BED_MM / maxSpan;
  }
  return MM_PER_INCH;
}

function makeEdgeKey(u: number, v: number, stride: number): number {
  const a = u < v ? u : v;
  const b = u < v ? v : u;
  return a * stride + b;
}

function analyzeAndRepairMesh(positions: Float32Array, indices: Uint32Array): {
  openEdges: number;
  nonManifoldEdges: number;
} {
  const vertexCount = positions.length / 3;
  const triCount = indices.length / 3;
  if (triCount === 0 || vertexCount === 0) {
    return { openEdges: 0, nonManifoldEdges: 0 };
  }

  const stride = vertexCount + 1;
  const edgeTris = new Map<number, number[]>();

  for (let t = 0; t < triCount; t++) {
    const i0 = indices[t * 3];
    const i1 = indices[t * 3 + 1];
    const i2 = indices[t * 3 + 2];
    const edges = [
      makeEdgeKey(i0, i1, stride),
      makeEdgeKey(i1, i2, stride),
      makeEdgeKey(i2, i0, stride),
    ];
    for (const ek of edges) {
      let list = edgeTris.get(ek);
      if (!list) {
        list = [];
        edgeTris.set(ek, list);
      }
      list.push(t);
    }
  }

  let openEdges = 0;
  let nonManifoldEdges = 0;
  for (const list of edgeTris.values()) {
    if (list.length === 1) openEdges++;
    else if (list.length > 2) nonManifoldEdges++;
  }

  const visited = new Uint8Array(triCount);
  const queue: number[] = [];

  for (let start = 0; start < triCount; start++) {
    if (visited[start]) continue;
    visited[start] = 1;
    queue.length = 0;
    queue.push(start);

    const component: number[] = [];
    let isClosed = true;

    for (let head = 0; head < queue.length; head++) {
      const t = queue[head];
      component.push(t);

      const i0 = indices[t * 3];
      const i1 = indices[t * 3 + 1];
      const i2 = indices[t * 3 + 2];
      const edges = [
        makeEdgeKey(i0, i1, stride),
        makeEdgeKey(i1, i2, stride),
        makeEdgeKey(i2, i0, stride),
      ];

      for (const ek of edges) {
        const adj = edgeTris.get(ek);
        if (!adj || adj.length !== 2) {
          isClosed = false;
        }
        if (!adj) continue;
        for (const nt of adj) {
          if (!visited[nt]) {
            visited[nt] = 1;
            queue.push(nt);
          }
        }
      }
    }

    if (!isClosed) continue;

    // Signed volume relative to first vertex of component
    const originIdx = indices[component[0] * 3] * 3;
    const ox = positions[originIdx];
    const oy = positions[originIdx + 1];
    const oz = positions[originIdx + 2];

    let volume6 = 0;
    for (const t of component) {
      const a = indices[t * 3] * 3;
      const b = indices[t * 3 + 1] * 3;
      const c = indices[t * 3 + 2] * 3;

      const ax = positions[a] - ox;
      const ay = positions[a + 1] - oy;
      const az = positions[a + 2] - oz;
      const bx = positions[b] - ox;
      const by = positions[b + 1] - oy;
      const bz = positions[b + 2] - oz;
      const cx = positions[c] - ox;
      const cy = positions[c + 1] - oy;
      const cz = positions[c + 2] - oz;

      const crossX = by * cz - bz * cy;
      const crossY = bz * cx - bx * cz;
      const crossZ = bx * cy - by * cx;
      volume6 += ax * crossX + ay * crossY + az * crossZ;
    }

    if (volume6 < -1e-4) {
      for (const t of component) {
        const tmp = indices[t * 3 + 1];
        indices[t * 3 + 1] = indices[t * 3 + 2];
        indices[t * 3 + 2] = tmp;
      }
    }
  }

  return { openEdges, nonManifoldEdges };
}

function buildWeldedSectionMesh(
  meshes: Mesh[],
  invCenterWorld: Matrix4,
  scaleFactor: number,
  offsetX: number,
  offsetY: number,
  offsetZ: number,
): PrintMeshData | null {
  const vertexMap = new Map<string, number>();
  const positions: number[] = [];
  const indices: number[] = [];

  const mat = new Matrix4();
  const vA = new Vector3();
  const vB = new Vector3();
  const vC = new Vector3();

  const internVertex = (v: Vector3): number => {
    const qx = Math.round(v.x * WELD_QUANTIZE_PER_MM);
    const qy = Math.round(v.y * WELD_QUANTIZE_PER_MM);
    const qz = Math.round(v.z * WELD_QUANTIZE_PER_MM);
    const key = `${qx},${qy},${qz}`;
    const existing = vertexMap.get(key);
    if (existing !== undefined) return existing;
    const idx = positions.length / 3;
    vertexMap.set(key, idx);
    positions.push(v.x, v.y, v.z);
    return idx;
  };

  const toPrintMm = (v: Vector3): void => {
    v.x = v.x * scaleFactor + offsetX;
    v.y = v.y * scaleFactor + offsetY;
    v.z = v.z * scaleFactor + offsetZ;
  };

  for (const mesh of meshes) {
    const geom = mesh.geometry;
    const posAttr = geom.getAttribute('position');
    if (!posAttr) continue;

    mat.copy(R_PRINT).multiply(invCenterWorld).multiply(mesh.matrixWorld);
    const flipWinding = mat.determinant() < 0;
    const indexAttr = geom.getIndex();
    const triCount = indexAttr ? Math.floor(indexAttr.count / 3) : Math.floor(posAttr.count / 3);

    for (let t = 0; t < triCount; t++) {
      const aSrc = indexAttr ? indexAttr.getX(t * 3) : t * 3;
      const bSrc = indexAttr ? indexAttr.getX(t * 3 + 1) : t * 3 + 1;
      const cSrc = indexAttr ? indexAttr.getX(t * 3 + 2) : t * 3 + 2;

      readMeshVertex(mesh, geom, aSrc, vA);
      readMeshVertex(mesh, geom, bSrc, vB);
      readMeshVertex(mesh, geom, cSrc, vC);

      vA.applyMatrix4(mat);
      vB.applyMatrix4(mat);
      vC.applyMatrix4(mat);

      if (
        !Number.isFinite(vA.x) ||
        !Number.isFinite(vA.y) ||
        !Number.isFinite(vA.z) ||
        !Number.isFinite(vB.x) ||
        !Number.isFinite(vB.y) ||
        !Number.isFinite(vB.z) ||
        !Number.isFinite(vC.x) ||
        !Number.isFinite(vC.y) ||
        !Number.isFinite(vC.z)
      ) {
        continue;
      }

      toPrintMm(vA);
      toPrintMm(vB);
      toPrintMm(vC);

      if (flipWinding) {
        const tmpX = vB.x;
        const tmpY = vB.y;
        const tmpZ = vB.z;
        vB.copy(vC);
        vC.set(tmpX, tmpY, tmpZ);
      }

      const iA = internVertex(vA);
      const iB = internVertex(vB);
      const iC = internVertex(vC);
      if (iA === iB || iB === iC || iC === iA) {
        continue;
      }

      indices.push(iA, iB, iC);
    }
  }

  if (indices.length === 0) return null;

  const posArray = new Float32Array(positions);
  const idxArray = new Uint32Array(indices);
  const { openEdges, nonManifoldEdges } = analyzeAndRepairMesh(posArray, idxArray);

  return {
    positions: posArray,
    indices: idxArray,
    vertexCount: posArray.length / 3,
    triangleCount: idxArray.length / 3,
    openEdges,
    nonManifoldEdges,
  };
}

function resolveShellColorHex(matDef: MaterialDef, brightness = 0): string {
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

  const r = Math.max(0, Math.min(1, cBase.r * colorScale));
  const g = Math.max(0, Math.min(1, cBase.g * colorScale));
  const bl = Math.max(0, Math.min(1, cBase.b * colorScale));
  const out = new Color().setRGB(r, g, bl);
  return `#${out.getHexString().toUpperCase()}FF`;
}

function resolveSectionMaterial(
  id: PrintSectionId,
  config: WandConfig,
): { materialName: string; colorHex: string } {
  if (id === 'accents' || id === 'core') {
    const coreVariant = getCoreVariant(config.core.variantId);
    const resolved = resolveCoreColors(coreVariant, config.core.glowColor);
    const hex = resolved.primaryHex.replace(/^#/, '').toUpperCase().slice(0, 6);
    const materialName = id === 'accents' ? `${coreVariant.name} Glow` : coreVariant.name;
    return {
      materialName,
      colorHex: `#${hex.padEnd(6, 'F')}FF`,
    };
  }

  const sel = config[id];
  const matDef = MATERIAL_BY_ID[sel.materialId];
  return {
    materialName: matDef.name,
    colorHex: resolveShellColorHex(matDef, sel.materialBrightness ?? 0),
  };
}

export function computePrintPreview(
  assembler: WandAssembler,
  config: WandConfig,
  options: PrintExportOptions = DEFAULT_PRINT_OPTIONS,
): PrintPreviewSummary {
  const centerGroup = assembler.getCenterGroup();
  centerGroup.updateMatrixWorld(true);
  const invCenterWorld = centerGroup.matrixWorld.clone().invert();
  const buckets = collectSectionBuckets(assembler, config, options);
  const bounds = computeRawBounds(buckets, invCenterWorld);
  const scaleFactor = resolveScaleFactor(options.scalePreset, bounds);

  const dimensionsMm: PrintDimensionsMm = {
    x: Number(((bounds.maxX - bounds.minX) * scaleFactor).toFixed(1)),
    y: Number(((bounds.maxY - bounds.minY) * scaleFactor).toFixed(1)),
    z: Number(((bounds.maxZ - bounds.minZ) * scaleFactor).toFixed(1)),
  };

  const orderedIds: PrintSectionId[] = ['pommel', 'handle', 'joint', 'tip', 'accents', 'core'];
  const sectionLabels = orderedIds
    .filter((id) => (buckets.get(id)?.length ?? 0) > 0)
    .map((id) => SECTION_META[id].name);

  return { dimensionsMm, sectionLabels };
}

export function buildPrintAssembly(
  assembler: WandAssembler,
  config: WandConfig,
  options: PrintExportOptions = DEFAULT_PRINT_OPTIONS,
): PrintAssembly {
  const centerGroup = assembler.getCenterGroup();
  centerGroup.updateMatrixWorld(true);
  const invCenterWorld = centerGroup.matrixWorld.clone().invert();
  const buckets = collectSectionBuckets(assembler, config, options);
  const bounds = computeRawBounds(buckets, invCenterWorld);
  const scaleFactor = resolveScaleFactor(options.scalePreset, bounds);

  const offsetX = -((bounds.minX + bounds.maxX) * 0.5) * scaleFactor;
  const offsetY = -((bounds.minY + bounds.maxY) * 0.5) * scaleFactor;
  const offsetZ = -bounds.minZ * scaleFactor;

  const orderedIds: PrintSectionId[] = ['pommel', 'handle', 'joint', 'tip', 'accents', 'core'];
  const sections: PrintSection[] = [];
  let totalTriangles = 0;
  let totalVertices = 0;
  let openEdges = 0;
  let nonManifoldEdges = 0;

  for (const id of orderedIds) {
    const meshes = buckets.get(id);
    if (!meshes || meshes.length === 0) continue;

    const meshData = buildWeldedSectionMesh(
      meshes,
      invCenterWorld,
      scaleFactor,
      offsetX,
      offsetY,
      offsetZ,
    );
    if (!meshData) continue;

    const meta = SECTION_META[id];
    const { materialName, colorHex } = resolveSectionMaterial(id, config);

    sections.push({
      id,
      order: meta.order,
      slug: meta.slug,
      name: meta.name,
      materialName,
      colorHex,
      mesh: meshData,
    });

    totalTriangles += meshData.triangleCount;
    totalVertices += meshData.vertexCount;
    openEdges += meshData.openEdges;
    nonManifoldEdges += meshData.nonManifoldEdges;
  }

  return {
    sections,
    dimensionsMm: {
      x: Number(((bounds.maxX - bounds.minX) * scaleFactor).toFixed(1)),
      y: Number(((bounds.maxY - bounds.minY) * scaleFactor).toFixed(1)),
      z: Number(((bounds.maxZ - bounds.minZ) * scaleFactor).toFixed(1)),
    },
    scaleFactorMmPerUnit: scaleFactor,
    totalTriangles,
    totalVertices,
    openEdges,
    nonManifoldEdges,
  };
}

export function encodeBinaryStl(meshes: PrintMeshData[], headerText: string): Uint8Array {
  let totalTriangles = 0;
  for (const m of meshes) {
    totalTriangles += m.triangleCount;
  }

  const bufferLength = 84 + totalTriangles * 50;
  const bytes = new Uint8Array(bufferLength);
  const view = new DataView(bytes.buffer);

  // Prefix guarantees header never starts with "solid " (which confuses some ASCII STL sniffers)
  const sanitized = headerText.replace(/[^\x20-\x7E]/g, ' ').trim();
  const headerStr = `Arcane Wandwright | ${sanitized}`.slice(0, 80);
  bytes.fill(0x20, 0, 80);
  for (let i = 0; i < headerStr.length; i++) {
    bytes[i] = headerStr.charCodeAt(i);
  }

  let offset = 80;
  view.setUint32(offset, totalTriangles, true);
  offset += 4;

  for (const mesh of meshes) {
    const { positions, indices, triangleCount } = mesh;
    for (let t = 0; t < triangleCount; t++) {
      const i0 = indices[t * 3] * 3;
      const i1 = indices[t * 3 + 1] * 3;
      const i2 = indices[t * 3 + 2] * 3;

      const ax = positions[i0];
      const ay = positions[i0 + 1];
      const az = positions[i0 + 2];
      const bx = positions[i1];
      const by = positions[i1 + 1];
      const bz = positions[i1 + 2];
      const cx = positions[i2];
      const cy = positions[i2 + 1];
      const cz = positions[i2 + 2];

      const abx = bx - ax;
      const aby = by - ay;
      const abz = bz - az;
      const acx = cx - ax;
      const acy = cy - ay;
      const acz = cz - az;

      let nx = aby * acz - abz * acy;
      let ny = abz * acx - abx * acz;
      let nz = abx * acy - aby * acx;
      const len = Math.hypot(nx, ny, nz);
      if (len > 1e-12) {
        nx /= len;
        ny /= len;
        nz /= len;
      } else {
        nx = 0;
        ny = 0;
        nz = 1;
      }

      view.setFloat32(offset, nx, true);
      view.setFloat32(offset + 4, ny, true);
      view.setFloat32(offset + 8, nz, true);
      view.setFloat32(offset + 12, ax, true);
      view.setFloat32(offset + 16, ay, true);
      view.setFloat32(offset + 20, az, true);
      view.setFloat32(offset + 24, bx, true);
      view.setFloat32(offset + 28, by, true);
      view.setFloat32(offset + 32, bz, true);
      view.setFloat32(offset + 36, cx, true);
      view.setFloat32(offset + 40, cy, true);
      view.setFloat32(offset + 44, cz, true);
      view.setUint16(offset + 48, 0, true);
      offset += 50;
    }
  }

  return bytes;
}

export function buildFullWandStlBytes(assembly: PrintAssembly, title: string): Uint8Array {
  return encodeBinaryStl(
    assembly.sections.map((s) => s.mesh),
    `${title} (Full Wand mm)`,
  );
}

function buildSectionReadmeText(assembly: PrintAssembly, title: string, slug: string): string {
  const { dimensionsMm, totalTriangles, sections } = assembly;
  const lines: string[] = [
    `ARCANE WANDWRIGHT — 3D PRINT SECTION BREAKDOWN`,
    `================================================`,
    `Wand: ${title}`,
    `Dimensions: ${dimensionsMm.x} x ${dimensionsMm.y} x ${dimensionsMm.z} mm (Z-up, resting on Z=0)`,
    `Total Triangles: ${totalTriangles.toLocaleString('en-US')}`,
    ``,
    `INCLUDED STL FILES (aligned to a shared origin)`,
    `------------------------------------------------`,
  ];

  for (const s of sections) {
    const filename = `${slug}-${s.slug}.stl`;
    lines.push(
      `- ${filename}  |  ${s.name}  |  Suggested color: ${s.materialName} (${s.colorHex.slice(0, 7)})  |  ${s.mesh.triangleCount.toLocaleString('en-US')} tris`,
    );
  }

  lines.push(
    ``,
    `HOW TO PRINT IN MULTI-COLOR (AMS / MMU / MULTI-EXTRUDER)`,
    `----------------------------------------------------------`,
    `1. Bambu Studio / OrcaSlicer:`,
    `   Drag all .stl files into the build plate at once and choose`,
    `   "Yes" when asked to load them as a single object with multiple parts.`,
    `   Then assign a filament color to each part in the Objects list.`,
    ``,
    `2. PrusaSlicer:`,
    `   Drag all .stl files onto the platter together and confirm loading`,
    `   as a multi-part object, then assign an extruder per part.`,
    ``,
    `3. Single-Color / Split Printing (Cura or individual parts):`,
    `   Import any individual section .stl on its own, or use the .3mf`,
    `   export from Arcane Wandwright to load parts and colors automatically.`,
    ``,
  );

  return lines.join('\r\n');
}

export function buildSectionStlZipBytes(
  assembly: PrintAssembly,
  title: string,
  slug: string,
): Uint8Array {
  const files: Record<string, Uint8Array> = {};
  for (const section of assembly.sections) {
    const filename = `${slug}-${section.slug}.stl`;
    files[filename] = encodeBinaryStl([section.mesh], `${title} - ${section.name}`);
  }
  files['README-3D-PRINTING.txt'] = strToU8(buildSectionReadmeText(assembly, title, slug));
  return zipSync(files, { level: 6 });
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function fmtCoord(v: number): string {
  const rounded = Number(v.toFixed(4));
  return Object.is(rounded, -0) ? '0' : String(rounded);
}

const CONTENT_TYPES_XML = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">',
  '  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
  '  <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>',
  '</Types>',
].join('\n');

const RELS_XML = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
  '  <Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>',
  '</Relationships>',
].join('\n');

export function buildWand3mfBytes(assembly: PrintAssembly, title: string): Uint8Array {
  const materialSlots: Array<{ name: string; colorHex: string }> = [];
  const materialIndexByKey = new Map<string, number>();

  for (const section of assembly.sections) {
    const key = `${section.materialName}|${section.colorHex}`;
    if (!materialIndexByKey.has(key)) {
      materialIndexByKey.set(key, materialSlots.length);
      materialSlots.push({ name: section.materialName, colorHex: section.colorHex });
    }
  }

  const parts: string[] = [];
  const today = new Date().toISOString().slice(0, 10);

  parts.push(
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">',
    `  <metadata name="Title">${escapeXml(title)}</metadata>`,
    '  <metadata name="Application">Arcane Wandwright</metadata>',
    `  <metadata name="CreationDate">${today}</metadata>`,
    '  <resources>',
    '    <basematerials id="1">',
  );

  for (const slot of materialSlots) {
    parts.push(
      `      <base name="${escapeXml(slot.name)}" displaycolor="${slot.colorHex}"/>`,
    );
  }
  parts.push('    </basematerials>');

  const componentIds: number[] = [];
  let nextId = 2;

  for (const section of assembly.sections) {
    const objId = nextId++;
    componentIds.push(objId);
    const key = `${section.materialName}|${section.colorHex}`;
    const pindex = materialIndexByKey.get(key) ?? 0;

    parts.push(
      `    <object id="${objId}" name="${escapeXml(section.name)}" type="model" pid="1" pindex="${pindex}">`,
      '      <mesh>',
      '        <vertices>',
    );

    const { positions, indices, vertexCount, triangleCount } = section.mesh;
    const vLines = new Array<string>(vertexCount);
    for (let i = 0; i < vertexCount; i++) {
      const o = i * 3;
      vLines[i] = `          <vertex x="${fmtCoord(positions[o])}" y="${fmtCoord(positions[o + 1])}" z="${fmtCoord(positions[o + 2])}"/>`;
    }
    parts.push(vLines.join('\n'), '        </vertices>', '        <triangles>');

    const tLines = new Array<string>(triangleCount);
    for (let t = 0; t < triangleCount; t++) {
      const o = t * 3;
      tLines[t] = `          <triangle v1="${indices[o]}" v2="${indices[o + 1]}" v3="${indices[o + 2]}"/>`;
    }
    parts.push(tLines.join('\n'), '        </triangles>', '      </mesh>', '    </object>');
  }

  const assemblyId = nextId;
  parts.push(
    `    <object id="${assemblyId}" name="${escapeXml(title)}" type="model">`,
    '      <components>',
  );
  for (const cid of componentIds) {
    parts.push(`        <component objectid="${cid}"/>`);
  }
  parts.push(
    '      </components>',
    '    </object>',
    '  </resources>',
    '  <build>',
    `    <item objectid="${assemblyId}"/>`,
    '  </build>',
    '</model>',
  );

  const modelXml = parts.join('\n');

  return zipSync(
    {
      '[Content_Types].xml': strToU8(CONTENT_TYPES_XML),
      '_rels/.rels': strToU8(RELS_XML),
      '3D/3dmodel.model': strToU8(modelXml),
    },
    { level: 6 },
  );
}
