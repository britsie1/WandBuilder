import {
  CatmullRomCurve3,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  Vector3,
} from 'three/webgpu';
import {
  createBevelCollar,
  createProfileLathe,
  createVariableTube,
  R_HJ,
  R_JT,
} from '../geometryUtils';

export {
  addEllipsoid,
  createFlatExtrudeMesh,
  createSplineExtrudeMesh,
  createTaperedTube,
} from '../pommels/pommelHelpers';

/**
 * Adds a continuous lathe sleeve connecting handle radius R_HJ at y=0
 * through midPts ([t, r] with 0 < t < 1) to tip radius R_JT at y=length.
 */
export function addJointSleeve(
  group: Group,
  length: number,
  midPts: Array<[number, number]>,
  shellMaterial: MeshPhysicalMaterial,
  radialSegs = 32,
): Mesh {
  const profile: Array<[number, number]> = [[0, R_HJ], ...midPts, [1, R_JT]];
  const mesh = new Mesh(createProfileLathe(length, profile, radialSegs), shellMaterial);
  group.add(mesh);
  return mesh;
}

/**
 * Adds solid bottom (R_HJ) and top (R_JT) mating caps for open-cage joints.
 * Callers must also add physical bridging struts/pillars connecting the two caps.
 */
export function addOpenJointCaps(
  group: Group,
  length: number,
  capLen: number,
  innerR: number,
  shellMaterial: MeshPhysicalMaterial,
  accentMaterial?: MeshPhysicalMaterial,
): void {
  const bot = new Mesh(
    createProfileLathe(capLen, [
      [0, R_HJ],
      [0.45, R_HJ * 1.12],
      [1, innerR],
    ]),
    shellMaterial,
  );
  group.add(bot);

  const top = new Mesh(
    createProfileLathe(capLen, [
      [0, innerR * 0.92],
      [0.55, R_JT * 1.16],
      [1, R_JT],
    ]),
    shellMaterial,
  );
  top.position.y = length - capLen;
  group.add(top);

  if (accentMaterial) {
    group.add(createBevelCollar(capLen * 0.88, innerR * 1.02, 0.024, accentMaterial));
    group.add(
      createBevelCollar(length - capLen * 0.88, Math.max(R_JT * 1.06, innerR * 0.96), 0.022, accentMaterial),
    );
  }
}

/**
 * Adds a solid arched/linear strut bridging two points in joint space.
 */
export function addSolidStrut(
  group: Group,
  points: Vector3[],
  radius: number | ((t: number) => number),
  material: MeshPhysicalMaterial,
  tubularSegs = 20,
  radialSegs = 10,
): Mesh {
  const curve = new CatmullRomCurve3(points);
  const radiusFn = typeof radius === 'function' ? radius : () => radius;
  const mesh = new Mesh(
    createVariableTube(curve, tubularSegs, radialSegs, radiusFn),
    material,
  );
  group.add(mesh);
  return mesh;
}
