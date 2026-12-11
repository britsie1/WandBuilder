import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Float32BufferAttribute,
  Group,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshPhysicalMaterial,
  Object3D,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
} from 'three/webgpu';

export type MaterialRole = 'shell' | 'accent' | 'core';

// Canonical mating radii along the +Y wand assembly axis
export const R_PH = 0.34; // Pommel top <-> Handle bottom
export const R_HJ = 0.32; // Handle top <-> Joint bottom
export const R_JT = 0.24; // Joint top <-> Tip bottom
export const CORE_MAX_R = 0.1;

export interface PartBuildContext {
  shellMaterial: MeshPhysicalMaterial;
  accentMaterial: MeshPhysicalMaterial;
  coreMaterial: MeshPhysicalMaterial;
}

export interface BuiltPart {
  group: import('three/webgpu').Group;
  length: number;
  tipLocalPos?: Vector3;
}

/**
 * Generates a closed or open parametric surface along Y in [0, length].
 * radiusFn(t, theta) returns radius at normalized height t in [0, 1] and angle theta in [0, 2PI).
 * centerOffsetFn(t) optionally shifts the centerline in (x, z) for organic bends/spirals.
 */
export function createParametricShaftGeometry(
  length: number,
  heightSegs: number,
  radialSegs: number,
  radiusFn: (t: number, theta: number) => number,
  centerOffsetFn?: (t: number) => { x: number; z: number },
  capBottom = true,
  capTop = true,
): BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const cols = radialSegs + 1;

  for (let iy = 0; iy <= heightSegs; iy++) {
    const t = iy / heightSegs;
    const y = t * length;
    const offset = centerOffsetFn ? centerOffsetFn(t) : { x: 0, z: 0 };

    for (let ix = 0; ix <= radialSegs; ix++) {
      const u = ix / radialSegs;
      const theta = u * Math.PI * 2;
      const r = Math.max(0.002, radiusFn(t, theta));
      const x = offset.x + Math.cos(theta) * r;
      const z = offset.z + Math.sin(theta) * r;

      positions.push(x, y, z);
      uvs.push(u, t * (length / 2.2));
    }
  }

  for (let iy = 0; iy < heightSegs; iy++) {
    for (let ix = 0; ix < radialSegs; ix++) {
      const a = iy * cols + ix;
      const b = a + cols;
      const c = b + 1;
      const d = a + 1;
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  if (capBottom) {
    const off0 = centerOffsetFn ? centerOffsetFn(0) : { x: 0, z: 0 };
    const centerIdx = positions.length / 3;
    positions.push(off0.x, 0, off0.z);
    uvs.push(0.5, 0);
    for (let ix = 0; ix < radialSegs; ix++) {
      indices.push(centerIdx, ix, ix + 1);
    }
  }

  if (capTop) {
    const off1 = centerOffsetFn ? centerOffsetFn(1) : { x: 0, z: 0 };
    const centerIdx = positions.length / 3;
    const topStart = heightSegs * cols;
    positions.push(off1.x, length, off1.z);
    uvs.push(0.5, 1);
    for (let ix = 0; ix < radialSegs; ix++) {
      indices.push(centerIdx, topStart + ix + 1, topStart + ix);
    }
  }

  const geom = new BufferGeometry();
  geom.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Generates a LatheGeometry from normalized [t, radius] profile pairs scaled to [0, length].
 */
export function createProfileLathe(
  length: number,
  profile: Array<[number, number]>,
  radialSegs = 32,
): LatheGeometry {
  const pts: Vector2[] = [];
  if (profile.length > 0) {
    const [t0, r0] = profile[0];
    const hasStartCap =
      profile.length >= 2 && r0 <= 0.005 && Math.abs(profile[1][0] - t0) < 1e-6;
    if (!hasStartCap) {
      pts.push(new Vector2(0, t0 * length));
    }

    const lastIdx = profile.length - 1;
    const [tLast, rLast] = profile[lastIdx];
    const hasEndCap =
      profile.length >= 2 &&
      rLast <= 0.005 &&
      Math.abs(tLast - profile[lastIdx - 1][0]) < 1e-6;

    for (let i = 0; i < profile.length; i++) {
      const [t, r] = profile[i];
      const useZero = (i === 0 && hasStartCap) || (i === lastIdx && hasEndCap);
      pts.push(new Vector2(useZero ? 0 : Math.max(0.001, r), t * length));
    }

    if (!hasEndCap) {
      pts.push(new Vector2(0, tLast * length));
    }
  }
  const geom = new LatheGeometry(pts, radialSegs);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Generates a smooth variable-radius tube along a 3D CatmullRomCurve3.
 */
export function createVariableTube(
  curve: CatmullRomCurve3,
  tubularSegs: number,
  radialSegs: number,
  radiusFn: (t: number, theta: number) => number,
  capEnds = true,
): BufferGeometry {
  const frames = curve.computeFrenetFrames(tubularSegs, curve.closed);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const cols = radialSegs + 1;
  const p = new Vector3();
  const normal = new Vector3();
  const binormal = new Vector3();

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    if (curve.closed && !capEnds && i === tubularSegs) {
      for (let j = 0; j <= radialSegs; j++) {
        const u = j / radialSegs;
        positions.push(positions[j * 3], positions[j * 3 + 1], positions[j * 3 + 2]);
        uvs.push(u, t * 4);
      }
      continue;
    }

    curve.getPointAt(t, p);
    normal.copy(frames.normals[i]);
    binormal.copy(frames.binormals[i]);

    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const theta = u * Math.PI * 2;
      const r = Math.max(0.0015, radiusFn(t, theta));
      const sin = Math.sin(theta);
      const cos = Math.cos(theta);

      const vx = p.x + r * (cos * normal.x + sin * binormal.x);
      const vy = p.y + r * (cos * normal.y + sin * binormal.y);
      const vz = p.z + r * (cos * normal.z + sin * binormal.z);

      positions.push(vx, vy, vz);
      uvs.push(u, t * 4);
    }
  }

  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * cols + j;
      const b = (i + 1) * cols + j;
      const c = (i + 1) * cols + (j + 1);
      const d = i * cols + (j + 1);
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  if (capEnds) {
    const startP = curve.getPointAt(0);
    const startIdx = positions.length / 3;
    positions.push(startP.x, startP.y, startP.z);
    uvs.push(0.5, 0);
    for (let j = 0; j < radialSegs; j++) {
      indices.push(startIdx, j + 1, j);
    }

    const endP = curve.getPointAt(1);
    const endIdx = positions.length / 3;
    const topStart = tubularSegs * cols;
    positions.push(endP.x, endP.y, endP.z);
    uvs.push(0.5, 1);
    for (let j = 0; j < radialSegs; j++) {
      indices.push(endIdx, topStart + j, topStart + j + 1);
    }
  }

  const geom = new BufferGeometry();
  geom.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Generates a faceted polygonal shaft (e.g., hexagonal handle or 4-sided obelisk)
 * with flat shading per face using non-indexed triangles for crisp edges.
 */
export function createFacetedShaft(
  length: number,
  sides: number,
  heightSegs: number,
  radiusFn: (t: number) => number,
  twistRadians = 0,
): BufferGeometry {
  const indexed = createParametricShaftGeometry(
    length,
    heightSegs,
    sides,
    (t, theta) => {
      void theta;
      return radiusFn(t);
    },
  );

  // Apply twist before converting to non-indexed flat normals
  if (twistRadians !== 0) {
    const pos = indexed.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const t = y / Math.max(0.0001, length);
      const ang = t * twistRadians;
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setX(i, x * Math.cos(ang) - z * Math.sin(ang));
      pos.setZ(i, x * Math.sin(ang) + z * Math.cos(ang));
    }
  }

  const nonIndexed = indexed.toNonIndexed();
  indexed.dispose();
  nonIndexed.computeVertexNormals();
  return nonIndexed;
}

/**
 * Creates a clean beveled collar ring around Y = yCenter.
 */
export function createBevelCollar(
  yCenter: number,
  radius: number,
  tubeRadius: number,
  material: MeshPhysicalMaterial,
  radialSegs = 12,
  tubularSegs = 36,
): Mesh {
  const geom = new TorusGeometry(radius, tubeRadius, radialSegs, tubularSegs);
  geom.rotateX(Math.PI / 2);
  const mesh = new Mesh(geom, material);
  mesh.position.y = yCenter;
  return mesh;
}

/**
 * Generates a flattened, tapered botanical leaf or petal blade along a 3D curve.
 * Uses radial-outward orientation so petals stay cupped toward/away from the wand axis without Frenet flips.
 */
export function createSculptedLeafOrPetal(
  curve: CatmullRomCurve3,
  tubularSegs: number,
  widthFn: (t: number) => number,
  thicknessFn: (t: number) => number,
  radialSegs = 12,
): BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const cols = radialSegs + 1;

  const p = new Vector3();
  const tangent = new Vector3();
  const nOut = new Vector3();
  const bTan = new Vector3();

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    curve.getPointAt(t, p);
    curve.getTangentAt(t, tangent).normalize();

    nOut.set(p.x, 0, p.z);
    if (nOut.lengthSq() < 1e-6) {
      nOut.set(1, 0, 0);
    } else {
      nOut.normalize();
    }
    // Orthogonalize nOut against tangent
    nOut.addScaledVector(tangent, -nOut.dot(tangent));
    if (nOut.lengthSq() < 1e-6) {
      nOut.set(1, 0, 0).addScaledVector(tangent, -tangent.x);
    }
    nOut.normalize();
    bTan.crossVectors(tangent, nOut).normalize();

    const halfW = Math.max(0.001, widthFn(t));
    const halfTh = Math.max(0.0008, thicknessFn(t));

    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const theta = u * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      const w = cosT * halfW;
      const th = sinT * halfTh + Math.abs(cosT) * halfTh * 0.25;

      const vx = p.x + bTan.x * w + nOut.x * th;
      const vy = p.y + bTan.y * w + nOut.y * th;
      const vz = p.z + bTan.z * w + nOut.z * th;

      positions.push(vx, vy, vz);
      uvs.push(u, t * 2);
    }
  }

  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * cols + j;
      const b = (i + 1) * cols + j;
      const c = (i + 1) * cols + (j + 1);
      const d = i * cols + (j + 1);
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  const startP = curve.getPointAt(0);
  const startIdx = positions.length / 3;
  positions.push(startP.x, startP.y, startP.z);
  uvs.push(0.5, 0);
  for (let j = 0; j < radialSegs; j++) {
    indices.push(startIdx, j, j + 1);
  }

  const endP = curve.getPointAt(1);
  const endIdx = positions.length / 3;
  const topStart = tubularSegs * cols;
  positions.push(endP.x, endP.y, endP.z);
  uvs.push(0.5, 1);
  for (let j = 0; j < radialSegs; j++) {
    indices.push(endIdx, topStart + j + 1, topStart + j);
  }

  const geom = new BufferGeometry();
  geom.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Generates a 4-sided diamond/lenticular blade tube along a 3D curve for quillons, antlers, and wing frames.
 */
