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
  createProfileLathe,
  createRuneGlyphMeshes,
  type PartBuildContext,
  R_HJ,
  R_JT,
} from '../geometryUtils';
import { addJointSleeve, addOpenJointCaps, addSolidStrut } from './jointHelpers';

export function buildArcaneJoint(variantId: string, ctx: PartBuildContext): BuiltPart | null {
  const { shellMaterial, accentMaterial, coreMaterial } = ctx;

  switch (variantId) {
    case 'orrery-rings': {
      const length = 1.38;
      const group = new Group();
      addOpenJointCaps(group, length, 0.24, 0.26, shellMaterial, accentMaterial);

      // Two wide meridian arc struts physically bridging the lower and upper caps
      for (const sign of [-1, 1]) {
        addSolidStrut(
          group,
          [
            new Vector3(sign * 0.25, 0.16, 0),
            new Vector3(sign * 0.66, length * 0.5, 0),
            new Vector3(sign * 0.23, length - 0.16, 0),
          ],
          () => 0.04,
          shellMaterial,
          24,
          10,
        );
      }

      // Central spinning solar core anchored in the open orrery chamber
      const sun = new Mesh(new SphereGeometry(0.14, 18, 14), coreMaterial);
      sun.position.y = length * 0.5;
      sun.userData.coreAnim = 'pulse';
      group.add(sun);

      // Two inclined rotating orbital track groups with planets mounted directly on the ring
      const orbits = [
        { radius: 0.52, tube: 0.022, rotX: 0.48, rotZ: 0.34, speed: 0.75, mat: shellMaterial, planets: 2 },
        { radius: 0.39, tube: 0.018, rotX: -0.58, rotZ: -0.4, speed: -1.15, mat: accentMaterial, planets: 2 },
      ];
      for (let o = 0; o < orbits.length; o++) {
        const orb = orbits[o];
        const trackGroup = new Group();
        trackGroup.position.y = length * 0.5;
        trackGroup.rotation.set(orb.rotX, 0, orb.rotZ);
        trackGroup.userData.animate = 'astrolabe';
        trackGroup.userData.axis = 'localY';
        trackGroup.userData.speed = orb.speed;
        group.add(trackGroup);

        const ring = new Mesh(new TorusGeometry(orb.radius, orb.tube, 10, 40), orb.mat);
        ring.rotation.x = Math.PI / 2;
        trackGroup.add(ring);

        for (let p = 0; p < orb.planets; p++) {
          const ang = p * Math.PI + o * 0.9;
          const planet = new Mesh(
            new SphereGeometry(p === 0 ? 0.062 : 0.046, 12, 10),
            p === 0 ? coreMaterial : shellMaterial,
          );
          planet.position.set(Math.cos(ang) * orb.radius, 0, Math.sin(ang) * orb.radius);
          trackGroup.add(planet);
        }
      }

      return { group, length };
    }

    case 'runic-seal': {
      const length = 1.12;
      const group = new Group();

      // Heavy beveled 8-sided seal collar tapering smoothly to R_HJ and R_JT
      const drum = new Mesh(
        createFacetedShaft(length, 8, 22, (t) => {
          if (t < 0.16) {
            const k = t / 0.16;
            return R_HJ * (1 - k) + 0.42 * k;
          }
          if (t < 0.82) return 0.42;
          const k = (t - 0.82) / 0.18;
          return 0.42 * (1 - k) + R_JT * k;
        }),
        shellMaterial,
      );
      group.add(drum);

      group.add(createBevelCollar(0.18, 0.42, 0.028, accentMaterial, 8, 8));
      group.add(createBevelCollar(length - 0.2, 0.42, 0.026, accentMaterial, 8, 8));

      // Glowing Elder Futhark runes inlaid on all 8 octagonal faces
      const faceDist = 0.42 * Math.cos(Math.PI / 8);
      for (let i = 0; i < 8; i++) {
        const faceAng = ((i + 0.5) / 8) * Math.PI * 2;
        const runeMeshes = createRuneGlyphMeshes(i, faceDist, length * 0.5, faceAng, 0.28, 0, accentMaterial);
        for (const m of runeMeshes) group.add(m);
      }

      return { group, length };
    }

    case 'arcane-suspension': {
      const length = 1.35;
      const group = new Group();

      // Solid lower and upper tapered emitter cones (no floating gaps)
      const lowerCone = new Mesh(
        createProfileLathe(0.32, [
          [0, R_HJ],
          [0.35, 0.35],
          [0.75, 0.24],
          [1, 0.14],
        ]),
        shellMaterial,
      );
      group.add(lowerCone);

      const upperCone = new Mesh(
        createProfileLathe(0.32, [
          [0, 0.13],
          [0.25, 0.22],
          [0.65, 0.29],
          [1, R_JT],
        ]),
        shellMaterial,
      );
      upperCone.position.y = length - 0.32;
      group.add(upperCone);

      group.add(createBevelCollar(0.18, 0.33, 0.025, accentMaterial));
      group.add(createBevelCollar(length - 0.18, 0.28, 0.024, accentMaterial));

      // 4 sleek arched metallic conduit struts physically bridging lower and upper cones
      let sampleStrutCurve: CatmullRomCurve3 | null = null;
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const cosA = Math.cos(a);
        const sinA = Math.sin(a);
        const strutCurve = new CatmullRomCurve3([
          new Vector3(cosA * 0.29, 0.18, sinA * 0.29),
          new Vector3(cosA * 0.46, length * 0.5, sinA * 0.46),
          new Vector3(cosA * 0.25, length - 0.18, sinA * 0.25),
        ]);
        if (!sampleStrutCurve) sampleStrutCurve = strutCurve;
        group.add(
          new Mesh(createBladeTube(strutCurve, 22, () => 0.036, () => 0.026), shellMaterial),
        );
      }

      // Two equatorial accent rings intersecting the exact centerline of the 4 struts
      if (sampleStrutCurve) {
        for (const u of [0.33, 0.67]) {
          const p = sampleStrutCurve.getPointAt(u);
          const rExact = Math.hypot(p.x, p.z);
          group.add(createBevelCollar(p.y, rExact, 0.022, accentMaterial));
        }
      }

      // Central spinning faceted prism crystal bridged inside the chamber
      const prism = new Mesh(new OctahedronGeometry(0.17, 0), coreMaterial);
      prism.scale.set(0.85, 1.55, 0.85);
      prism.position.y = length * 0.5;
      prism.userData.coreAnim = 'spin';
      group.add(prism);

      return { group, length };
    }

    case 'solar-halo': {
      const length = 1.08;
      const group = new Group();
      addJointSleeve(
        group,
        length,
        [
          [0.25, 0.35],
          [0.5, 0.37],
          [0.78, 0.28],
        ],
        shellMaterial,
      );

      const midY = length * 0.5;
      // Bold equatorial solar halo ring + glowing inner sun-band
      group.add(createBevelCollar(midY, 0.48, 0.055, shellMaterial, 12, 40));
      group.add(createBevelCollar(midY, 0.39, 0.032, accentMaterial));

      // 16 alternating long and short radiating sunburst rays around the halo
      const rays = 16;
      for (let i = 0; i < rays; i++) {
        const a = (i / rays) * Math.PI * 2;
        const isMajor = i % 2 === 0;
        const cosA = Math.cos(a);
        const sinA = Math.sin(a);
        const outerR = isMajor ? 0.94 : 0.72;
        const rayCurve = new CatmullRomCurve3([
          new Vector3(cosA * 0.44, midY, sinA * 0.44),
          new Vector3(cosA * ((0.44 + outerR) * 0.5), midY + (isMajor ? 0.06 : 0.02), sinA * ((0.44 + outerR) * 0.5)),
          new Vector3(cosA * outerR, midY + (isMajor ? 0.14 : 0.04), sinA * outerR),
        ]);
        group.add(
          new Mesh(
            createBladeTube(
              rayCurve,
              10,
              (t) => (isMajor ? 0.058 : 0.042) * (1 - t * 0.9),
              (t) => (isMajor ? 0.036 : 0.026) * (1 - t * 0.9),
            ),
            isMajor ? shellMaterial : accentMaterial,
          ),
        );
      }

      return { group, length };
    }

    case 'crystal-burst': {
      const length = 1.22;
      const group = new Group();
      addJointSleeve(
        group,
        length,
        [
          [0.24, 0.37],
          [0.58, 0.33],
          [0.86, 0.26],
        ],
        shellMaterial,
      );
      group.add(createBevelCollar(0.08, R_HJ + 0.015, 0.024, accentMaterial));
      group.add(createBevelCollar(length - 0.08, R_JT + 0.014, 0.022, accentMaterial));

      // Asymmetric cluster of 10 faceted hexagonal quartz spires erupting outward & forward
      const crystalSpecs = [
        { ang: 0.15, tilt: 0.48, len: 0.62, r: 0.085, y: 0.34, core: false },
        { ang: 0.85, tilt: 0.68, len: 0.48, r: 0.068, y: 0.42, core: true },
        { ang: 1.5, tilt: 0.42, len: 0.56, r: 0.078, y: 0.38, core: false },
        { ang: 2.15, tilt: 0.62, len: 0.45, r: 0.065, y: 0.46, core: false },
        { ang: 2.85, tilt: 0.52, len: 0.6, r: 0.082, y: 0.35, core: true },
        { ang: 3.55, tilt: 0.45, len: 0.54, r: 0.075, y: 0.4, core: false },
        { ang: 4.15, tilt: 0.72, len: 0.44, r: 0.062, y: 0.48, core: false },
        { ang: 4.85, tilt: 0.48, len: 0.58, r: 0.08, y: 0.36, core: true },
        { ang: 5.5, tilt: 0.64, len: 0.46, r: 0.066, y: 0.44, core: false },
        { ang: 6.0, tilt: 0.35, len: 0.42, r: 0.06, y: 0.55, core: false },
      ];

      for (const spec of crystalSpecs) {
        const crystalGeom = createFacetedShaft(
          spec.len,
          6,
          6,
          (t) => (t < 0.72 ? spec.r * (1 - t * 0.15) : spec.r * 0.89 * (1 - (t - 0.72) / 0.28) + 0.004),
        );
        const crystal = new Mesh(crystalGeom, spec.core ? coreMaterial : shellMaterial);
        const dir = new Vector3(
          Math.cos(spec.ang) * Math.sin(spec.tilt),
          Math.cos(spec.tilt),
          Math.sin(spec.ang) * Math.sin(spec.tilt),
        ).normalize();
        crystal.position.set(Math.cos(spec.ang) * 0.25, spec.y, Math.sin(spec.ang) * 0.25);
        crystal.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), dir);
        group.add(crystal);
      }

      return { group, length };
    }

    case 'hourglass-conduit': {
      const length = 1.36;
      const group = new Group();
      addOpenJointCaps(group, length, 0.22, 0.3, shellMaterial, accentMaterial);

      // 4 slim turned vertical pillars bridging lower and upper caps
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const pillar = new Mesh(new CylinderGeometry(0.036, 0.04, length - 0.32, 10), shellMaterial);
        pillar.position.set(Math.cos(a) * 0.34, length * 0.5, Math.sin(a) * 0.34);
        group.add(pillar);

        const collar = new Mesh(new TorusGeometry(0.05, 0.015, 6, 12), accentMaterial);
        collar.rotation.x = Math.PI / 2;
        collar.position.set(Math.cos(a) * 0.34, length * 0.5, Math.sin(a) * 0.34);
        group.add(collar);
      }

      // Twin opposing tapered chronomantic sand-cones meeting at the waist
      const chamberLen = length - 0.38;
      const halfChamber = chamberLen * 0.5;
      const lowerSand = new Mesh(
        createProfileLathe(halfChamber, [
          [0, 0.22],
          [0.5, 0.16],
          [0.92, 0.055],
          [1, 0.032],
        ]),
        coreMaterial,
      );
      lowerSand.position.y = 0.19;
      group.add(lowerSand);

      const upperSand = new Mesh(
        createProfileLathe(halfChamber, [
          [0, 0.032],
          [0.08, 0.055],
          [0.5, 0.15],
          [1, 0.2],
        ]),
        coreMaterial,
      );
      upperSand.position.y = 0.19 + halfChamber;
      group.add(upperSand);

      // Pulsing center pinch bead & accent waist ring
      group.add(createBevelCollar(length * 0.5, 0.09, 0.022, accentMaterial));
      const pinch = new Mesh(new SphereGeometry(0.065, 12, 10), coreMaterial);
      pinch.position.y = length * 0.5;
      pinch.userData.coreAnim = 'pulse';
      group.add(pinch);

      return { group, length };
    }

    case 'tri-prism-bridge': {
      const length = 1.34;
      const group = new Group();
      addOpenJointCaps(group, length, 0.22, 0.28, shellMaterial, accentMaterial);

      // 3 arched triangular buttresses 120° apart bridging caps
      let sampleButtress: CatmullRomCurve3 | null = null;
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const cosA = Math.cos(a);
        const sinA = Math.sin(a);
        const buttressCurve = new CatmullRomCurve3([
          new Vector3(cosA * 0.28, 0.17, sinA * 0.28),
          new Vector3(cosA * 0.48, length * 0.5, sinA * 0.48),
          new Vector3(cosA * 0.25, length - 0.17, sinA * 0.25),
        ]);
        if (!sampleButtress) sampleButtress = buttressCurve;
        group.add(
          new Mesh(createBladeTube(buttressCurve, 20, () => 0.048, () => 0.034), shellMaterial),
        );
      }

      // 3 glowing accent rune-rings locked dead-center onto the 3 buttresses
      if (sampleButtress) {
        for (const u of [0.28, 0.5, 0.72]) {
          const p = sampleButtress.getPointAt(u);
          const rRing = Math.hypot(p.x, p.z);
          group.add(createBevelCollar(p.y, rRing, 0.024, accentMaterial));
        }
      }

      // Spinning central triangular prism core
      const triCore = new Mesh(
        createFacetedShaft(0.56, 3, 6, (t) => 0.14 * Math.sin(t * Math.PI) + 0.035),
        coreMaterial,
      );
      triCore.position.y = length * 0.5 - 0.28;
      triCore.userData.coreAnim = 'spin';
      group.add(triCore);

      return { group, length };
    }

    default:
      return null;
  }
}
