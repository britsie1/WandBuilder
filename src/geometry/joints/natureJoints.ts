import {
  CatmullRomCurve3,
  ConeGeometry,
  Group,
  Mesh,
  OctahedronGeometry,
  SphereGeometry,
  Vector3,
} from 'three/webgpu';
import {
  type BuiltPart,
  createBevelCollar,
  createBladeTube,
  createSculptedLeafOrPetal,
  createSerpentHead,
  createVariableTube,
  type PartBuildContext,
  R_HJ,
  R_JT,
} from '../geometryUtils';
import { addJointSleeve, addOpenJointCaps, addSolidStrut } from './jointHelpers';

export function buildNatureJoint(variantId: string, ctx: PartBuildContext): BuiltPart | null {
  const { shellMaterial, accentMaterial, coreMaterial } = ctx;

  switch (variantId) {
    case 'coiled-dragon': {
      const length = 1.28;
      const group = new Group();
      addJointSleeve(
        group,
        length,
        [
          [0.25, 0.3],
          [0.65, 0.27],
          [0.88, 0.25],
        ],
        shellMaterial,
      );
      group.add(createBevelCollar(0.06, R_HJ + 0.012, 0.025, accentMaterial));
      group.add(createBevelCollar(length - 0.06, R_JT + 0.012, 0.022, accentMaterial));

      // Single muscular drake body spiraling tightly with 55% of its cross-section embedded in the ferrule
      const drakeRadius = (t: number) => {
        const taperTail = Math.min(1, t * 4.5);
        return 0.022 + taperTail * (0.068 - t * 0.014);
      };
      const pts: Vector3[] = [];
      const steps = 64;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const ang = -Math.PI * 3.0 + t * Math.PI * 3.5; // ends at +PI/2 (+Z camera-facing side)
        const y = 0.12 + t * (length - 0.28);
        const yNorm = y / length;
        const sleeveR =
          yNorm < 0.25
            ? R_HJ * (1 - yNorm / 0.25) + 0.3 * (yNorm / 0.25)
            : yNorm < 0.65
              ? 0.3 * (1 - (yNorm - 0.25) / 0.4) + 0.27 * ((yNorm - 0.25) / 0.4)
              : yNorm < 0.88
                ? 0.27 * (1 - (yNorm - 0.65) / 0.23) + 0.25 * ((yNorm - 0.65) / 0.23)
                : 0.25 * (1 - (yNorm - 0.88) / 0.12) + R_JT * ((yNorm - 0.88) / 0.12);
        const tubeR = drakeRadius(t);
        const headLift = t > 0.88 ? ((t - 0.88) / 0.12) * 0.02 : 0;
        const r = sleeveR + tubeR * 0.38 + headLift;
        pts.push(new Vector3(Math.cos(ang) * r, y, Math.sin(ang) * r));
      }
      const drakeCurve = new CatmullRomCurve3(pts);
      group.add(
        new Mesh(
          createVariableTube(drakeCurve, 72, 12, drakeRadius),
          shellMaterial,
        ),
      );

      // Dorsal spine ridge fins along the coiled drake back
      for (let i = 5; i <= 20; i++) {
        const u = i / 24;
        const p = drakeCurve.getPointAt(u);
        const radial = new Vector3(p.x, 0, p.z).normalize();
        const fin = new Mesh(new ConeGeometry(0.024, 0.075, 4), accentMaterial);
        fin.position.copy(p).addScaledVector(radial, 0.065);
        fin.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), radial);
        group.add(fin);
      }

      // Sculpted drake head with twin swept horns at upper coil end (t=1)
      const headPos = drakeCurve.getPointAt(1);
      const tangent = drakeCurve.getTangentAt(1);
      const outward = new Vector3(headPos.x, 0, headPos.z).normalize();
      const headGroup = createSerpentHead(headPos, tangent, outward, 1.28, shellMaterial, coreMaterial);
      group.add(headGroup);

      // Pair of swept dragon horns anchored onto the drake headGroup
      for (const sign of [-1, 1]) {
        const hornCurve = new CatmullRomCurve3([
          new Vector3(sign * 0.055, 0.04, 0.03),
          new Vector3(sign * 0.1, -0.08, 0.08),
          new Vector3(sign * 0.12, -0.2, 0.1),
        ]);
        headGroup.add(
          new Mesh(createVariableTube(hornCurve, 10, 6, (t) => 0.022 * (1 - t * 0.85)), accentMaterial),
        );
      }

      return { group, length };
    }

    case 'lotus-calyx': {
      const length = 1.16;
      const group = new Group();
      addJointSleeve(
        group,
        length,
        [
          [0.25, 0.34],
          [0.55, 0.3],
          [0.85, 0.25],
        ],
        shellMaterial,
      );
      group.add(createBevelCollar(0.07, R_HJ + 0.014, 0.026, accentMaterial));

      // Lower whorl: 6 broader cupped petals flaring outward
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const cosA = Math.cos(a);
        const sinA = Math.sin(a);
        const curve = new CatmullRomCurve3([
          new Vector3(cosA * 0.29, 0.1, sinA * 0.29),
          new Vector3(cosA * 0.54, 0.34, sinA * 0.54),
          new Vector3(cosA * 0.58, 0.62, sinA * 0.58),
          new Vector3(cosA * 0.48, 0.78, sinA * 0.48),
        ]);
        group.add(
          new Mesh(
            createSculptedLeafOrPetal(
              curve,
              18,
              (t) => 0.045 + Math.sin(Math.pow(t, 0.72) * Math.PI) * 0.14,
              (t) => 0.016 + Math.sin(t * Math.PI) * 0.022,
              12,
            ),
            shellMaterial,
          ),
        );
      }

      // Upper whorl: 6 taller slender petals rotated 30° cradling the shaft
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
        const cosA = Math.cos(a);
        const sinA = Math.sin(a);
        const curve = new CatmullRomCurve3([
          new Vector3(cosA * 0.27, 0.28, sinA * 0.27),
          new Vector3(cosA * 0.44, 0.64, sinA * 0.44),
          new Vector3(cosA * 0.42, 0.94, sinA * 0.42),
          new Vector3(cosA * 0.29, 1.1, sinA * 0.29),
        ]);
        group.add(
          new Mesh(
            createSculptedLeafOrPetal(
              curve,
              18,
              (t) => 0.036 + Math.sin(Math.pow(t, 0.7) * Math.PI) * 0.11,
              (t) => 0.014 + Math.sin(t * Math.PI) * 0.018,
              12,
            ),
            shellMaterial,
          ),
        );

        // Glowing pollen dew-pearl nestled at the base between petal tiers
        const pearl = new Mesh(new SphereGeometry(0.038, 10, 8), coreMaterial);
        pearl.position.set(cosA * 0.34, 0.46, sinA * 0.34);
        group.add(pearl);
      }
      return { group, length };
    }

    case 'thorn-wreath': {
      const length = 1.18;
      const group = new Group();
      addJointSleeve(
        group,
        length,
        [
          [0.24, 0.31],
          [0.52, 0.29],
          [0.82, 0.26],
        ],
        shellMaterial,
      );
      group.add(createBevelCollar(0.06, R_HJ + 0.012, 0.022, accentMaterial));
      group.add(createBevelCollar(length - 0.06, R_JT + 0.01, 0.02, accentMaterial));

      // 3 crisscrossing braided bramble vines with sharp curved thorns
      for (let v = 0; v < 3; v++) {
        const dir = v === 1 ? -1 : 1;
        const phase = (v / 3) * Math.PI * 2;
        const pts: Vector3[] = [];
        const steps = 40;
        for (let i = 0; i <= steps; i++) {
          const t = i / steps;
          const ang = phase + dir * t * Math.PI * 3.4;
          const r = 0.315 - t * 0.055 + Math.sin(t * Math.PI * 2) * 0.045;
          pts.push(new Vector3(Math.cos(ang) * r, 0.08 + t * (length - 0.16), Math.sin(ang) * r));
        }
        const vineCurve = new CatmullRomCurve3(pts);
        group.add(
          new Mesh(
            createVariableTube(vineCurve, 48, 8, (t) => 0.038 - t * 0.01),
            v === 0 ? accentMaterial : shellMaterial,
          ),
        );

        // 5 sharp curved thorns projecting along each vine
        for (let th = 1; th <= 5; th++) {
          const ut = th / 6;
          const p = vineCurve.getPointAt(ut);
          const outward = new Vector3(p.x, 0, p.z).normalize();
          const thornTip = p
            .clone()
            .addScaledVector(outward, 0.19)
            .add(new Vector3(0, 0.09, 0));
          const thornMid = p
            .clone()
            .addScaledVector(outward, 0.11)
            .add(new Vector3(0, 0.02, 0));
          const thornCurve = new CatmullRomCurve3([p, thornMid, thornTip]);
          group.add(
            new Mesh(
              createVariableTube(thornCurve, 8, 6, (t) => 0.032 * (1 - t * 0.9)),
              shellMaterial,
            ),
          );
        }
      }

      // 5 glowing sylvan berry sparks nestled in the wreath
      for (let b = 0; b < 5; b++) {
        const ang = (b / 5) * Math.PI * 2 + 0.4;
        const y = 0.28 + (b % 3) * 0.24;
        const r = 0.33 - (y / length) * 0.05;
        const berry = new Mesh(new SphereGeometry(0.042, 10, 8), coreMaterial);
        berry.position.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
        group.add(berry);
      }
      return { group, length };
    }

    case 'antler-cradle': {
      const length = 1.22;
      const group = new Group();
      addJointSleeve(
        group,
        length,
        [
          [0.24, 0.37],
          [0.56, 0.33],
          [0.84, 0.26],
        ],
        shellMaterial,
      );
      group.add(createBevelCollar(0.18, 0.36, 0.032, accentMaterial));
      group.add(createBevelCollar(length - 0.08, R_JT + 0.012, 0.022, accentMaterial));

      // Symmetrical branching stag antlers sweeping upward along ±X toward the tip
      for (const sign of [-1, 1]) {
        const mainBeam = new CatmullRomCurve3([
          new Vector3(sign * 0.31, 0.22, 0),
          new Vector3(sign * 0.56, 0.44, 0.03),
          new Vector3(sign * 0.68, 0.78, -0.02),
          new Vector3(sign * 0.54, 1.08, 0.03),
        ]);
        const beamRadius = (t: number) => 0.064 * (1 - t * 0.78);
        group.add(new Mesh(createVariableTube(mainBeam, 28, 10, beamRadius), shellMaterial));

        // Lower brow tine starting cleanly from mainBeam centerline
        const pBrow = mainBeam.getPointAt(0.32);
        const browTine = new CatmullRomCurve3([
          pBrow,
          new Vector3(sign * 0.64, 0.48, 0.18),
          new Vector3(sign * 0.66, 0.64, 0.25),
        ]);
        group.add(
          new Mesh(createVariableTube(browTine, 14, 8, (t) => beamRadius(0.32) * (1 - t * 0.82)), shellMaterial),
        );

        // Upper bez tine starting cleanly from mainBeam centerline
        const pBez = mainBeam.getPointAt(0.64);
        const bezTine = new CatmullRomCurve3([
          pBez,
          new Vector3(sign * 0.82, 0.86, -0.08),
          new Vector3(sign * 0.86, 1.02, -0.12),
        ]);
        group.add(
          new Mesh(createVariableTube(bezTine, 14, 8, (t) => beamRadius(0.64) * (1 - t * 0.84)), shellMaterial),
        );
      }

      // Front/back heart-amber gems in collar bezels
      for (const zSign of [-1, 1]) {
        const gem = new Mesh(new SphereGeometry(0.088, 14, 12), coreMaterial);
        gem.scale.set(0.9, 1.2, 0.65);
        gem.position.set(0, 0.44, zSign * 0.35);
        group.add(gem);
      }
      return { group, length };
    }

    case 'phoenix-plumes': {
      const length = 1.22;
      const group = new Group();
      addJointSleeve(
        group,
        length,
        [
          [0.22, 0.34],
          [0.54, 0.29],
          [0.84, 0.25],
        ],
        shellMaterial,
      );
      group.add(createBevelCollar(0.08, R_HJ + 0.012, 0.025, accentMaterial));

      // 2 staggered rings of overlapping swept avian feathers rising in a flared ruff
      const tiers = [
        { count: 8, offset: 0, y0: 0.14, y1: 0.92, r0: 0.31, r1: 0.62, width: 0.105 },
        { count: 8, offset: Math.PI / 8, y0: 0.38, y1: 1.18, r0: 0.28, r1: 0.46, width: 0.09 },
      ];
      for (let tierIdx = 0; tierIdx < tiers.length; tierIdx++) {
        const tier = tiers[tierIdx];
        for (let i = 0; i < tier.count; i++) {
          const a = (i / tier.count) * Math.PI * 2 + tier.offset;
          const cosA = Math.cos(a);
          const sinA = Math.sin(a);
          const curve = new CatmullRomCurve3([
            new Vector3(cosA * tier.r0, tier.y0, sinA * tier.r0),
            new Vector3(cosA * (tier.r0 + tier.r1) * 0.56, (tier.y0 + tier.y1) * 0.52, sinA * (tier.r0 + tier.r1) * 0.56),
            new Vector3(cosA * tier.r1, tier.y1, sinA * tier.r1),
          ]);
          group.add(
            new Mesh(
              createSculptedLeafOrPetal(
                curve,
                16,
                (t) => 0.022 + Math.sin(Math.pow(t, 0.72) * Math.PI) * tier.width,
                (t) => 0.012 + Math.sin(t * Math.PI) * 0.014,
                10,
              ),
              shellMaterial,
            ),
          );

          // Central quill rib
          group.add(
            new Mesh(createVariableTube(curve, 12, 6, (t) => 0.016 * (1 - t * 0.65)), accentMaterial),
          );

          // Glowing ember tips on outer tier
          if (tierIdx === 0) {
            const ember = new Mesh(new OctahedronGeometry(0.032, 0), coreMaterial);
            ember.position.set(cosA * tier.r1, tier.y1, sinA * tier.r1);
            group.add(ember);
          }
        }
      }
      return { group, length };
    }

    case 'coral-reef': {
      const length = 1.2;
      const group = new Group();
      addJointSleeve(
        group,
        length,
        [
          [0.24, 0.34],
          [0.58, 0.29],
          [0.86, 0.25],
        ],
        shellMaterial,
      );
      group.add(createBevelCollar(0.07, R_HJ + 0.01, 0.022, accentMaterial));

      // 6 organic branching sea-fan coral fronds encircling the collar
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const cosA = Math.cos(a);
        const sinA = Math.sin(a);
        const sideCos = Math.cos(a + Math.PI / 2);
        const sideSin = Math.sin(a + Math.PI / 2);

        const trunk = new CatmullRomCurve3([
          new Vector3(cosA * 0.3, 0.14, sinA * 0.3),
          new Vector3(cosA * 0.48, 0.5, sinA * 0.48),
          new Vector3(cosA * 0.56, 0.86, sinA * 0.56),
          new Vector3(cosA * 0.46, 1.12, sinA * 0.46),
        ]);
        const trunkRad = (t: number) => 0.052 * (1 - t * 0.5);
        group.add(new Mesh(createVariableTube(trunk, 20, 9, trunkRad), shellMaterial));

        // Rounded organic polyp tip cap on trunk
        const trunkTip = new Mesh(new SphereGeometry(trunkRad(1) * 1.05, 10, 8), shellMaterial);
        trunkTip.position.copy(trunk.getPointAt(1));
        group.add(trunkTip);

        // Two organic side forks springing seamlessly from the trunk centerline
        for (const sSign of [-1, 1]) {
          const uRoot = sSign > 0 ? 0.38 : 0.58;
          const pRoot = trunk.getPointAt(uRoot);
          const forkMid = pRoot
            .clone()
            .add(new Vector3(cosA * 0.06 + sideCos * sSign * 0.13, 0.16, sinA * 0.06 + sideSin * sSign * 0.13));
          const forkEnd = pRoot
            .clone()
            .add(new Vector3(sideCos * sSign * 0.19, 0.32, sideSin * sSign * 0.19));
          const fork = new CatmullRomCurve3([pRoot, forkMid, forkEnd]);
          const forkRad = (t: number) => trunkRad(uRoot) * 0.85 * (1 - t * 0.45);
          group.add(new Mesh(createVariableTube(fork, 12, 8, forkRad), shellMaterial));

          const forkCap = new Mesh(new SphereGeometry(forkRad(1) * 1.05, 10, 8), shellMaterial);
          forkCap.position.copy(forkEnd);
          group.add(forkCap);
        }

        // Bioluminescent pearl cradled cleanly on the outer face of the coral trunk
        const pearlAnchor = trunk.getPointAt(0.48);
        const pearl = new Mesh(new SphereGeometry(0.044, 12, 10), coreMaterial);
        pearl.position.set(pearlAnchor.x + cosA * 0.042, pearlAnchor.y, pearlAnchor.z + sinA * 0.042);
        group.add(pearl);
      }
      return { group, length };
    }

    case 'spiderweb-collar': {
      const length = 1.25;
      const group = new Group();
      addOpenJointCaps(group, length, 0.22, 0.28, shellMaterial, accentMaterial);

      const numStruts = 6;
      const midY = length * 0.5;
      const bowR = 0.48;

      // 6 arched frame struts physically bridging lower cap to upper cap
      for (let i = 0; i < numStruts; i++) {
        const a = (i / numStruts) * Math.PI * 2;
        const cosA = Math.cos(a);
        const sinA = Math.sin(a);
        addSolidStrut(
          group,
          [
            new Vector3(cosA * 0.28, 0.16, sinA * 0.28),
            new Vector3(cosA * bowR, midY, sinA * bowR),
            new Vector3(cosA * 0.26, length - 0.16, sinA * 0.26),
          ],
          () => 0.034,
          shellMaterial,
          18,
          8,
        );
      }

      // 3 concentric scalloped silken web rings spanning between the 6 struts
      for (const frac of [0.3, 0.5, 0.7]) {
        const yRing = length * frac;
        const baseR = 0.27 + Math.sin(frac * Math.PI) * (bowR - 0.27);
        for (let i = 0; i < numStruts; i++) {
          const a0 = (i / numStruts) * Math.PI * 2;
          const a1 = ((i + 1) / numStruts) * Math.PI * 2;
          const aMid = (a0 + a1) * 0.5;
          const sag = 0.06;
          const p0 = new Vector3(Math.cos(a0) * baseR, yRing, Math.sin(a0) * baseR);
          const pMid = new Vector3(Math.cos(aMid) * (baseR - sag), yRing - 0.03, Math.sin(aMid) * (baseR - sag));
          const p1 = new Vector3(Math.cos(a1) * baseR, yRing, Math.sin(a1) * baseR);
          group.add(
            new Mesh(createVariableTube(new CatmullRomCurve3([p0, pMid, p1]), 10, 6, () => 0.015), accentMaterial),
          );
        }
      }

      // Front & back radial spiderweb hubs anchored to adjacent struts with dewdrop gem
      for (const zSign of [-1, 1]) {
        const hubPos = new Vector3(0, midY, zSign * (bowR - 0.04));
        const aLeft = zSign > 0 ? Math.PI / 3 : (4 * Math.PI) / 3;
        const aRight = zSign > 0 ? (2 * Math.PI) / 3 : (5 * Math.PI) / 3;
        const spokeTargets = [
          new Vector3(0, 0.18, zSign * 0.28),
          new Vector3(0, length - 0.18, zSign * 0.26),
          new Vector3(Math.cos(aLeft) * bowR, midY, Math.sin(aLeft) * bowR),
          new Vector3(Math.cos(aRight) * bowR, midY, Math.sin(aRight) * bowR),
        ];
        for (const tgt of spokeTargets) {
          group.add(
            new Mesh(createBladeTube(new CatmullRomCurve3([hubPos, tgt]), 6, () => 0.013, () => 0.013), accentMaterial),
          );
        }
        const dew = new Mesh(new OctahedronGeometry(0.068, 0), coreMaterial);
        dew.position.copy(hubPos);
        group.add(dew);
      }

      return { group, length };
    }

    default:
      return null;
  }
}
