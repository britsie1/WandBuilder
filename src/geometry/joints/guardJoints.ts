import {
  CatmullRomCurve3,
  CylinderGeometry,
  Group,
  Mesh,
  OctahedronGeometry,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three/webgpu';
import {
  type BuiltPart,
  createBevelCollar,
  createBladeTube,
  createFacetedShaft,
  createSculptedLeafOrPetal,
  createVariableTube,
  type PartBuildContext,
  R_HJ,
  R_JT,
} from '../geometryUtils';
import {
  addJointSleeve,
  addSolidStrut,
  createFlatExtrudeMesh,
  createSplineExtrudeMesh,
} from './jointHelpers';

export function buildGuardJoint(variantId: string, ctx: PartBuildContext): BuiltPart | null {
  const { shellMaterial, accentMaterial, coreMaterial } = ctx;

  switch (variantId) {
    case 'crescent-guard': {
      const length = 1.12;
      const group = new Group();
      addJointSleeve(
        group,
        length,
        [
          [0.24, 0.36],
          [0.52, 0.33],
          [0.8, 0.27],
        ],
        shellMaterial,
      );
      group.add(createBevelCollar(0.08, R_HJ + 0.012, 0.026, accentMaterial));
      group.add(createBevelCollar(length - 0.08, R_JT + 0.012, 0.022, accentMaterial));

      // Wide upturned lunar crescent sweeping along ±X toward the tip
      const moonCurve = new CatmullRomCurve3([
        new Vector3(-0.76, 1.02, 0),
        new Vector3(-0.88, 0.66, 0),
        new Vector3(-0.46, 0.36, 0),
        new Vector3(0, 0.28, 0),
        new Vector3(0.46, 0.36, 0),
        new Vector3(0.88, 0.66, 0),
        new Vector3(0.76, 1.02, 0),
      ]);
      group.add(
        new Mesh(
          createVariableTube(moonCurve, 48, 14, (t) => {
            const bell = Math.sin(t * Math.PI);
            return 0.015 + Math.pow(bell, 0.72) * 0.135;
          }),
          shellMaterial,
        ),
      );

      // Crescent inner accent rim arch hugging the inner belly of moonCurve
      const innerRimPts: Vector3[] = [];
      const rimTarget = new Vector3(0, 0.72, 0);
      for (let i = 1; i <= 15; i++) {
        const t = i / 16;
        const p = moonCurve.getPointAt(t);
        const tubeR = 0.015 + Math.pow(Math.sin(t * Math.PI), 0.72) * 0.135;
        const inward = rimTarget.clone().sub(p).normalize();
        innerRimPts.push(p.addScaledVector(inward, tubeR * 0.74));
      }
      const innerRim = new CatmullRomCurve3(innerRimPts);
      group.add(
        new Mesh(
          createVariableTube(innerRim, 32, 8, (t) => 0.012 + Math.sin(t * Math.PI) * 0.018),
          accentMaterial,
        ),
      );

      // Front & back star-gems seated in diamond bezels at ±Z
      for (const zSign of [-1, 1]) {
        const bezel = new Mesh(new TorusGeometry(0.115, 0.024, 10, 20), accentMaterial);
        bezel.position.set(0, 0.42, zSign * 0.34);
        group.add(bezel);

        const gem = new Mesh(new OctahedronGeometry(0.095, 0), coreMaterial);
        gem.scale.set(0.95, 1.25, 0.65);
        gem.position.set(0, 0.42, zSign * 0.35);
        group.add(gem);
      }

      return { group, length };
    }

    case 'dragon-wing-guard': {
      const length = 1.15;
      const group = new Group();
      addJointSleeve(
        group,
        length,
        [
          [0.25, 0.37],
          [0.6, 0.34],
          [0.84, 0.27],
        ],
        shellMaterial,
      );
      group.add(createBevelCollar(0.08, R_HJ + 0.012, 0.024, accentMaterial));
      group.add(createBevelCollar(length - 0.07, R_JT + 0.01, 0.022, accentMaterial));

      // Symmetrical drake-wing quillons along ±X with cohesive scalloped wing membranes
      for (const sign of [-1, 1]) {
        // Continuous sculpted wing membrane with 3 scalloped bat/dragon trailing arches
        const membrane = createSplineExtrudeMesh(
          [
            [sign * 0.28, 0.48],
            [sign * 0.56, 0.72],
            [sign * 0.82, 0.90],
            [sign * 1.12, 0.74],
            [sign * 1.02, 0.50],
            [sign * 0.86, 0.44],
            [sign * 0.82, 0.31],
            [sign * 0.64, 0.33],
            [sign * 0.58, 0.22],
            [sign * 0.42, 0.28],
            [sign * 0.30, 0.26],
          ],
          0.036,
          0.01,
          0.01,
          shellMaterial,
          24,
        );
        group.add(membrane);

        // Smooth thick leading wing-arm bone framing the upper membrane edge
        const armCurve = new CatmullRomCurve3([
          new Vector3(sign * 0.27, 0.47, 0),
          new Vector3(sign * 0.56, 0.72, 0.02),
          new Vector3(sign * 0.82, 0.90, 0),
          new Vector3(sign * 1.12, 0.74, -0.02),
        ]);
        group.add(
          new Mesh(
            createVariableTube(armCurve, 28, 12, (t) => 0.068 * (1 - t * 0.62)),
            shellMaterial,
          ),
        );

        // Rounded elbow joint boss + compact wing-thumb claw
        const elbow = new Mesh(new SphereGeometry(0.062, 12, 10), accentMaterial);
        elbow.position.set(sign * 0.81, 0.89, 0);
        group.add(elbow);

        const thumbCurve = new CatmullRomCurve3([
          new Vector3(sign * 0.81, 0.89, 0),
          new Vector3(sign * 0.86, 1.02, 0.015),
          new Vector3(sign * 0.78, 1.09, 0.015),
        ]);
        group.add(
          new Mesh(createVariableTube(thumbCurve, 12, 8, (t) => 0.032 * (1 - t * 0.85)), accentMaterial),
        );

        // 3 smooth cylindrical wing finger ribs embedded cleanly into the membrane
        const fingerEnds = [
          new Vector3(sign * 1.02, 0.50, 0),
          new Vector3(sign * 0.82, 0.31, 0),
          new Vector3(sign * 0.58, 0.22, 0),
        ];
        const fingerRoots = [
          new Vector3(sign * 0.81, 0.88, 0),
          new Vector3(sign * 0.68, 0.78, 0),
          new Vector3(sign * 0.46, 0.62, 0),
        ];
        for (let f = 0; f < 3; f++) {
          const ribCurve = new CatmullRomCurve3([
            fingerRoots[f],
            fingerRoots[f].clone().lerp(fingerEnds[f], 0.52).add(new Vector3(sign * 0.02, 0.04, 0)),
            fingerEnds[f],
          ]);
          group.add(
            new Mesh(
              createVariableTube(ribCurve, 14, 8, (t) => 0.026 * (1 - t * 0.55)),
              accentMaterial,
            ),
          );
        }
      }

      // Front/back draconic crest gems
      for (const zSign of [-1, 1]) {
        const gem = new Mesh(new OctahedronGeometry(0.1, 0), coreMaterial);
        gem.scale.set(0.85, 1.3, 0.6);
        gem.position.set(0, 0.48, zSign * 0.36);
        group.add(gem);
      }
      return { group, length };
    }

    case 'basket-hilt': {
      const length = 1.22;
      const group = new Group();
      addJointSleeve(
        group,
        length,
        [
          [0.18, 0.34],
          [0.5, 0.28],
          [0.82, 0.26],
        ],
        shellMaterial,
      );

      // Lower and upper guard rings framing the basket cage
      group.add(createBevelCollar(0.12, 0.42, 0.036, shellMaterial));
      group.add(createBevelCollar(length - 0.12, 0.36, 0.034, shellMaterial));
      group.add(createBevelCollar(0.12, 0.44, 0.018, accentMaterial));
      group.add(createBevelCollar(length - 0.12, 0.38, 0.018, accentMaterial));

      // 6 outward-bowed longitudinal basket bars + diagonal swept X-guards
      const bars = 6;
      for (let i = 0; i < bars; i++) {
        const ang = (i / bars) * Math.PI * 2;
        const cosA = Math.cos(ang);
        const sinA = Math.sin(ang);
        addSolidStrut(
          group,
          [
            new Vector3(cosA * 0.4, 0.12, sinA * 0.4),
            new Vector3(cosA * 0.64, length * 0.48, sinA * 0.64),
            new Vector3(cosA * 0.35, length - 0.12, sinA * 0.35),
          ],
          (t) => 0.034 + Math.sin(t * Math.PI) * 0.012,
          shellMaterial,
          20,
          10,
        );

        // Interlocking diagonal S-bar connecting adjacent bays
        const nextAng = ang + (Math.PI * 2) / bars;
        const midAng = (ang + nextAng) * 0.5;
        const diagCurve = new CatmullRomCurve3([
          new Vector3(cosA * 0.41, 0.14, sinA * 0.41),
          new Vector3(Math.cos(midAng) * 0.61, length * 0.5, Math.sin(midAng) * 0.61),
          new Vector3(Math.cos(nextAng) * 0.36, length - 0.14, Math.sin(nextAng) * 0.36),
        ]);
        group.add(
          new Mesh(createBladeTube(diagCurve, 18, () => 0.026, () => 0.016), accentMaterial),
        );

        // Equatorial stud bead on each main bar
        const stud = new Mesh(new SphereGeometry(0.042, 10, 8), accentMaterial);
        stud.position.set(cosA * 0.64, length * 0.48, sinA * 0.64);
        group.add(stud);
      }
      return { group, length };
    }

    case 'tsuba-disc': {
      const length = 1.02;
      const group = new Group();

      // Lower seppa washer + core sleeve
      addJointSleeve(
        group,
        length,
        [
          [0.24, 0.35],
          [0.44, 0.38],
          [0.64, 0.31],
          [0.86, 0.26],
        ],
        shellMaterial,
      );

      // Pierced circular tsuba medallion disc with 4 symmetric cutout apertures
      const discPts: Array<[number, number]> = [];
      const outerSegs = 36;
      const discR = 0.72;
      for (let i = 0; i < outerSegs; i++) {
        const a = (i / outerSegs) * Math.PI * 2;
        const lobe = 1 + 0.04 * Math.cos(a * 4); // subtle 4-lobed mokko-gata contour
        discPts.push([Math.cos(a) * discR * lobe, Math.sin(a) * discR * lobe]);
      }
      const holes: Array<Array<[number, number]>> = [];
      for (let h = 0; h < 4; h++) {
        const baseA = (h / 4) * Math.PI * 2 + Math.PI / 4;
        const holePts: Array<[number, number]> = [];
        const hSegs = 12;
        for (let j = 0; j < hSegs; j++) {
          const u = (j / hSegs) * Math.PI * 2;
          // Curved kidney/petal window
          const rr = 0.51 + Math.cos(u) * 0.085;
          const aa = baseA + Math.sin(u) * 0.24;
          holePts.push([Math.cos(aa) * rr, Math.sin(aa) * rr]);
        }
        holes.push(holePts);
      }
      const tsubaDisc = createFlatExtrudeMesh(discPts, 0.09, 0.018, 0.018, shellMaterial, 12, holes);
      tsubaDisc.rotation.x = Math.PI / 2;
      tsubaDisc.position.y = 0.44;
      group.add(tsubaDisc);

      // Raised 4-lobed mokko-gata rim matching the exact tsuba disc contour
      const rimPts: Vector3[] = [];
      for (let i = 0; i < outerSegs; i++) {
        const a = (i / outerSegs) * Math.PI * 2;
        const lobe = 1 + 0.04 * Math.cos(a * 4);
        const rr = (discR + 0.015) * lobe;
        // Note: tsubaDisc has rotation.x = +PI/2 so shape (x, y) maps to (x, 0, y)
        rimPts.push(new Vector3(Math.cos(a) * rr, 0.44, Math.sin(a) * rr));
      }
      group.add(
        new Mesh(
          createVariableTube(new CatmullRomCurve3(rimPts, true), 48, 10, () => 0.034, false),
          accentMaterial,
        ),
      );
      group.add(createBevelCollar(0.35, 0.38, 0.025, accentMaterial));
      group.add(createBevelCollar(0.53, 0.36, 0.024, accentMaterial));

      // Upper faceted habaki collar tapering cleanly to R_JT
      const habaki = new Mesh(
        createFacetedShaft(0.34, 8, 6, (t) => 0.31 * (1 - t) + R_JT * t),
        shellMaterial,
      );
      habaki.position.y = 0.62;
      group.add(habaki);
      return { group, length };
    }

    case 'shield-crest': {
      const length = 1.15;
      const group = new Group();
      addJointSleeve(
        group,
        length,
        [
          [0.2, 0.37],
          [0.5, 0.36],
          [0.82, 0.27],
        ],
        shellMaterial,
      );
      group.add(createBevelCollar(0.1, R_HJ + 0.018, 0.026, accentMaterial));
      group.add(createBevelCollar(length - 0.1, R_JT + 0.016, 0.024, accentMaterial));

      // Side riveted strap bands connecting the front and back shields
      group.add(createBevelCollar(0.48, 0.37, 0.032, accentMaterial));
      group.add(createBevelCollar(0.76, 0.35, 0.028, accentMaterial));

      // Twin embossed heraldic heater shields on +Z and -Z
      const shieldOutline: Array<[number, number]> = [
        [-0.36, 0.48],
        [0.36, 0.48],
        [0.34, 0.12],
        [0.24, -0.2],
        [0, -0.46],
        [-0.24, -0.2],
        [-0.34, 0.12],
      ];
      for (const zSign of [-1, 1]) {
        const shieldGroup = new Group();
        shieldGroup.position.set(0, 0.56, zSign * 0.33);
        if (zSign < 0) shieldGroup.rotation.y = Math.PI;
        group.add(shieldGroup);

        const plate = createFlatExtrudeMesh(shieldOutline, 0.08, 0.022, 0.022, shellMaterial, 12);
        shieldGroup.add(plate);

        // Raised accent crest cross-ribs
        const vRib = new Mesh(new CylinderGeometry(0.022, 0.022, 0.84, 8), accentMaterial);
        vRib.position.set(0, 0.02, 0.052);
        shieldGroup.add(vRib);

        const hRib = new Mesh(new CylinderGeometry(0.022, 0.022, 0.62, 8), accentMaterial);
        hRib.rotation.z = Math.PI / 2;
        hRib.position.set(0, 0.14, 0.052);
        shieldGroup.add(hRib);

        // Glowing heraldic boss gem at center
        const boss = new Mesh(new OctahedronGeometry(0.105, 0), coreMaterial);
        boss.scale.set(0.95, 1.15, 0.6);
        boss.position.set(0, 0.14, 0.075);
        shieldGroup.add(boss);
      }

      return { group, length };
    }

    case 'demon-horns': {
      const length = 1.18;
      const group = new Group();
      addJointSleeve(
        group,
        length,
        [
          [0.25, 0.39],
          [0.55, 0.37],
          [0.85, 0.27],
        ],
        shellMaterial,
      );
      group.add(createBevelCollar(0.1, R_HJ + 0.02, 0.028, accentMaterial));
      group.add(createBevelCollar(length - 0.1, R_JT + 0.015, 0.024, accentMaterial));

      // Twin heavy segmented recurved horns flaring along ±X and sweeping up toward +Y
      for (const sign of [-1, 1]) {
        const hornCurve = new CatmullRomCurve3([
          new Vector3(sign * 0.3, 0.38, 0),
          new Vector3(sign * 0.68, 0.34, 0.04),
          new Vector3(sign * 0.96, 0.58, 0.06),
          new Vector3(sign * 0.94, 1.0, -0.02),
          new Vector3(sign * 0.7, 1.24, -0.06),
        ]);
        const horn = new Mesh(
          createVariableTube(hornCurve, 36, 12, (t) => {
            const base = 0.115 * (1 - Math.pow(t, 0.88) * 0.88);
            const ridge = 1 + 0.11 * Math.sin(t * Math.PI * 16) * (1 - t * 0.5);
            return Math.max(0.01, base * ridge);
          }),
          shellMaterial,
        );
        group.add(horn);

        // Accent horn-base collar ring
        const hornBase = new Mesh(new TorusGeometry(0.12, 0.026, 8, 16), accentMaterial);
        hornBase.position.set(sign * 0.36, 0.38, 0);
        hornBase.rotation.y = Math.PI / 2;
        group.add(hornBase);
      }

      // Brow crest plate + glowing ember slits on ±Z
      for (const zSign of [-1, 1]) {
        const brow = createSplineExtrudeMesh(
          [
            [-0.28, 0.66],
            [0, 0.78],
            [0.28, 0.66],
            [0.18, 0.42],
            [0, 0.34],
            [-0.18, 0.42],
          ],
          0.08,
          0.016,
          0.016,
          shellMaterial,
          16,
        );
        brow.position.z = zSign * 0.34;
        group.add(brow);

        const ember = new Mesh(new OctahedronGeometry(0.08, 0), coreMaterial);
        ember.scale.set(1.2, 0.7, 0.6);
        ember.position.set(0, 0.54, zSign * 0.39);
        group.add(ember);
      }
      return { group, length };
    }

    case 'fleur-de-lis': {
      const length = 1.18;
      const group = new Group();
      addJointSleeve(
        group,
        length,
        [
          [0.22, 0.36],
          [0.5, 0.35],
          [0.82, 0.26],
        ],
        shellMaterial,
      );
      group.add(createBevelCollar(0.32, 0.37, 0.032, accentMaterial));
      group.add(createBevelCollar(length - 0.12, R_JT + 0.015, 0.024, accentMaterial));

      // Two opposing royal 3-petal fleur-de-lis ornaments on ±X (and compact twin emblems on ±Z)
      for (const sign of [-1, 1]) {
        // Central spear petal rising & flaring outward
        const centerPetal = new CatmullRomCurve3([
          new Vector3(sign * 0.34, 0.32, 0),
          new Vector3(sign * 0.66, 0.68, 0),
          new Vector3(sign * 0.58, 1.08, 0),
        ]);
        group.add(
          new Mesh(
            createSculptedLeafOrPetal(
              centerPetal,
              18,
              (t) => 0.025 + Math.sin(Math.pow(t, 0.75) * Math.PI) * 0.105,
              (t) => 0.018 + Math.sin(t * Math.PI) * 0.024,
              10,
            ),
            shellMaterial,
          ),
        );

        // Twin curling side scroll petals
        for (const zCurl of [-1, 1]) {
          const scrollCurve = new CatmullRomCurve3([
            new Vector3(sign * 0.34, 0.34, zCurl * 0.04),
            new Vector3(sign * 0.56, 0.56, zCurl * 0.2),
            new Vector3(sign * 0.64, 0.76, zCurl * 0.28),
            new Vector3(sign * 0.5, 0.7, zCurl * 0.34),
            new Vector3(sign * 0.44, 0.58, zCurl * 0.24),
          ]);
          const endPt = new Vector3(sign * 0.44, 0.58, zCurl * 0.24);
          group.add(
            new Mesh(
              createVariableTube(scrollCurve, 22, 10, (t) => 0.048 * (1 - t * 0.45)),
              shellMaterial,
            ),
          );
          const scrollBud = new Mesh(new SphereGeometry(0.034, 10, 8), accentMaterial);
          scrollBud.position.copy(endPt);
          group.add(scrollBud);
        }

        // Accent horizontal binding bar across the fleur waist
        const waist = new Mesh(new CylinderGeometry(0.036, 0.036, 0.34, 10), accentMaterial);
        waist.rotation.x = Math.PI / 2;
        waist.position.set(sign * 0.42, 0.42, 0);
        group.add(waist);
      }

      // Front/back royal cabochon gems
      for (const zSign of [-1, 1]) {
        const gem = new Mesh(new OctahedronGeometry(0.095, 0), coreMaterial);
        gem.scale.set(0.85, 1.25, 0.6);
        gem.position.set(0, 0.56, zSign * 0.36);
        group.add(gem);
      }
      return { group, length };
    }

    default:
      return null;
  }
}