export function createBladeTube(
  curve: CatmullRomCurve3,
  tubularSegs: number,
  widthFn: (t: number) => number,
  depthFn: (t: number) => number,
): BufferGeometry {
  const frames = curve.computeFrenetFrames(tubularSegs, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const sides = 4;
  const cols = sides + 1;

  const p = new Vector3();
  const normal = new Vector3();
  const binormal = new Vector3();

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    curve.getPointAt(t, p);
    normal.copy(frames.normals[i]);
    binormal.copy(frames.binormals[i]);

    const w = Math.max(0.001, widthFn(t));
    const d = Math.max(0.001, depthFn(t));

    for (let j = 0; j <= sides; j++) {
      const u = j / sides;
      const theta = u * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      const vx = p.x + cosT * w * normal.x + sinT * d * binormal.x;
      const vy = p.y + cosT * w * normal.y + sinT * d * binormal.y;
      const vz = p.z + cosT * w * normal.z + sinT * d * binormal.z;
      positions.push(vx, vy, vz);
      uvs.push(u, t * 3);
    }
  }

  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < sides; j++) {
      const a = i * cols + j;
      const b = (i + 1) * cols + j;
      const c = (i + 1) * cols + (j + 1);
      const d = i * cols + (j + 1);
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  const startP = curve.getPointAt(0);
  const startIdx = positions.length / 3;
  positions.push(startP.x, startP.y, startP.z);
  uvs.push(0.5, 0);
  for (let j = 0; j < sides; j++) {
    indices.push(startIdx, j + 1, j);
  }

  const endP = curve.getPointAt(1);
  const endIdx = positions.length / 3;
  const topStart = tubularSegs * cols;
  positions.push(endP.x, endP.y, endP.z);
  uvs.push(0.5, 1);
  for (let j = 0; j < sides; j++) {
    indices.push(endIdx, topStart + j, topStart + j + 1);
  }

  const indexed = new BufferGeometry();
  indexed.setAttribute('position', new Float32BufferAttribute(positions, 3));
  indexed.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  indexed.setIndex(indices);
  const nonIndexed = indexed.toNonIndexed();
  indexed.dispose();
  nonIndexed.computeVertexNormals();
  return nonIndexed;
}

