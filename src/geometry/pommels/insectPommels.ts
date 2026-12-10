import {
  CatmullRomCurve3,
  ConeGeometry,
  Group,
  Mesh,
  SphereGeometry,
  Vector3,
} from 'three/webgpu';
import {
  type BuiltPart,
  createBevelCollar,
  createBladeTube,
  createSculptedLeafOrPetal,
  createVariableTube,
  type PartBuildContext,
} from '../geometryUtils';
import {
  addEllipsoid,
  addMatingCollar,
  createSplineExtrudeMesh,
  createTaperedTube,
} from './pommelHelpers';

export function buildInsectPommel(variantId: string, ctx: PartBuildContext): BuiltPart | null {
  const { shellMaterial, accentMaterial, coreMaterial } = ctx;

  switch (variantId) {
    case 'scarab-beetle': {
      const length = 1.55;
      const group = new Group();
      addMatingCollar(group, length, 0.42, 0.25, shellMaterial, accentMaterial, 0.28);

      // Domed scarab elytra & thorax facing +Z, head pointing toward -Y
      addEllipsoid(group, 0.3, 0.36, 0.21, 0, 0.86, 0.02, shellMaterial);
      // Pronotum shield
      addEllipsoid(group, 0.26, 0.19, 0.18, 0, 0.56, 0.02, shellMaterial);
      // Head & horned clypeus
      addEllipsoid(group, 0.16, 0.13, 0.13, 0, 0.38, 0.02, accentMaterial);

      // Accent dorsal wing-case seam + pronotum collar ridge
      const seamCurve = new CatmullRomCurve3([
        new Vector3(0, 0.68, 0.2),
        new Vector3(0, 0.88, 0.235),
        new Vector3(0, 1.14, 0.17),
      ]);
      group.add(new Mesh(createVariableTube(seamCurve, 12, 6, () => 0.018), accentMaterial));

      const sutureCurve = new CatmullRomCurve3([
        new Vector3(-0.24, 0.66, 0.06),
        new Vector3(0, 0.67, 0.21),
        new Vector3(0.24, 0.66, 0.06),
      ]);
      group.add(new Mesh(createVariableTube(sutureCurve, 12, 6, () => 0.02), accentMaterial));

      // Glowing solar orb clasped by curved scarab forelegs at y = 0.16
      const solarOrb = new Mesh(new SphereGeometry(0.145, 18, 14), coreMaterial);
      solarOrb.position.set(0, 0.16, 0.04);
      solarOrb.userData.coreAnim = 'pulse';
      group.add(solarOrb);

      // Forelegs cradling the solar orb
      for (const sign of [-1, 1]) {
        const foreLeg = createTaperedTube(
          [
            new Vector3(sign * 0.16, 0.42, 0.04),
            new Vector3(sign * 0.28, 0.28, 0.06),
            new Vector3(sign * 0.15, 0.14, 0.06),
          ],
          12,
          8,
          0.036,
          0.02,
          accentMaterial,
        );
        group.add(foreLeg);

        // Mid & hind tucked jointed beetle legs
        const midLeg = createTaperedTube(
          [
            new Vector3(sign * 0.25, 0.64, 0.02),
            new Vector3(sign * 0.42, 0.60, 0.06),
            new Vector3(sign * 0.35, 0.44, 0.08),
          ],
          10,
          7,
          0.032,
          0.016,
          accentMaterial,
        );
        group.add(midLeg);

        const hindLeg = createTaperedTube(
          [
            new Vector3(sign * 0.27, 0.88, 0.0),
            new Vector3(sign * 0.44, 0.96, 0.04),
            new Vector3(sign * 0.34, 1.12, 0.05),
          ],
          10,
          7,
          0.034,
          0.016,
          accentMaterial,
        );
        group.add(hindLeg);
      }

      return { group, length };
    }

    case 'lunar-moth': {
      const length = 1.6;
      const group = new Group();
      addMatingCollar(group, length, 0.4, 0.22, shellMaterial, accentMaterial, 0.28);

      // Moth body facing -Y (head near y=0.34, thorax y=0.52, abdomen joining collar y=0.66..1.25)
      addEllipsoid(group, 0.085, 0.075, 0.085, 0, 0.34, 0.05, accentMaterial);
      addEllipsoid(group, 0.125, 0.15, 0.125, 0, 0.52, 0.05, shellMaterial);
      addEllipsoid(group, 0.105, 0.29, 0.105, 0, 0.92, 0.03, shellMaterial);

      // Feathered moth antennae & wings symmetric across ±X, head facing -Y
      for (const sign of [-1, 1]) {
        const antCurve = new CatmullRomCurve3([
          new Vector3(sign * 0.04, 0.30, 0.07),
          new Vector3(sign * 0.16, 0.18, 0.12),
          new Vector3(sign * 0.24, 0.24, 0.14),
        ]);
        group.add(
          new Mesh(createBladeTube(antCurve, 10, (t) => 0.032 * (1 - t * 0.7), () => 0.012), accentMaterial),
        );

        // Sweeping luna forewing fanning forward toward -Y
        const forewing = createSplineExtrudeMesh(
          [
            [sign * 0.08, 0.46],
            [sign * 0.36, 0.26],
            [sign * 0.72, 0.34],
            [sign * 0.76, 0.62],
            [sign * 0.44, 0.76],
            [sign * 0.09, 0.68],
          ],
          0.042,
          0.012,
          0.012,
          shellMaterial,
          20,
        );
        forewing.rotation.y = sign * 0.14;
        group.add(forewing);

        // Swallowtail hindwing sweeping back toward +Y clearing the collar cleanly
        const hindwing = createSplineExtrudeMesh(
          [
            [sign * 0.08, 0.70],
            [sign * 0.50, 0.72],
            [sign * 0.58, 1.00],
            [sign * 0.42, 1.28],
            [sign * 0.48, 1.44],
            [sign * 0.28, 1.24],
            [sign * 0.12, 1.00],
          ],
          0.036,
          0.01,
          0.01,
          shellMaterial,
          20,
        );
        hindwing.position.z = -0.025;
        hindwing.rotation.y = sign * 0.1;
        group.add(hindwing);

        // Accent leading-edge wing vein along forward (-Y) forewing edge
        const vein = createTaperedTube(
          [
            new Vector3(sign * 0.09, 0.48, 0.04),
            new Vector3(sign * 0.42, 0.33, 0.09),
            new Vector3(sign * 0.71, 0.40, 0.12),
          ],
          10,
          6,
          0.022,
          0.01,
          accentMaterial,
        );
        group.add(vein);

        // Glowing luna eyespots on forewings & hindwings
        addEllipsoid(group, 0.058, 0.058, 0.034, sign * 0.44, 0.52, 0.08, coreMaterial, 0, sign * 0.14, 0, 12, 10);
        addEllipsoid(group, 0.042, 0.042, 0.03, sign * 0.36, 0.92, 0.04, coreMaterial, 0, sign * 0.1, 0, 10, 8);
      }

      return { group, length };
    }

    case 'honeybee-finial': {
      const length = 1.5;
      const group = new Group();
      addMatingCollar(group, length, 0.4, 0.24, shellMaterial, accentMaterial, 0.26);

      // Head facing -Y (y=0.25), thorax (y=0.46), striped abdomen joining collar (y=0.56..1.16)
      addEllipsoid(group, 0.13, 0.11, 0.12, 0, 0.25, 0.03, shellMaterial);
      addEllipsoid(group, 0.18, 0.17, 0.17, 0, 0.46, 0.04, shellMaterial);
      addEllipsoid(group, 0.22, 0.31, 0.20, 0, 0.87, 0.02, shellMaterial);

      // 4 crisp raised honey-stripe rings wrapping the abdomen
      for (let i = 0; i < 4; i++) {
        const yRing = 0.68 + i * 0.115;
        const rFactor = Math.sin(((yRing - 0.56) / 0.62) * Math.PI);
        const ring = createBevelCollar(yRing, 0.1 + rFactor * 0.125, 0.02, accentMaterial, 8, 22);
        ring.position.z = 0.02;
        group.add(ring);
      }

      // Compound eyes, forward antennae (-Y), and 4 swept veined wings
      for (const sign of [-1, 1]) {
        addEllipsoid(group, 0.045, 0.06, 0.055, sign * 0.11, 0.23, 0.06, accentMaterial);
        const ant = createTaperedTube(
          [
            new Vector3(sign * 0.04, 0.17, 0.06),
            new Vector3(sign * 0.12, 0.08, 0.11),
            new Vector3(sign * 0.18, 0.13, 0.15),
          ],
          8,
          6,
          0.016,
          0.008,
          accentMaterial,
        );
        group.add(ant);

        // Forewing sweeping back toward +Y
        const forewing = new CatmullRomCurve3([
          new Vector3(sign * 0.12, 0.46, 0.14),
          new Vector3(sign * 0.45, 0.66, 0.2),
          new Vector3(sign * 0.68, 0.98, 0.18),
        ]);
        group.add(
          new Mesh(
            createSculptedLeafOrPetal(
              forewing,
              14,
              (t) => 0.13 * Math.sin(Math.pow(t, 0.65) * Math.PI * 0.92 + 0.15),
              (t) => 0.016 * (1 - t * 0.5),
              10,
            ),
            shellMaterial,
          ),
        );
        group.add(
          new Mesh(createVariableTube(forewing, 10, 6, (t) => 0.015 * (1 - t * 0.6)), accentMaterial),
        );

        // Hindwing tucked just behind forewing
        const hindwing = new CatmullRomCurve3([
          new Vector3(sign * 0.1, 0.56, 0.10),
          new Vector3(sign * 0.36, 0.78, 0.14),
          new Vector3(sign * 0.52, 1.06, 0.11),
        ]);
        group.add(
          new Mesh(
            createSculptedLeafOrPetal(
              hindwing,
              12,
              (t) => 0.095 * Math.sin(Math.pow(t, 0.65) * Math.PI * 0.9 + 0.15),
              (t) => 0.014 * (1 - t * 0.5),
              8,
            ),
            shellMaterial,
          ),
        );
      }

      return { group, length };
    }

    case 'dragonfly-crest': {
      const length = 1.65;
      const group = new Group();
      addMatingCollar(group, length, 0.4, 0.2, shellMaterial, accentMaterial, 0.25);

      // Head + compound eyes facing -Y (y=0.20), thorax (y=0.40), slender segmented tail joining collar (y=0.50..1.32)
      addEllipsoid(group, 0.12, 0.1, 0.11, 0, 0.20, 0.03, shellMaterial);
      addEllipsoid(group, 0.15, 0.16, 0.15, 0, 0.40, 0.04, shellMaterial);

      // Slender 6-segment tail extending cleanly back into collar at y = 1.32
      const tailCurve = new CatmullRomCurve3([
        new Vector3(0, 0.50, 0.03),
        new Vector3(0, 0.90, 0.02),
        new Vector3(0, 1.32, 0.01),
      ]);
      group.add(
        new Mesh(
          createVariableTube(tailCurve, 24, 10, (t) => {
            const seg = 1 + 0.16 * Math.abs(Math.sin(t * Math.PI * 6));
            return (0.05 + t * 0.045) * seg;
          }),
          shellMaterial,
        ),
      );

      // Accent segment rings along tail
      for (let i = 1; i <= 5; i++) {
        const ySeg = 0.56 + i * 0.125;
        const rSeg = 0.056 + (i / 6) * 0.035;
        const ring = createBevelCollar(ySeg, rSeg, 0.012, accentMaterial, 6, 16);
        ring.position.z = 0.02;
        group.add(ring);
      }

      // Bulbous compound eyes + 4 long slender dragonfly wings
      for (const sign of [-1, 1]) {
        addEllipsoid(group, 0.065, 0.072, 0.065, sign * 0.1, 0.19, 0.06, coreMaterial, 0, 0, 0, 12, 10);

        const wingPairs = [
          { y0: 0.35, y1: 0.27, span: 0.82, width: 0.11, z0: 0.1, z1: 0.15 },
          { y0: 0.47, y1: 0.59, span: 0.76, width: 0.105, z0: 0.08, z1: 0.10 },
        ];
        for (const wp of wingPairs) {
          const wingCurve = new CatmullRomCurve3([
            new Vector3(sign * 0.1, wp.y0, wp.z0),
            new Vector3(sign * (wp.span * 0.52), (wp.y0 + wp.y1) * 0.5 - 0.03, (wp.z0 + wp.z1) * 0.5 + 0.02),
            new Vector3(sign * wp.span, wp.y1, wp.z1),
          ]);
          group.add(
            new Mesh(
              createSculptedLeafOrPetal(
                wingCurve,
                16,
                (t) => wp.width * Math.sin(Math.pow(t, 0.7) * Math.PI * 0.92 + 0.15),
                (t) => 0.014 * (1 - t * 0.45),
                8,
              ),
              shellMaterial,
            ),
          );
          // Leading-edge accent vein
          group.add(
            new Mesh(createVariableTube(wingCurve, 12, 6, (t) => 0.018 * (1 - t * 0.6)), accentMaterial),
          );
        }
      }

      return { group, length };
    }

    case 'monarch-butterfly': {
      const length = 1.5;
      const group = new Group();
      addMatingCollar(group, length, 0.4, 0.21, shellMaterial, accentMaterial, 0.26);

      // Slender butterfly body facing -Y (head y=0.32, thorax y=0.46, abdomen y=0.78..1.16)
      addEllipsoid(group, 0.07, 0.065, 0.07, 0, 0.32, 0.04, accentMaterial);
      addEllipsoid(group, 0.09, 0.12, 0.09, 0, 0.46, 0.04, shellMaterial);
      addEllipsoid(group, 0.08, 0.26, 0.08, 0, 0.80, 0.03, shellMaterial);

      for (const sign of [-1, 1]) {
        // Clubbed butterfly antennae extending forward (-Y)
        const ant = createTaperedTube(
          [
            new Vector3(sign * 0.03, 0.28, 0.05),
            new Vector3(sign * 0.11, 0.12, 0.1),
            new Vector3(sign * 0.16, 0.05, 0.13),
          ],
          10,
          6,
          0.014,
          0.01,
          accentMaterial,
        );
        group.add(ant);
        addEllipsoid(group, 0.025, 0.025, 0.025, sign * 0.17, 0.05, 0.13, accentMaterial, 0, 0, 0, 8, 8);

        // Broad scalloped upper forewing sweeping forward (-Y)
        const upperWing = createSplineExtrudeMesh(
          [
            [sign * 0.06, 0.42],
            [sign * 0.44, 0.20],
            [sign * 0.78, 0.34],
            [sign * 0.74, 0.66],
            [sign * 0.36, 0.74],
            [sign * 0.07, 0.62],
          ],
          0.04,
          0.012,
          0.012,
          shellMaterial,
          20,
        );
        upperWing.rotation.y = sign * 0.16;
        group.add(upperWing);

        // Rounded lower hindwing sweeping back toward collar (+Y)
        const lowerWing = createSplineExtrudeMesh(
          [
            [sign * 0.06, 0.64],
            [sign * 0.48, 0.70],
            [sign * 0.56, 1.00],
            [sign * 0.34, 1.26],
            [sign * 0.12, 1.10],
            [sign * 0.07, 0.86],
          ],
          0.036,
          0.01,
          0.01,
          shellMaterial,
          20,
        );
        lowerWing.position.z = -0.02;
        lowerWing.rotation.y = sign * 0.12;
        group.add(lowerWing);

        // Sculpted monarch wing veins in accentMaterial
        const veins: Array<[number, number, number]> = [
          [0.68, 0.38, 0.14],
          [0.66, 0.56, 0.13],
          [0.48, 0.96, 0.08],
          [0.32, 1.16, 0.05],
        ];
        for (const [vx, vy, vz] of veins) {
          const vCurve = new CatmullRomCurve3([
            new Vector3(sign * 0.08, vy < 0.7 ? 0.50 : 0.76, 0.04),
            new Vector3(sign * vx * 0.55, vy * 0.95, vz * 0.7),
            new Vector3(sign * vx, vy, vz),
          ]);
          group.add(
            new Mesh(createVariableTube(vCurve, 8, 6, (t) => 0.018 * (1 - t * 0.5)), accentMaterial),
          );
        }
      }

      return { group, length };
    }

    case 'widow-spider':
    default: {
      if (variantId !== 'widow-spider') return null;
      const length = 1.55;
      const group = new Group();
      addMatingCollar(group, length, 0.38, 0.22, shellMaterial, accentMaterial, 0.28);

      // Cephalothorax facing -Y (y=0.36), bulbous abdomen joining collar (y=0.86)
      addEllipsoid(group, 0.17, 0.16, 0.15, 0, 0.36, 0.03, shellMaterial);
      addEllipsoid(group, 0.31, 0.37, 0.28, 0, 0.86, 0.03, shellMaterial);

      // Iconic glowing hourglass emblem on +Z dorsal face of abdomen
      const topTri = new Mesh(new ConeGeometry(0.085, 0.13, 4), coreMaterial);
      topTri.rotation.x = Math.PI;
      topTri.rotation.y = Math.PI / 4;
      topTri.scale.set(1, 1, 0.35);
      topTri.position.set(0, 0.93, 0.31);
      group.add(topTri);

      const botTri = new Mesh(new ConeGeometry(0.085, 0.13, 4), coreMaterial);
      botTri.rotation.y = Math.PI / 4;
      botTri.scale.set(1, 1, 0.35);
      botTri.position.set(0, 0.79, 0.31);
      group.add(botTri);

      // 8 multi-segmented articulated spider legs (4 pairs symmetric across ±X, facing -Y)
      const legConfigs = [
        // Front pair curving forward toward -Y
        { yRoot: 0.28, xKnee: 0.38, yKnee: 0.12, zKnee: 0.18, xTip: 0.26, yTip: 0.04, zTip: 0.06 },
        // Second pair arching wide & forward
        { yRoot: 0.33, xKnee: 0.52, yKnee: 0.30, zKnee: 0.22, xTip: 0.48, yTip: 0.58, zTip: 0.04 },
        // Third pair sweeping mid-abdomen
        { yRoot: 0.40, xKnee: 0.56, yKnee: 0.58, zKnee: 0.22, xTip: 0.48, yTip: 0.94, zTip: 0.03 },
        // Rear pair hugging back toward collar
        { yRoot: 0.47, xKnee: 0.48, yKnee: 0.88, zKnee: 0.2, xTip: 0.32, yTip: 1.24, zTip: 0.03 },
      ];

      for (const sign of [-1, 1]) {
        // Fangs / chelicerae pointing outward toward -Y
        const fang = new Mesh(new ConeGeometry(0.022, 0.08, 6), accentMaterial);
        fang.rotation.x = Math.PI;
        fang.position.set(sign * 0.055, 0.21, 0.07);
        group.add(fang);

        for (const leg of legConfigs) {
          const legCurve = new CatmullRomCurve3([
            new Vector3(sign * 0.13, leg.yRoot, 0.04),
            new Vector3(sign * leg.xKnee, leg.yKnee, leg.zKnee),
            new Vector3(sign * leg.xTip, leg.yTip, leg.zTip),
          ]);
          group.add(
            new Mesh(
              createVariableTube(legCurve, 16, 8, (t) => 0.034 * (1 - t * 0.62)),
              accentMaterial,
            ),
          );
          // Knuckle joint bead
          const jointBead = new Mesh(new SphereGeometry(0.038, 8, 8), shellMaterial);
          jointBead.position.set(sign * leg.xKnee, leg.yKnee, leg.zKnee);
          group.add(jointBead);
        }
      }

      return { group, length };
    }
  }
}
