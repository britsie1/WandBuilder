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
  R_PH,
} from '../geometryUtils';

export {
  addEllipsoid,
  createTaperedTube,
} from '../pommels/pommelHelpers';

export function lerpHandleRadius(t: number): number {
  return R_PH * (1 - t) + R_HJ * t;
}

/**
 * Adds a continuous lathe sleeve connecting pommel radius R_PH at y=0
 * through midPts ([t, r] with 0 < t < 1) to joint radius R_HJ at y=length.
 */
export function addHandleSleeve(
  group: Group,
  length: number,
  midPts: Array<[number, number]>,
  shellMaterial: MeshPhysicalMaterial,
  radialSegs = 36,
): Mesh {
  const profile: Array<[number, number]> = [[0, R_PH], ...midPts, [1, R_HJ]];
  const mesh = new Mesh(createProfileLathe(length, profile, radialSegs), shellMaterial);
  group.add(mesh);
  return mesh;
}

/**
 * Adds solid closed-socket bottom (R_PH) and top (R_HJ) mating caps for open-cage handles.
 * Callers must also add physical bridging struts/columns connecting the two caps.
 */
export function addHandleCaps(
  group: Group,
  length: number,
  capLen: number,
  innerR: number,
  shellMaterial: MeshPhysicalMaterial,
  accentMaterial?: MeshPhysicalMaterial,
): void {
  const bot = new Mesh(
    createProfileLathe(capLen, [
      [0, 0.002],
      [0, R_PH],
      [0.45, R_PH * 1.08],
      [0.92, innerR],
      [1, 0.002],
    ]),
    shellMaterial,
  );
  group.add(bot);

  const top = new Mesh(
    createProfileLathe(capLen, [
      [0, 0.002],
      [0.08, innerR * 0.94],
      [0.55, R_HJ * 1.08],
      [1, R_HJ],
      [1, 0.002],
    ]),
    shellMaterial,
  );
  top.position.y = length - capLen;
  group.add(top);

  if (accentMaterial) {
    group.add(createBevelCollar(capLen * 0.86, innerR * 1.01, 0.024, accentMaterial));
    group.add(
      createBevelCollar(
        length - capLen * 0.86,
        Math.max(R_HJ * 1.02, innerR * 0.96),
        0.022,
        accentMaterial,
      ),
    );
  }
}

/**
 * Adds a solid arched/linear strut bridging two points in handle space.
 */
export function addHandleStrut(
  group: Group,
  points: Vector3[],
  radius: number | ((t: number) => number),
  material: MeshPhysicalMaterial,
  tubularSegs = 28,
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