/**
 * Builds a sculpted diamond serpent head with tapered snout, brow ridge, and two symmetrical glowing eyes.
 */
export function createSerpentHead(
  tipPos: Vector3,
  tangentDir: Vector3,
  outwardDir: Vector3,
  scale: number,
  shellMaterial: MeshPhysicalMaterial,
  eyeMaterial: MeshPhysicalMaterial,
): Group {
  const headGroup = new Group();
  headGroup.position.copy(tipPos);

  const forward = tangentDir.clone().normalize();
  const up = outwardDir.clone().normalize();
  up.addScaledVector(forward, -up.dot(forward));
  if (up.lengthSq() < 1e-6) {
    up.set(1, 0, 0).addScaledVector(forward, -forward.x);
  }
  up.normalize();
  const right = new Vector3().crossVectors(forward, up).normalize();

  // Orient +Y of head geometry along forward, +Z along up, +X along right
  const basis = new Matrix4().makeBasis(right, forward, up);
  const quat = new Quaternion().setFromRotationMatrix(basis);
  headGroup.quaternion.copy(quat);

  const headLen = 0.24 * scale;
  const headGeom = createParametricShaftGeometry(
    headLen,
    12,
    16,
    (t, theta) => {
      // Wide cheek/brow around t = 0.35, tapered snout at t = 1
      const profile = t < 0.35 ? 0.58 + (t / 0.35) * 0.42 : 1 - Math.pow((t - 0.35) / 0.65, 1.15) * 0.92;
      const flat = 1 + 0.34 * Math.cos(theta * 2); // wider horizontally than vertically
      return 0.068 * scale * profile * flat;
    },
    (t) => ({
      x: 0,
      z: Math.sin(t * Math.PI) * 0.014 * scale, // subtle dorsal brow arch
    }),
  );
  const skull = new Mesh(headGeom, shellMaterial);
  skull.position.y = -headLen * 0.15;
  headGroup.add(skull);

  // Two symmetrical glowing eyes seated in brow sockets
  for (const sign of [-1, 1]) {
    const eye = new Mesh(new SphereGeometry(0.019 * scale, 10, 8), eyeMaterial);
    eye.position.set(sign * 0.056 * scale, headLen * 0.32, 0.032 * scale);
    headGroup.add(eye);
  }

  return headGroup;
}

