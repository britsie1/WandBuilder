import {
  BufferGeometry,
  CatmullRomCurve3,
  ExtrudeGeometry,
  Group,
  Matrix4,
  Mesh,
  MeshPhysicalMaterial,
  Quaternion,
  Shape,
  SphereGeometry,
  Vector2,
  Vector3,
} from 'three/webgpu';
import {
  createBevelCollar,
  createProfileLathe,
  createVariableTube,
  R_PH,
} from '../geometryUtils';

/**
 * Adds a smooth turned mating collar ending at y = length with radius R_PH,
 * plus an optional beveled accent ring near the base of the collar.
 */
export function addMatingCollar(
  group: Group,
  length: number,
  collarLen: number,
  tipRadius: number,
  shellMaterial: MeshPhysicalMaterial,
  accentMaterial?: MeshPhysicalMaterial,
  ringT = 0.25,
  midFlare = 1.06,
): void {
  const startY = length - collarLen;
  const collar = new Mesh(
    createProfileLathe(collarLen, [
      [0, tipRadius],
      [0.35, Math.max(tipRadius, R_PH * midFlare)],
      [0.72, R_PH * 1.04],
      [1, R_PH],
    ]),
    shellMaterial,
  );
  collar.position.y = startY;
  group.add(collar);

  if (accentMaterial) {
    const ringY = startY + collarLen * ringT;
    const ringR = tipRadius * (1 - ringT) + R_PH * ringT;
    group.add(createBevelCollar(ringY, Math.max(ringR, R_PH * 0.88), 0.024, accentMaterial));
  }
}

/**
 * Adds a sculpted ellipsoid mesh positioned and oriented inside parent.
 */
export function addEllipsoid(
  parent: Group,
  rx: number,
  ry: number,
  rz: number,
  x: number,
  y: number,
  z: number,
  material: MeshPhysicalMaterial,
  rotX = 0,
  rotY = 0,
  rotZ = 0,
  widthSegs = 20,
  heightSegs = 14,
): Mesh {
  const mesh = new Mesh(new SphereGeometry(1, widthSegs, heightSegs), material);
  mesh.scale.set(rx, ry, rz);
  mesh.position.set(x, y, z);
  if (rotX || rotY || rotZ) {
    mesh.rotation.set(rotX, rotY, rotZ);
  }
  parent.add(mesh);
  return mesh;
}

/**
 * Creates a smooth tapered tube along 3D control points.
 */
export function createTaperedTube(
  points: Vector3[],
  tubularSegs: number,
  radialSegs: number,
  rStart: number,
  rEnd: number,
  material: MeshPhysicalMaterial,
  power = 1,
): Mesh {
  const curve = new CatmullRomCurve3(points);
  const geom = createVariableTube(curve, tubularSegs, radialSegs, (t) => {
    const k = Math.pow(t, power);
    return Math.max(0.002, rStart * (1 - k) + rEnd * k);
  });
  return new Mesh(geom, material);
}

/**
 * Builds a beveled 2D silhouette extruded symmetrically around Z = 0 in the XY plane.
 */
export function createFlatExtrudeMesh(
  outlinePts: Array<[number, number]>,
  depth: number,
  bevelThickness: number,
  bevelSize: number,
  material: MeshPhysicalMaterial,
  curveSegments = 10,
  holes?: Array<Array<[number, number]>>,
): Mesh {
  const shape = new Shape();
  shape.moveTo(outlinePts[0][0], outlinePts[0][1]);
  for (let i = 1; i < outlinePts.length; i++) {
    shape.lineTo(outlinePts[i][0], outlinePts[i][1]);
  }
  shape.closePath();

  if (holes) {
    for (const holePts of holes) {
      const hole = new Shape();
      hole.moveTo(holePts[0][0], holePts[0][1]);
      for (let i = 1; i < holePts.length; i++) {
        hole.lineTo(holePts[i][0], holePts[i][1]);
      }
      hole.closePath();
      shape.holes.push(hole);
    }
  }

  const geom: BufferGeometry = new ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevelThickness > 0 && bevelSize > 0,
    bevelThickness,
    bevelSize,
    bevelSegments: 2,
    curveSegments,
  });
  geom.translate(0, 0, -depth * 0.5);
  geom.computeVertexNormals();
  return new Mesh(geom, material);
}

/**
 * Creates a curved spline shape extruded symmetrically around Z = 0 in the XY plane.
 */
export function createSplineExtrudeMesh(
  controlPts: Array<[number, number]>,
  depth: number,
  bevelThickness: number,
  bevelSize: number,
  material: MeshPhysicalMaterial,
  splineSamples = 32,
): Mesh {
  const vecs = controlPts.map(([x, y]) => new Vector2(x, y));
  const shape = new Shape();
  shape.moveTo(vecs[0].x, vecs[0].y);
  shape.splineThru(vecs.slice(1));
  shape.closePath();

  const geom = new ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevelThickness > 0 && bevelSize > 0,
    bevelThickness,
    bevelSize,
    bevelSegments: 2,
    curveSegments: splineSamples,
  });
  geom.translate(0, 0, -depth * 0.5);
  geom.computeVertexNormals();
  return new Mesh(geom, material);
}

/**
 * Creates a local oriented head sub-group with +Y = up (-X in pommel space),
 * +Z = forward (facing direction in YZ), and +X = head's right.
 * Never uses negative scale.
 */
export function createOrientedHeadGroup(
  origin: Vector3,
  forwardDir: Vector3,
  upDir: Vector3 = new Vector3(-1, 0, 0),
): Group {
  const grp = new Group();
  grp.position.copy(origin);

  const forward = forwardDir.clone().normalize();
  const up = upDir.clone().normalize();
  up.addScaledVector(forward, -up.dot(forward)).normalize();
  const right = new Vector3().crossVectors(up, forward).normalize();

  const basis = new Matrix4().makeBasis(right, up, forward);
  grp.quaternion.copy(new Quaternion().setFromRotationMatrix(basis));
  return grp;
}
