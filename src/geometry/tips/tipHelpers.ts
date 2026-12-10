import {
  CatmullRomCurve3,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  Vector3,
} from 'three/webgpu';
import {
  createFacetedShaft,
  createParametricShaftGeometry,
  createVariableTube,
  R_JT,
} from '../geometryUtils';

export {
  addEllipsoid,
  createSplineExtrudeMesh,
  createTaperedTube,
} from '../pommels/pommelHelpers';

export function taperTipRadius(t: number, endR = 0.055): number {
  return R_JT * (1 - t) + endR * t;
}

/**
 * Adds a continuous parametric shaft tapering from joint radius R_JT at y=0 to endR at y=length.
 */
export function addTipShaft(
  group: Group,
  length: number,
  endR: number,
  shellMaterial: MeshPhysicalMaterial,
  heightSegs = 48,
  radialSegs = 32,
): Mesh {
  const mesh = new Mesh(
    createParametricShaftGeometry(length, heightSegs, radialSegs, (t) => taperTipRadius(t, endR)),
    shellMaterial,
  );
  group.add(mesh);
  return mesh;
}

/**
 * Adds a solid arched/linear strut bridging points in tip space.
 */
export function addTipStrut(
  group: Group,
  points: Vector3[],
  radius: number | ((t: number) => number),
  material: MeshPhysicalMaterial,
  tubularSegs = 24,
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

/**
 * Adds a faceted tapered crystal spire rooted at basePos and oriented along dir.
 */
export function addCrystalSpire(
  group: Group,
  length: number,
  radius: number,
  sides: number,
  material: MeshPhysicalMaterial,
  basePos: Vector3,
  dir: Vector3,
): Mesh {
  const geom = createFacetedShaft(length, sides, 8, (t) => {
    if (t < 0.72) return radius * (1 - t * 0.16);
    const tipT = (t - 0.72) / 0.28;
    return radius * 0.8848 * (1 - tipT) + 0.005;
  });
  const mesh = new Mesh(geom, material);
  mesh.position.copy(basePos);
  mesh.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), dir.clone().normalize());
  group.add(mesh);
  return mesh;
}