type RuneStroke = { x: number; y: number; len: number; rotZ: number };

const RUNE_STROKES: RuneStroke[][] = [
  // Ansuz-style
  [
    { x: 0, y: 0, len: 1, rotZ: 0 },
    { x: 0.18, y: 0.24, len: 0.45, rotZ: -0.78 },
    { x: 0.18, y: -0.02, len: 0.45, rotZ: -0.78 },
  ],
  // Algiz-style
  [
    { x: 0, y: 0, len: 1, rotZ: 0 },
    { x: -0.18, y: 0.22, len: 0.46, rotZ: 0.68 },
    { x: 0.18, y: 0.22, len: 0.46, rotZ: -0.68 },
  ],
  // Othala-style
  [
    { x: -0.14, y: -0.22, len: 0.56, rotZ: -0.58 },
    { x: 0.14, y: -0.22, len: 0.56, rotZ: 0.58 },
    { x: -0.14, y: 0.2, len: 0.48, rotZ: 0.62 },
    { x: 0.14, y: 0.2, len: 0.48, rotZ: -0.62 },
  ],
  // Tiwaz-style
  [
    { x: 0, y: 0, len: 1, rotZ: 0 },
    { x: -0.16, y: 0.28, len: 0.42, rotZ: -0.65 },
    { x: 0.16, y: 0.28, len: 0.42, rotZ: 0.65 },
  ],
  // Sowilo / Dagaz hybrid
  [
    { x: -0.2, y: 0, len: 0.9, rotZ: 0 },
    { x: 0.2, y: 0, len: 0.9, rotZ: 0 },
    { x: 0, y: 0, len: 0.85, rotZ: 0.52 },
    { x: 0, y: 0, len: 0.85, rotZ: -0.52 },
  ],
];

