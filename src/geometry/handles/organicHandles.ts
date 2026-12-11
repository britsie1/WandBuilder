import {
  CatmullRomCurve3,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  Matrix4,
  Mesh,
  Quaternion,
  Shape,
  SphereGeometry,
  Vector3,
} from 'three/webgpu';
import {
  type BuiltPart,
  createBevelCollar,
  createParametricShaftGeometry,
  createSculptedLeafOrPetal,
  createSerpentHead,
  createVariableTube,
  type PartBuildContext,
  R_HJ,
  R_PH,
} from '../geometryUtils';
import { addHandleSleeve, lerpHandleRadius } from './handleHelpers';

export function buildOrganicHandle(variantId: string, ctx: PartBuildContext): BuiltPart | null {
  const { shellMaterial, accentMaterial, coreMaterial } = ctx;

  switch (variantId) {
    case 'dragon-scales': {
      const length = 4.25;
      const group = new Group();

      // Solid tapered inner barrel
      addHandleSleeve(
        group,
        length,
        [
          [0.25, 0.305],
          [0.75, 0.29],
        ],
        shellMaterial,
      );

      // 10 staggered circumferential rows of overlapping keeled dragon scales
      const rows = 10;
      const perRow = 8;
      for (let rIdx = 0; rIdx < rows; rIdx++) {
        const t = 0.1 + (rIdx / (rows - 1)) * 0.8;
        const yBase = t * length;
        const baseR = lerpHandleRadius(t) * 0.86;
        const angOffset = (rIdx % 2) * (Math.PI / perRow);

        for (let i = 0; i < perRow; i++) {
          const a = (i / perRow) * Math.PI * 2 + angOffset;
          const cosA = Math.cos(a);
          const sinA = Math.sin(a);

          // Scale rooted deep inside barrel at top, flaring slightly outward at pointed lower tip
          const scaleCurve = new CatmullRomCurve3([
            new Vector3(cosA * (baseR - 0.03), yBase + 0.16, sinA * (baseR - 0.03)),
            new Vector3(cosA * (baseR + 0.055), yBase, sinA * (baseR + 0.055)),
            new Vector3(cosA * (baseR + 0.082), yBase - 0.2, sinA * (baseR + 0.082)),
          ]);
          const scaleMesh = new Mesh(
            createSculptedLeafOrPetal(
              scaleCurve,
              10,
              (u) => 0.055 + Math.sin(u * Math.PI) * 0.085,
              (u) => 0.026 * (1 - u * 0.45),
              8,
            ),
            shellMaterial,
          );
          group.add(scaleMesh);

          // Central raised dorsal keel along outer scale ridge
          const keelCurve = new CatmullRomCurve3([
            new Vector3(cosA * (baseR + 0.025), yBase + 0.12, sinA * (baseR + 0.025)),
            new Vector3(cosA * (baseR + 0.086), yBase - 0.17, sinA * (baseR + 0.086)),
          ]);
          group.add(
            new Mesh(
              createVariableTube(keelCurve, 6, 6, (u) => 0.016 * (1 - u * 0.55)),
              accentMaterial,
            ),
          );
        }
      }

      group.add(createBevelCollar(0.1, R_PH + 0.015, 0.028, accentMaterial));
      group.add(createBevelCollar(length - 0.1, R_HJ + 0.015, 0.026, accentMaterial));
      return { group, length };
    }

    case 'antler-horn': {
      const length = 4.35;
      const group = new Group();

      // Gentle organic horn sweep returning strictly to (0, 0) at both ends
      // Max |offset| ~ 0.13, min radius ~ 0.285 => r - |offset| >= 0.155 > CORE_MAX_R (0.10)
      const hornOffset = (t: number) => ({
        x: Math.sin(t * Math.PI) * 0.115,
        z: Math.sin(t * Math.PI) * 0.058,
      });

      const horn = new Mesh(
        createParametricShaftGeometry(
          length,
          96,
          44,
          (t, theta) => {
            const base = lerpHandleRadius(t);
            const fade = Math.sin(t * Math.PI);
            const oval = 1 - 0.075 * Math.cos(theta * 2) * fade;
            // 11 tilted keratin growth ridges
            const ringPhase = t * 11 + Math.sin(theta) * 0.22;
            const ridge =
              t > 0.06 && t < 0.94
                ? Math.pow(Math.abs(Math.sin(ringPhase * Math.PI)), 6) * 0.046 * fade
                : 0;
            return base * oval + ridge;
          },
          hornOffset,
        ),
        shellMaterial,
      );
      group.add(horn);

      // Base & crown horn mounting ferrules
      group.add(createBevelCollar(0.08, R_PH + 0.016, 0.028, accentMaterial));
      group.add(createBevelCollar(length - 0.08, R_HJ + 0.016, 0.026, accentMaterial));
      return { group, length };
    }

    case 'coiled-serpent': {
      const length = 4.3;
      const group = new Group();

      // Continuous dark inner rod
      addHandleSleeve(
        group,
        length,
        [
          [0.12, 0.24],
          [0.5, 0.23],
          [0.88, 0.23],
        ],
        shellMaterial,
      );
      group.add(createBevelCollar(0.08, R_PH + 0.014, 0.026, accentMaterial));
      group.add(createBevelCollar(length - 0.08, R_HJ + 0.014, 0.024, accentMaterial));

      // Thick muscular serpent coiled 3.25 turns upward from bottom collar to watchful head near top
      const pts: Vector3[] = [];
      const steps = 96;
      const turns = 3.25;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const y = 0.14 + t * (length - 0.56);
        const ang = t * Math.PI * 2 * turns;
        const r = 0.265 + Math.sin(t * Math.PI) * 0.065;
        pts.push(new Vector3(Math.cos(ang) * r, y, Math.sin(ang) * r));
      }
      const snakeCurve = new CatmullRomCurve3(pts);
      const body = new Mesh(
        createVariableTube(snakeCurve, 110, 14, (t) => 0.042 + Math.pow(t, 0.65) * 0.062),
        shellMaterial,
      );
      group.add(body);

      // Subtle dorsal accent spine beads embedded along the serpent's back
      const beadCount = 22;
      for (let b = 2; b < beadCount; b++) {
        const u = b / beadCount;
        const p = snakeCurve.getPointAt(u);
        const out = new Vector3(p.x, 0, p.z).normalize();
        const rTube = 0.042 + Math.pow(u, 0.65) * 0.062;
        const bead = new Mesh(new SphereGeometry(0.022, 8, 6), accentMaterial);
        bead.position.copy(p).addScaledVector(out, rTube * 0.85);
        group.add(bead);
      }

      // Sculpted serpent head facing forward/upward near the top collar
      const tipPos = snakeCurve.getPointAt(1);
      const tangent = snakeCurve.getTangentAt(1).add(new Vector3(0, 0.45, 0)).normalize();
      const outward = new Vector3(tipPos.x, 0, tipPos.z).normalize();
      group.add(createSerpentHead(tipPos, tangent, outward, 1.35, shellMaterial, coreMaterial));

      return { group, length };
    }

    case 'gilded-honeycomb': {
      const length = 4.2;
      const group = new Group();

      // Solid continuous inner barrel forming the floor of empty honeycomb cells
      addHandleSleeve(
        group,
        length,
        [
          [0.05, R_PH * 1.03],
          [0.09, 0.295],
          [0.5, 0.29],
          [0.91, 0.28],
          [0.95, R_HJ * 1.03],
        ],
        shellMaterial,
        40,
      );

      // True interlocking pointy-top hexagon tessellation around the circumference
      const cols = 8;
      const rMid = 0.315;
      const dx = (Math.PI * 2 * rMid) / cols;
      const rHex = dx / Math.sqrt(3);
      const dy = 1.5 * rHex;
      const yStart = 0.38;
      const yEnd = length - 0.38;
      const rows = Math.round((yEnd - yStart) / dy) + 1;

      const rOuter = rHex * 1.08;
      const rInner = rHex * 0.74;

      const makeHexPts = (rad: number, reverse = false): Array<[number, number]> => {
        const pts: Array<[number, number]> = [];
        for (let k = 0; k < 6; k++) {
          const idx = reverse ? 5 - k : k;
          const a = Math.PI / 6 + (idx * Math.PI) / 3;
          pts.push([Math.cos(a) * rad, Math.sin(a) * rad]);
        }
        return pts;
      };

      const makeHexShape = (pts: Array<[number, number]>, holePts?: Array<[number, number]>): Shape => {
        const shape = new Shape();
        shape.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], pts[i][1]);
        shape.closePath();
        if (holePts) {
          const hole = new Shape();
          hole.moveTo(holePts[0][0], holePts[0][1]);
          for (let i = 1; i < holePts.length; i++) hole.lineTo(holePts[i][0], holePts[i][1]);
          hole.closePath();
          shape.holes.push(hole);
        }
        return shape;
      };

      const outerPts = makeHexPts(rOuter);
      const innerPtsHole = makeHexPts(rInner, true);
      const innerPtsSolid = makeHexPts(rInner * 0.98);

      const wallGeom = new ExtrudeGeometry(makeHexShape(outerPts, innerPtsHole), {
        depth: 0.085,
        bevelEnabled: true,
        bevelThickness: 0.01,
        bevelSize: 0.007,
        bevelSegments: 1,
        curveSegments: 1,
      });
      wallGeom.translate(0, 0, -0.0425);
      wallGeom.computeVertexNormals();

      const nectarGeom = new ExtrudeGeometry(makeHexShape(innerPtsSolid), {
        depth: 0.038,
        bevelEnabled: true,
        bevelThickness: 0.002,
        bevelSize: 0.002,
        bevelSegments: 1,
        curveSegments: 1,
      });
      nectarGeom.translate(0, 0, -0.019);
      nectarGeom.computeVertexNormals();

      const rimGeom = new ExtrudeGeometry(
        makeHexShape(makeHexPts(rInner * 1.13), makeHexPts(rInner * 0.96, true)),
        {
          depth: 0.014,
          bevelEnabled: true,
          bevelThickness: 0.002,
          bevelSize: 0.002,
          bevelSegments: 1,
          curveSegments: 1,
        },
      );
      rimGeom.translate(0, 0, -0.007);
      rimGeom.computeVertexNormals();

      const up = new Vector3(0, 1, 0);

      for (let rIdx = 0; rIdx < rows; rIdx++) {
        const uRow = rows > 1 ? rIdx / (rows - 1) : 0.5;
        const y = yStart + uRow * (yEnd - yStart);
        const t = y / length;
        const baseR = lerpHandleRadius(t) * 0.88;
        const angOffset = (rIdx % 2) * (Math.PI / cols);

        for (let cIdx = 0; cIdx < cols; cIdx++) {
          const ang = (cIdx / cols) * Math.PI * 2 + angOffset;
          const out = new Vector3(Math.cos(ang), 0, Math.sin(ang));
          // Strictly right-handed basis (det = +1): local +X = right, +Y = up, +Z = out
          const right = new Vector3().crossVectors(up, out).normalize();
          const basis = new Matrix4().makeBasis(right, up, out);
          const quat = new Quaternion().setFromRotationMatrix(basis);

          const wall = new Mesh(wallGeom, shellMaterial);
          wall.position.copy(out).multiplyScalar(baseR + 0.028);
          wall.position.y = y;
          wall.quaternion.copy(quat);
          group.add(wall);

          const isNectar =
            Math.sin(rIdx * 0.75 + cIdx * 1.15) + Math.cos(rIdx * 0.45 - cIdx * 0.85) > 0.22;
          if (isNectar) {
            const nectar = new Mesh(nectarGeom, coreMaterial);
            nectar.position.copy(out).multiplyScalar(baseR + 0.036);
            nectar.position.y = y;
            nectar.quaternion.copy(quat);
            group.add(nectar);

            const rim = new Mesh(rimGeom, accentMaterial);
            rim.position.copy(out).multiplyScalar(baseR + 0.056);
            rim.position.y = y;
            rim.quaternion.copy(quat);
            group.add(rim);
          }
        }
      }

      group.add(createBevelCollar(0.22, R_PH + 0.02, 0.036, shellMaterial));
      group.add(createBevelCollar(0.22, R_PH + 0.034, 0.016, accentMaterial));
      group.add(createBevelCollar(length - 0.22, R_HJ + 0.02, 0.034, shellMaterial));
      group.add(createBevelCollar(length - 0.22, R_HJ + 0.032, 0.015, accentMaterial));
      return { group, length };
    }

    case 'auger-shell': {
      const length = 4.3;
      const group = new Group();

      // 6 terraced overhanging spiral turret-shell whorls
      const turns = 6;
      const shell = new Mesh(
        createParametricShaftGeometry(length, 130, 56, (t, theta) => {
          const base = lerpHandleRadius(t) * 0.96 + Math.sin(t * Math.PI) * 0.02;
          const fade = Math.min(1, Math.sin(t * Math.PI) * 3.0);
          const raw = t * turns + theta / (Math.PI * 2);
          const phase = ((raw % 1) + 1) % 1;
          // Sharp overhanging turret lip at phase -> 1 dropping abruptly at phase -> 0
          const whorl = (Math.pow(phase, 0.72) * 0.085 - 0.025) * fade;
          const fineRib = Math.sin(theta * 18) * 0.009 * fade;
          return base + whorl + fineRib;
        }),
        shellMaterial,
      );
      group.add(shell);

      // Tiny pearl suture beads seated directly inside the spiral suture groove
      const pearlCount = 34;
      for (let i = 2; i < pearlCount - 1; i++) {
        const u = i / pearlCount;
        const t = 0.08 + u * 0.84;
        const ang = -(t * turns) * Math.PI * 2;
        const r = lerpHandleRadius(t) * 0.95 + Math.sin(t * Math.PI) * 0.02;
        const pearl = new Mesh(new SphereGeometry(0.026, 8, 6), i % 2 === 0 ? accentMaterial : coreMaterial);
        pearl.position.set(Math.cos(ang) * r, t * length, Math.sin(ang) * r);
        group.add(pearl);
      }

      group.add(createBevelCollar(0.06, R_PH + 0.012, 0.025, accentMaterial));
      group.add(createBevelCollar(length - 0.06, R_HJ + 0.012, 0.023, accentMaterial));
      return { group, length };
    }

    case 'feather-plume': {
      const length = 4.25;
      const group = new Group();

      // Continuous tapered inner shaft
      addHandleSleeve(
        group,
        length,
        [
          [0.25, 0.295],
          [0.75, 0.28],
        ],
        shellMaterial,
      );

      // 4 staggered tiers of overlapping sculpted flight feathers hugging the grip
      const tiers = 4;
      const perTier = 6;
      for (let tier = 0; tier < tiers; tier++) {
        const tMid = 0.16 + (tier / (tiers - 1)) * 0.68;
        const yMid = tMid * length;
        const baseR = lerpHandleRadius(tMid) * 0.86;
        const angOffset = (tier % 2) * (Math.PI / perTier);

        for (let i = 0; i < perTier; i++) {
          const a = (i / perTier) * Math.PI * 2 + angOffset;
          const cosA = Math.cos(a);
          const sinA = Math.sin(a);

          const featherCurve = new CatmullRomCurve3([
            new Vector3(cosA * (baseR - 0.03), yMid + 0.52, sinA * (baseR - 0.03)),
            new Vector3(cosA * (baseR + 0.055), yMid + 0.05, sinA * (baseR + 0.055)),
            new Vector3(cosA * (baseR + 0.068), yMid - 0.45, sinA * (baseR + 0.068)),
          ]);
          group.add(
            new Mesh(
              createSculptedLeafOrPetal(
                featherCurve,
                16,
                (u) => 0.032 + Math.sin(Math.pow(u, 0.7) * Math.PI) * 0.115,
                (u) => 0.018 * (1 - u * 0.35),
                10,
              ),
              shellMaterial,
            ),
          );

          // Embedded central rachis quill rib along outer feather face
          const quillCurve = new CatmullRomCurve3([
            new Vector3(cosA * (baseR + 0.01), yMid + 0.48, sinA * (baseR + 0.01)),
            new Vector3(cosA * (baseR + 0.072), yMid + 0.04, sinA * (baseR + 0.072)),
            new Vector3(cosA * (baseR + 0.074), yMid - 0.42, sinA * (baseR + 0.074)),
          ]);
          group.add(
            new Mesh(
              createVariableTube(quillCurve, 14, 6, (u) => 0.017 * (1 - u * 0.45)),
              accentMaterial,
            ),
          );
        }
      }

      group.add(createBevelCollar(0.08, R_PH + 0.014, 0.026, accentMaterial));
      group.add(createBevelCollar(length - 0.08, R_HJ + 0.014, 0.024, accentMaterial));
      return { group, length };
    }

    case 'bracket-fungus': {
      const length = 4.35;
      const group = new Group();

      // Continuous slightly gnarled woodland stalk
      const stalk = new Mesh(
        createParametricShaftGeometry(length, 64, 36, (t, theta) => {
          const base = lerpHandleRadius(t) * 0.92;
          const fade = Math.sin(t * Math.PI);
          const bark = Math.cos(theta * 5 + t * 6) * 0.022 * fade;
          return base + bark;
        }),
        shellMaterial,
      );
      group.add(stalk);

      // 9 asymmetrical staggered semicircular shelf-mushroom ledges deeply rooted inside the stalk
      const shelves = 9;
      for (let s = 0; s < shelves; s++) {
        const t = 0.14 + (s / (shelves - 1)) * 0.72;
        const y = t * length;
        const ang = s * 2.15;
        const rStalk = lerpHandleRadius(t) * 0.88;
        const shelfReach = 0.22 + (s % 3) * 0.045;
        const shelfWidth = 0.24 + (s % 2) * 0.04;

        // Shelf bracket cap embedded at x = rStalk * 0.55 so inner root stays deep inside stalk
        const cap = new Mesh(new CylinderGeometry(1, 0.82, 0.1, 18), shellMaterial);
        cap.scale.set(shelfReach, 1, shelfWidth);
        cap.position.set(Math.cos(ang) * (rStalk * 0.62), y, Math.sin(ang) * (rStalk * 0.62));
        cap.rotation.y = -ang;
        group.add(cap);

        // Glowing fluted spore-gill underside welded flush against the bottom of the cap
        const gills = new Mesh(new CylinderGeometry(0.84, 0.35, 0.055, 18), coreMaterial);
        gills.scale.set(shelfReach * 0.92, 1, shelfWidth * 0.92);
        gills.position.set(Math.cos(ang) * (rStalk * 0.62), y - 0.055, Math.sin(ang) * (rStalk * 0.62));
        gills.rotation.y = -ang;
        group.add(gills);
      }

      group.add(createBevelCollar(0.08, R_PH + 0.012, 0.025, accentMaterial));
      group.add(createBevelCollar(length - 0.08, R_HJ + 0.012, 0.023, accentMaterial));
      return { group, length };
    }

    default:
      return null;
  }
}