/**
 * Builds multi-stroke Elder Futhark-inspired rune glyphs oriented tangent and flush against a surface.
 */
export function createRuneGlyphMeshes(
  glyphIdx: number,
  surfaceRadius: number,
  yCenter: number,
  angleRad: number,
  glyphHeight: number,
  slopeRad: number,
  material: MeshPhysicalMaterial,
): Mesh[] {
  const pattern = RUNE_STROKES[((glyphIdx % RUNE_STROKES.length) + RUNE_STROKES.length) % RUNE_STROKES.length];
  const meshes: Mesh[] = [];
  const strokeThickness = Math.max(0.011, glyphHeight * 0.085);
  const strokeDepth = 0.014;

  // Tangent frame around Y axis at angleRad (where +Z local points radially outward)
  const glyphPivot = new Group();
  glyphPivot.position.set(
    Math.sin(angleRad) * surfaceRadius,
    yCenter,
    Math.cos(angleRad) * surfaceRadius,
  );
  glyphPivot.rotation.y = angleRad;
  glyphPivot.rotateX(slopeRad);
  glyphPivot.updateMatrixWorld(true);

  for (const stroke of pattern) {
    const geom = new BoxGeometry(strokeThickness, stroke.len * glyphHeight, strokeDepth);
    geom.rotateZ(stroke.rotZ);
    geom.translate(stroke.x * glyphHeight, stroke.y * glyphHeight, 0.002);
    geom.applyMatrix4(glyphPivot.matrixWorld);
    geom.computeVertexNormals();
    meshes.push(new Mesh(geom, material));
  }

  return meshes;
}

function ensureGeometryAttributes(geom: BufferGeometry): void {
  const posAttr = geom.getAttribute('position');
  if (!posAttr) return;
  if (!geom.getAttribute('normal')) {
    geom.computeVertexNormals();
  }
  if (!geom.getAttribute('uv')) {
    const uvs = new Float32Array(posAttr.count * 2);
    geom.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  }
}

function mergeBucketGeometries(geoms: BufferGeometry[], indexed: boolean): BufferGeometry {
  if (geoms.length === 1) {
    return geoms[0];
  }

  let totalVerts = 0;
  let totalIndices = 0;

  for (const g of geoms) {
    const pos = g.getAttribute('position');
    if (!pos) continue;
    totalVerts += pos.count;
    if (indexed) {
      const idx = g.getIndex();
      totalIndices += idx ? idx.count : pos.count;
    }
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const indices = indexed
    ? totalVerts > 65535
      ? new Uint32Array(totalIndices)
      : new Uint16Array(totalIndices)
    : null;

  let vertOffset = 0;
  let indexOffset = 0;

  for (const g of geoms) {
    const pos = g.getAttribute('position');
    if (!pos) continue;
    const norm = g.getAttribute('normal');
    const uv = g.getAttribute('uv');
    const count = pos.count;

    for (let i = 0; i < count; i++) {
      const v3 = (vertOffset + i) * 3;
      const v2 = (vertOffset + i) * 2;
      positions[v3] = pos.getX(i);
      positions[v3 + 1] = pos.getY(i);
      positions[v3 + 2] = pos.getZ(i);
      normals[v3] = norm ? norm.getX(i) : 0;
      normals[v3 + 1] = norm ? norm.getY(i) : 1;
      normals[v3 + 2] = norm ? norm.getZ(i) : 0;
      uvs[v2] = uv ? uv.getX(i) : 0;
      uvs[v2 + 1] = uv ? uv.getY(i) : 0;
    }

    if (indices) {
      const idx = g.getIndex();
      if (idx) {
        for (let i = 0; i < idx.count; i++) {
          indices[indexOffset + i] = idx.getX(i) + vertOffset;
        }
        indexOffset += idx.count;
      } else {
        for (let i = 0; i < count; i++) {
          indices[indexOffset + i] = vertOffset + i;
        }
        indexOffset += count;
      }
    }

    vertOffset += count;
  }

  const merged = new BufferGeometry();
  merged.setAttribute('position', new Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  merged.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  if (indices) {
    merged.setIndex(new BufferAttribute(indices, 1));
  }

  for (const g of geoms) {
    g.dispose();
  }

  return merged;
}

interface MergeBucket {
  role: MaterialRole;
  material: MeshPhysicalMaterial;
  indexed: boolean;
  geoms: BufferGeometry[];
}

function optimizeGroupRecursive(
  rootGroup: Group,
  materialRoles: Map<MeshPhysicalMaterial, MaterialRole>,
  markAsGearChild: boolean,
): void {
  rootGroup.updateMatrixWorld(true);
  const invRoot = rootGroup.matrixWorld.clone().invert();
  const meshToRoot = new Matrix4();

  const buckets = new Map<string, MergeBucket>();
  const staticMeshesToRemove: Array<{ mesh: Mesh; parent: Object3D }> = [];
  const animatedChildGroups: Group[] = [];
  const candidateEmptyGroups: Group[] = [];
  const keptGeometries = new Set<BufferGeometry>();

  const collect = (node: Object3D) => {
    for (const child of node.children) {
      if ((child as Mesh).isMesh) {
        const mesh = child as Mesh;
        const mat = mesh.material as MeshPhysicalMaterial;
        const role = materialRoles.get(mat) ?? 'shell';
        if (mesh.userData.animate || mesh.userData.coreAnim) {
          mesh.userData.materialRole = role;
          if (markAsGearChild) {
            mesh.userData.isGearChild = true;
          }
          keptGeometries.add(mesh.geometry);
        } else {
          const cloned = mesh.geometry.clone();
          ensureGeometryAttributes(cloned);
          meshToRoot.multiplyMatrices(invRoot, mesh.matrixWorld);
          cloned.applyMatrix4(meshToRoot);

          const indexed = cloned.getIndex() !== null;
          const key = `${role}:${indexed ? 'idx' : 'flat'}`;
          let bucket = buckets.get(key);
          if (!bucket) {
            bucket = { role, material: mat, indexed, geoms: [] };
            buckets.set(key, bucket);
          }
          bucket.geoms.push(cloned);
          staticMeshesToRemove.push({ mesh, parent: node });
        }
      } else if ((child as Group).isGroup) {
        const grp = child as Group;
        if (grp.userData.animate === 'gear' || grp.userData.animate === 'astrolabe') {
          animatedChildGroups.push(grp);
        } else {
          collect(grp);
          if (!grp.userData.animate && !grp.userData.coreAnim) {
            candidateEmptyGroups.push(grp);
          }
        }
      }
    }
  };

  collect(rootGroup);

  for (const { mesh, parent } of staticMeshesToRemove) {
    parent.remove(mesh);
    if (!keptGeometries.has(mesh.geometry)) {
      mesh.geometry.dispose();
    }
  }

  for (let i = candidateEmptyGroups.length - 1; i >= 0; i--) {
    const grp = candidateEmptyGroups[i];
    if (grp.children.length === 0 && grp.parent) {
      grp.parent.remove(grp);
    }
  }

  for (const bucket of buckets.values()) {
    const geom = mergeBucketGeometries(bucket.geoms, bucket.indexed);
    const mergedMesh = new Mesh(geom, bucket.material);
    mergedMesh.userData.materialRole = bucket.role;
    if (markAsGearChild) {
      mergedMesh.userData.isGearChild = true;
    }
    rootGroup.add(mergedMesh);
  }

  for (const animGroup of animatedChildGroups) {
    optimizeGroupRecursive(animGroup, materialRoles, true);
  }
}

/**
 * Merges static sub-meshes within a built part by (materialRole, isIndexed) so smooth and
 * faceted geometries remain separate and animated sub-meshes/groups preserve independent motion.
 */
export function optimizePartGroup(
  rootGroup: Group,
  materialRoles: Map<MeshPhysicalMaterial, MaterialRole>,
): void {
  optimizeGroupRecursive(rootGroup, materialRoles, false);
}
