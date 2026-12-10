import {
  CatmullRomCurve3,
  ConeGeometry,
  Group,
  Mesh,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three/webgpu';
import {
  type BuiltPart,
  createBladeTube,
  createSculptedLeafOrPetal,
  createVariableTube,
  type PartBuildContext,
} from '../geometryUtils';
import {
  addEllipsoid,
  addMatingCollar,
  createOrientedHeadGroup,
  createTaperedTube,
} from './pommelHelpers';

export function buildAnimalPommel(variantId: string, ctx: PartBuildContext): BuiltPart | null {
  const { shellMaterial, accentMaterial, coreMaterial } = ctx;

  switch (variantId) {
    case 'wolf-head': {
      const length = 1.55;
      const group = new Group();
      addMatingCollar(group, length, 0.45, 0.31, shellMaterial, accentMaterial, 0.25);

      // Furred neck bust bridging collar to skull
      const neckCurve = new CatmullRomCurve3([
        new Vector3(0, 1.18, 0),
        new Vector3(-0.02, 0.96, 0),
        new Vector3(-0.05, 0.76, 0),
      ]);
      group.add(
        new Mesh(
          createVariableTube(neckCurve, 14, 14, (t) => 0.32 - t * 0.05),
          shellMaterial,
        ),
      );

      // Neck fur ruff spikes flaring back around the collar
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const ruffCurve = new CatmullRomCurve3([
          new Vector3(Math.cos(a) * 0.27, 0.96, Math.sin(a) * 0.27),
          new Vector3(Math.cos(a) * 0.37, 1.07, Math.sin(a) * 0.37),
          new Vector3(Math.cos(a) * 0.42, 1.16, Math.sin(a) * 0.42),
        ]);
        group.add(
          new Mesh(
            createBladeTube(
              ruffCurve,
              8,
              (t) => 0.065 * (1 - t * 0.88),
              (t) => 0.032 * (1 - t * 0.88),
            ),
            shellMaterial,
          ),
        );
      }

      // Profile wolf head pointing toward -Y, upright -X
      const head = createOrientedHeadGroup(
        new Vector3(-0.06, 0.74, 0),
        new Vector3(0, -1, 0),
      );
      group.add(head);

      // Cranium & sleeker wolf cheeks
      addEllipsoid(head, 0.24, 0.25, 0.28, 0, 0.04, -0.02, shellMaterial);
      for (const sign of [-1, 1]) {
        // Deflated cheekbone / subtle jowl ruff
        addEllipsoid(head, 0.095, 0.10, 0.155, sign * 0.155, -0.05, 0.05, shellMaterial, 0, sign * 0.28, -sign * 0.2);
        // Sculpted brow ridge
        const brow = createTaperedTube(
          [
            new Vector3(sign * 0.05, 0.14, 0.24),
            new Vector3(sign * 0.18, 0.16, 0.18),
            new Vector3(sign * 0.24, 0.11, 0.08),
          ],
          10,
          8,
          0.035,
          0.022,
          shellMaterial,
        );
        head.add(brow);
      }

      // Elongated tapered upper wolf snout (y=0.74 -> z=+0.66 reaches y≈0.08)
      const snoutCurve = new CatmullRomCurve3([
        new Vector3(0, 0.03, 0.08),
        new Vector3(0, 0.0, 0.36),
        new Vector3(0, -0.03, 0.64),
      ]);
      head.add(
        new Mesh(
          createVariableTube(snoutCurve, 14, 12, (t, theta) => {
            const baseR = 0.185 * (1 - t * 0.56);
            return baseR * (1 + 0.16 * Math.cos(theta * 2));
          }),
          shellMaterial,
        ),
      );

      // Lower jaw & chin
      const jawCurve = new CatmullRomCurve3([
        new Vector3(0, -0.14, 0.05),
        new Vector3(0, -0.13, 0.32),
        new Vector3(0, -0.1, 0.54),
      ]);
      head.add(
        new Mesh(
          createVariableTube(jawCurve, 12, 10, (t) => 0.125 * (1 - t * 0.58)),
          shellMaterial,
        ),
      );

      // Accent nose pad & subtle fangs
      addEllipsoid(head, 0.065, 0.052, 0.055, 0, -0.015, 0.66, accentMaterial);
      for (const sign of [-1, 1]) {
        const fang = new Mesh(new ConeGeometry(0.02, 0.075, 6), accentMaterial);
        fang.rotation.x = Math.PI;
        fang.position.set(sign * 0.065, -0.075, 0.48);
        head.add(fang);
      }

      // Tall pointed ears sweeping upward and slightly back
      for (const sign of [-1, 1]) {
        const earCurve = new CatmullRomCurve3([
          new Vector3(sign * 0.16, 0.18, -0.05),
          new Vector3(sign * 0.21, 0.38, -0.11),
          new Vector3(sign * 0.24, 0.55, -0.15),
        ]);
        head.add(
          new Mesh(
            createSculptedLeafOrPetal(
              earCurve,
              12,
              (t) => 0.11 * (1 - Math.pow(t, 1.15) * 0.92),
              (t) => 0.045 * (1 - t * 0.85),
              10,
            ),
            shellMaterial,
          ),
        );
        // Inner ear ridge
        const innerCurve = new CatmullRomCurve3([
          new Vector3(sign * 0.165, 0.22, -0.02),
          new Vector3(sign * 0.22, 0.44, -0.10),
        ]);
        head.add(
          new Mesh(createVariableTube(innerCurve, 8, 6, (t) => 0.028 * (1 - t * 0.85)), accentMaterial),
        );
      }

      // Twin glowing lupine eyes
      for (const sign of [-1, 1]) {
        addEllipsoid(head, 0.032, 0.026, 0.045, sign * 0.17, 0.09, 0.2, coreMaterial, -0.15, sign * 0.45, 0, 10, 8);
      }

      return { group, length };
    }

    case 'raven-head': {
      const length = 1.6;
      const group = new Group();
      addMatingCollar(group, length, 0.42, 0.32, shellMaterial, accentMaterial, 0.25);

      // Feathered collar plume ring
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const plumeCurve = new CatmullRomCurve3([
          new Vector3(Math.cos(a) * 0.24, 1.0, Math.sin(a) * 0.24),
          new Vector3(Math.cos(a) * 0.34, 1.12, Math.sin(a) * 0.34),
          new Vector3(Math.cos(a) * 0.38, 1.24, Math.sin(a) * 0.38),
        ]);
        group.add(
          new Mesh(
            createSculptedLeafOrPetal(
              plumeCurve,
              8,
              (t) => 0.075 * (1 - t * 0.65),
              (t) => 0.022 * (1 - t * 0.7),
              8,
            ),
            shellMaterial,
          ),
        );
      }

      const head = createOrientedHeadGroup(
        new Vector3(-0.04, 0.92, 0),
        new Vector3(0, -1, 0),
      );
      group.add(head);

      // Sleek corvid neck & cranium
      addEllipsoid(head, 0.24, 0.26, 0.3, 0, 0.0, -0.12, shellMaterial);
      addEllipsoid(head, 0.22, 0.24, 0.27, 0, 0.04, 0.06, shellMaterial);

      // Swept crown feather crest
      for (let i = 0; i < 3; i++) {
        const offset = (i - 1) * 0.06;
        const crestCurve = new CatmullRomCurve3([
          new Vector3(offset, 0.22, 0.06),
          new Vector3(offset * 1.1, 0.28, -0.16),
          new Vector3(offset * 1.1, 0.24, -0.34),
        ]);
        head.add(
          new Mesh(
            createBladeTube(crestCurve, 10, (t) => 0.04 * (1 - t * 0.85), (t) => 0.025 * (1 - t * 0.85)),
            shellMaterial,
          ),
        );
      }

      // Bold hooked raven beak (upper & lower mandible) in primary shell material
      const upperBeak = new CatmullRomCurve3([
        new Vector3(0, 0.05, 0.22),
        new Vector3(0, 0.02, 0.52),
        new Vector3(0, -0.08, 0.78),
        new Vector3(0, -0.19, 0.88),
      ]);
      head.add(
        new Mesh(
          createBladeTube(
            upperBeak,
            18,
            (t) => 0.115 * (1 - Math.pow(t, 0.85) * 0.93),
            (t) => 0.135 * (1 - Math.pow(t, 0.85) * 0.93),
          ),
          shellMaterial,
        ),
      );

      const lowerBeak = new CatmullRomCurve3([
        new Vector3(0, -0.08, 0.22),
        new Vector3(0, -0.09, 0.48),
        new Vector3(0, -0.11, 0.72),
      ]);
      head.add(
        new Mesh(
          createBladeTube(
            lowerBeak,
            12,
            (t) => 0.078 * (1 - t * 0.9),
            (t) => 0.065 * (1 - t * 0.9),
          ),
          shellMaterial,
        ),
      );

      // Keen glowing eyes set inside brow bezels
      for (const sign of [-1, 1]) {
        const eyePos = new Vector3(sign * 0.185, 0.09, 0.14);
        const bezel = new Mesh(new TorusGeometry(0.062, 0.016, 8, 18), accentMaterial);
        bezel.position.copy(eyePos);
        bezel.rotation.y = sign * (Math.PI / 2 - 0.28);
        head.add(bezel);

        const eye = new Mesh(new SphereGeometry(0.052, 12, 10), coreMaterial);
        eye.position.copy(eyePos);
        head.add(eye);
      }

      return { group, length };
    }

    case 'horned-owl': {
      const length = 1.5;
      const group = new Group();
      addMatingCollar(group, length, 0.44, 0.30, shellMaterial, accentMaterial, 0.28);

      // Neck merging cleanly along wand axis into owl head
      const neckCurve = new CatmullRomCurve3([
        new Vector3(0, 1.14, 0),
        new Vector3(-0.01, 0.94, 0),
        new Vector3(-0.02, 0.72, 0),
      ]);
      group.add(
        new Mesh(createVariableTube(neckCurve, 12, 14, (t) => 0.30 - t * 0.04), shellMaterial),
      );

      // Owl head facing outward in direction of wand (-Y), ear tufts UP (-X)
      const head = createOrientedHeadGroup(
        new Vector3(-0.02, 0.68, 0),
        new Vector3(0, -1, 0),
      );
      group.add(head);

      // Sculpted owl head only (no body)
      addEllipsoid(head, 0.33, 0.32, 0.33, 0, 0.0, -0.02, shellMaterial);

      // Dramatic V-shaped feathered ear tufts
      for (const sign of [-1, 1]) {
        const tuftCurve = new CatmullRomCurve3([
          new Vector3(sign * 0.14, 0.22, 0.16),
          new Vector3(sign * 0.31, 0.42, 0.08),
          new Vector3(sign * 0.42, 0.56, -0.02),
        ]);
        head.add(
          new Mesh(
            createSculptedLeafOrPetal(
              tuftCurve,
              12,
              (t) => 0.088 * (1 - t * 0.85),
              (t) => 0.036 * (1 - t * 0.82),
              10,
            ),
            shellMaterial,
          ),
        );
        // Facial disc rings & large luminous owl eyes
        const disc = new Mesh(new TorusGeometry(0.145, 0.024, 10, 22), accentMaterial);
        disc.position.set(sign * 0.145, 0.07, 0.25);
        disc.rotation.y = sign * 0.22;
        head.add(disc);

        const eye = new Mesh(new SphereGeometry(0.09, 14, 12), coreMaterial);
        eye.scale.set(1, 1, 0.58);
        eye.position.set(sign * 0.14, 0.07, 0.24);
        head.add(eye);
      }

      // Central hooked owl beak
      const beakCurve = new CatmullRomCurve3([
        new Vector3(0, 0.05, 0.28),
        new Vector3(0, -0.02, 0.40),
        new Vector3(0, -0.11, 0.37),
      ]);
      head.add(
        new Mesh(
          createBladeTube(beakCurve, 12, (t) => 0.068 * (1 - t * 0.9), (t) => 0.08 * (1 - t * 0.9)),
          accentMaterial,
        ),
      );

      return { group, length };
    }

    case 'dragon-head': {
      const length = 1.65;
      const group = new Group();
      addMatingCollar(group, length, 0.44, 0.32, shellMaterial, accentMaterial, 0.25);

      // Scaled neck crest curving into head
      const neckCurve = new CatmullRomCurve3([
        new Vector3(0, 1.26, 0),
        new Vector3(-0.04, 1.04, 0),
        new Vector3(-0.08, 0.82, 0),
      ]);
      group.add(
        new Mesh(createVariableTube(neckCurve, 14, 14, (t) => 0.32 - t * 0.06), shellMaterial),
      );

      // Dorsal neck scale spikes along -X
      for (let i = 0; i < 3; i++) {
        const yPos = 0.96 + i * 0.16;
        const spike = new Mesh(new ConeGeometry(0.055, 0.16, 5), accentMaterial);
        spike.position.set(-0.31, yPos, 0);
        spike.rotation.z = Math.PI / 2 + 0.35;
        group.add(spike);
      }

      const head = createOrientedHeadGroup(
        new Vector3(-0.08, 0.82, 0),
        new Vector3(0, -1, 0),
      );
      group.add(head);

      // Angular draconic skull & ridged snout
      addEllipsoid(head, 0.25, 0.25, 0.28, 0, 0.02, -0.02, shellMaterial);

      const snoutCurve = new CatmullRomCurve3([
        new Vector3(0, 0.02, 0.1),
        new Vector3(0, 0.0, 0.42),
        new Vector3(0, -0.03, 0.74),
      ]);
      head.add(
        new Mesh(
          createVariableTube(snoutCurve, 14, 8, (t, theta) => {
            const base = 0.18 * (1 - t * 0.54);
            const ridge = 1 + 0.18 * Math.cos(theta * 4);
            return base * ridge;
          }),
          shellMaterial,
        ),
      );

      // Flared snout horn & nostril ridges
      const noseHorn = new Mesh(new ConeGeometry(0.045, 0.15, 6), accentMaterial);
      noseHorn.position.set(0, 0.1, 0.64);
      noseHorn.rotation.x = 0.42;
      head.add(noseHorn);

      // Lower jaw with dragon fangs
      const jawCurve = new CatmullRomCurve3([
        new Vector3(0, -0.14, 0.06),
        new Vector3(0, -0.16, 0.38),
        new Vector3(0, -0.13, 0.64),
      ]);
      head.add(
        new Mesh(createVariableTube(jawCurve, 12, 8, (t) => 0.125 * (1 - t * 0.55)), shellMaterial),
      );
      for (const sign of [-1, 1]) {
        const fang = new Mesh(new ConeGeometry(0.024, 0.09, 5), accentMaterial);
        fang.rotation.x = Math.PI;
        fang.position.set(sign * 0.072, -0.08, 0.56);
        head.add(fang);
      }

      // Twin sweeping S-curved dragon crest horns + cheek horns
      for (const sign of [-1, 1]) {
        const hornCurve = new CatmullRomCurve3([
          new Vector3(sign * 0.14, 0.18, 0.04),
          new Vector3(sign * 0.25, 0.36, -0.16),
          new Vector3(sign * 0.33, 0.44, -0.44),
          new Vector3(sign * 0.28, 0.56, -0.64),
        ]);
        head.add(
          new Mesh(
            createVariableTube(hornCurve, 18, 8, (t) => {
              const rib = 1 + 0.08 * Math.sin(t * Math.PI * 10);
              return 0.072 * (1 - t * 0.88) * rib;
            }),
            shellMaterial,
          ),
        );

        const cheekHorn = createTaperedTube(
          [
            new Vector3(sign * 0.21, -0.04, 0.02),
            new Vector3(sign * 0.31, -0.08, -0.14),
            new Vector3(sign * 0.35, -0.04, -0.28),
          ],
          10,
          7,
          0.048,
          0.008,
          shellMaterial,
        );
        head.add(cheekHorn);

        // Hooded brow ridge & recessed dragon eyes
        const browRidge = createTaperedTube(
          [
            new Vector3(sign * 0.06, 0.13, 0.28),
            new Vector3(sign * 0.155, 0.135, 0.21),
            new Vector3(sign * 0.195, 0.10, 0.11),
          ],
          10,
          8,
          0.034,
          0.022,
          shellMaterial,
        );
        head.add(browRidge);
        addEllipsoid(head, 0.022, 0.024, 0.042, sign * 0.145, 0.075, 0.20, coreMaterial, -0.1, sign * 0.38, 0, 10, 8);
      }

      return { group, length };
    }

    case 'lion-head': {
      const length = 1.55;
      const group = new Group();
      addMatingCollar(group, length, 0.44, 0.32, shellMaterial, accentMaterial, 0.26);

      const neckCurve = new CatmullRomCurve3([
        new Vector3(0, 1.18, 0),
        new Vector3(-0.01, 0.94, 0),
        new Vector3(-0.02, 0.70, 0),
      ]);
      group.add(
        new Mesh(createVariableTube(neckCurve, 12, 14, () => 0.31), shellMaterial),
      );

      // Lion head facing outward in direction of wand (-Y), crown UP (-X)
      const head = createOrientedHeadGroup(
        new Vector3(-0.02, 0.66, 0),
        new Vector3(0, -1, 0),
      );
      group.add(head);

      // Central cranium & proud muzzle
      addEllipsoid(head, 0.26, 0.27, 0.28, 0, 0.01, 0.02, shellMaterial);
      // Nose bridge
      addEllipsoid(head, 0.10, 0.12, 0.15, 0, -0.02, 0.24, shellMaterial, 0.22, 0, 0);
      // Accent feline nose & chin
      addEllipsoid(head, 0.068, 0.045, 0.055, 0, -0.05, 0.36, accentMaterial);
      addEllipsoid(head, 0.12, 0.09, 0.12, 0, -0.16, 0.22, shellMaterial);
      for (const sign of [-1, 1]) {
        // Muzzle whisker pads
        addEllipsoid(head, 0.085, 0.075, 0.09, sign * 0.085, -0.1, 0.29, shellMaterial);
        // Brow & sculpted eyes (unlit metal/stone look without core glow per user preference)
        addEllipsoid(head, 0.05, 0.038, 0.04, sign * 0.12, 0.06, 0.24, accentMaterial);
        // Rounded lion ears tucked into upper mane
        addEllipsoid(head, 0.075, 0.09, 0.045, sign * 0.22, 0.24, 0.04, shellMaterial, 0, 0, -sign * 0.4);
      }

      // Radiating layered lion mane (16 outer + 12 inner sculpted curved locks in primary material)
      const outerCount = 16;
      for (let i = 0; i < outerCount; i++) {
        const a = (i / outerCount) * Math.PI * 2;
        const cs = Math.cos(a);
        const sn = Math.sin(a);
        const lockCurve = new CatmullRomCurve3([
          new Vector3(cs * 0.21, sn * 0.22, 0.02),
          new Vector3(cs * 0.37, sn * 0.38, -0.05),
          new Vector3(cs * 0.48, sn * 0.48, -0.15),
        ]);
        head.add(
          new Mesh(
            createSculptedLeafOrPetal(
              lockCurve,
              10,
              (t) => 0.105 * (1 - t * 0.85),
              (t) => 0.052 * (1 - t * 0.78),
              8,
            ),
            shellMaterial,
          ),
        );
      }

      const innerCount = 12;
      for (let i = 0; i < innerCount; i++) {
        const a = ((i + 0.5) / innerCount) * Math.PI * 2;
        const cs = Math.cos(a);
        const sn = Math.sin(a);
        const lockCurve = new CatmullRomCurve3([
          new Vector3(cs * 0.18, sn * 0.19, 0.11),
          new Vector3(cs * 0.31, sn * 0.32, 0.06),
          new Vector3(cs * 0.39, sn * 0.40, -0.02),
        ]);
        head.add(
          new Mesh(
            createSculptedLeafOrPetal(
              lockCurve,
              8,
              (t) => 0.085 * (1 - t * 0.82),
              (t) => 0.044 * (1 - t * 0.78),
              8,
            ),
            shellMaterial,
          ),
        );
      }

      return { group, length };
    }

    case 'fox-head': {
      const length = 1.55;
      const group = new Group();
      addMatingCollar(group, length, 0.44, 0.29, shellMaterial, accentMaterial, 0.26);

      const neckCurve = new CatmullRomCurve3([
        new Vector3(0, 1.16, 0),
        new Vector3(-0.02, 0.96, 0),
        new Vector3(-0.05, 0.76, 0),
      ]);
      group.add(
        new Mesh(createVariableTube(neckCurve, 12, 12, (t) => 0.29 - t * 0.06), shellMaterial),
      );

      const head = createOrientedHeadGroup(
        new Vector3(-0.05, 0.74, 0),
        new Vector3(0, -1, 0),
      );
      group.add(head);

      // Sleek diamond vulpine cranium
      addEllipsoid(head, 0.25, 0.22, 0.25, 0, 0.02, 0.0, shellMaterial);

      // Slender tapering fox snout + dainty nose button
      const snoutCurve = new CatmullRomCurve3([
        new Vector3(0, 0.0, 0.08),
        new Vector3(0, -0.03, 0.38),
        new Vector3(0, -0.05, 0.68),
      ]);
      head.add(
        new Mesh(
          createVariableTube(snoutCurve, 14, 12, (t) => 0.165 * (1 - t * 0.74)),
          shellMaterial,
        ),
      );
      addEllipsoid(head, 0.044, 0.038, 0.042, 0, -0.05, 0.69, accentMaterial);

      // Angular swept cheek ruffs & oversized tall triangular fox ears
      for (const sign of [-1, 1]) {
        const cheekCurve = new CatmullRomCurve3([
          new Vector3(sign * 0.16, -0.04, 0.06),
          new Vector3(sign * 0.31, -0.06, -0.08),
          new Vector3(sign * 0.36, -0.03, -0.22),
        ]);
        head.add(
          new Mesh(
            createBladeTube(cheekCurve, 10, (t) => 0.085 * (1 - t * 0.88), (t) => 0.045 * (1 - t * 0.85)),
            shellMaterial,
          ),
        );

        // Tall triangular fox ear
        const earCurve = new CatmullRomCurve3([
          new Vector3(sign * 0.15, 0.15, -0.02),
          new Vector3(sign * 0.23, 0.38, -0.06),
          new Vector3(sign * 0.28, 0.59, -0.10),
        ]);
        head.add(
          new Mesh(
            createSculptedLeafOrPetal(
              earCurve,
              12,
              (t) => 0.135 * (1 - Math.pow(t, 1.05) * 0.92),
              (t) => 0.042 * (1 - t * 0.84),
              10,
            ),
            shellMaterial,
          ),
        );
        const earInner = new CatmullRomCurve3([
          new Vector3(sign * 0.16, 0.19, 0.015),
          new Vector3(sign * 0.25, 0.45, -0.05),
        ]);
        head.add(
          new Mesh(createVariableTube(earInner, 8, 6, (t) => 0.038 * (1 - t * 0.85)), accentMaterial),
        );

        // Subtle sculpted eyes (no core glow)
        addEllipsoid(head, 0.028, 0.024, 0.042, sign * 0.155, 0.07, 0.2, accentMaterial, -0.15, sign * 0.48, 0, 10, 8);
      }

      return { group, length };
    }

    case 'ram-head': {
      const length = 1.55;
      const group = new Group();
      addMatingCollar(group, length, 0.44, 0.33, shellMaterial, accentMaterial, 0.26);

      const neckCurve = new CatmullRomCurve3([
        new Vector3(0, 1.18, 0),
        new Vector3(-0.02, 0.95, 0),
        new Vector3(-0.05, 0.72, 0),
      ]);
      group.add(
        new Mesh(createVariableTube(neckCurve, 12, 14, (t) => 0.33 - t * 0.04), shellMaterial),
      );

      const head = createOrientedHeadGroup(
        new Vector3(-0.04, 0.72, 0),
        new Vector3(0, -1, 0),
      );
      group.add(head);

      // Strong ovine skull & Roman-nosed muzzle
      addEllipsoid(head, 0.24, 0.25, 0.26, 0, 0.04, 0.0, shellMaterial);
      const snoutCurve = new CatmullRomCurve3([
        new Vector3(0, 0.06, 0.12),
        new Vector3(0, -0.04, 0.36),
        new Vector3(0, -0.14, 0.58),
      ]);
      head.add(
        new Mesh(
          createVariableTube(snoutCurve, 14, 12, (t) => 0.18 * (1 - t * 0.46)),
          shellMaterial,
        ),
      );
      addEllipsoid(head, 0.09, 0.06, 0.07, 0, -0.16, 0.57, accentMaterial);

      // Heavy spiraled ribbed ram horns emerging directly from inside the skull crown
      for (const sign of [-1, 1]) {
        const hornPts: Vector3[] = [
          new Vector3(sign * 0.08, 0.17, 0.06),
          new Vector3(sign * 0.16, 0.25, 0.02),
        ];
        const steps = 28;
        for (let i = 1; i <= steps; i++) {
          const t = i / steps;
          const ang = Math.PI * 0.45 - t * Math.PI * 1.65;
          const spiralR = 0.27 - t * 0.045;
          const xOut = sign * (0.22 + Math.sin(t * Math.PI * 0.85) * 0.18);
          const yPos = 0.04 + Math.sin(ang) * spiralR;
          const zPos = -0.04 + Math.cos(ang) * spiralR;
          hornPts.push(new Vector3(xOut, yPos, zPos));
        }
        const hornCurve = new CatmullRomCurve3(hornPts);
        head.add(
          new Mesh(
            createVariableTube(hornCurve, 36, 12, (t, theta) => {
              const ribs = 1 + 0.14 * Math.sin(t * Math.PI * 22);
              const baseR = 0.11 * (1 - Math.pow(t, 1.2) * 0.78);
              return baseR * ribs * (1 + 0.08 * Math.cos(theta * 2));
            }),
            shellMaterial,
          ),
        );

        // Subtle accent brow eyes
        addEllipsoid(head, 0.032, 0.028, 0.042, sign * 0.185, 0.04, 0.19, accentMaterial);
      }

      return { group, length };
    }

    case 'cat-familiar': {
      const length = 1.45;
      const group = new Group();
      addMatingCollar(group, length, 0.42, 0.3, shellMaterial, accentMaterial, 0.24);

      const neckCurve = new CatmullRomCurve3([
        new Vector3(0, 1.1, 0),
        new Vector3(-0.01, 0.9, 0),
        new Vector3(-0.02, 0.68, 0),
      ]);
      group.add(
        new Mesh(createVariableTube(neckCurve, 12, 12, (t) => 0.28 - t * 0.04), shellMaterial),
      );

      // Cat head facing outward in direction of wand (-Y), ears UP (-X)
      const head = createOrientedHeadGroup(
        new Vector3(-0.02, 0.66, 0),
        new Vector3(0, -1, 0),
      );
      group.add(head);

      // Rounded feline skull, smooth occiput blend into neck, & dainty muzzle
      addEllipsoid(head, 0.28, 0.25, 0.27, 0, 0.0, 0.0, shellMaterial);
      addEllipsoid(head, 0.24, 0.23, 0.24, 0, -0.05, -0.14, shellMaterial);
      addEllipsoid(head, 0.13, 0.1, 0.14, 0, -0.09, 0.2, shellMaterial);
      addEllipsoid(head, 0.042, 0.03, 0.035, 0, -0.06, 0.32, accentMaterial);

      // Tall crisp triangular cat ears & glowing gem eyes
      for (const sign of [-1, 1]) {
        const earCurve = new CatmullRomCurve3([
          new Vector3(sign * 0.16, 0.15, 0.01),
          new Vector3(sign * 0.24, 0.35, 0.0),
          new Vector3(sign * 0.29, 0.50, -0.02),
        ]);
        head.add(
          new Mesh(
            createSculptedLeafOrPetal(
              earCurve,
              10,
              (t) => 0.125 * (1 - t * 0.92),
              (t) => 0.038 * (1 - t * 0.84),
              10,
            ),
            shellMaterial,
          ),
        );
        const earInner = new CatmullRomCurve3([
          new Vector3(sign * 0.17, 0.18, 0.04),
          new Vector3(sign * 0.25, 0.40, 0.01),
        ]);
        head.add(
          new Mesh(createVariableTube(earInner, 8, 6, (t) => 0.034 * (1 - t * 0.86)), accentMaterial),
        );

        // Cheek whisker tufts
        const tuft = createTaperedTube(
          [
            new Vector3(sign * 0.22, -0.05, 0.08),
            new Vector3(sign * 0.34, -0.07, 0.0),
          ],
          8,
          6,
          0.042,
          0.01,
          shellMaterial,
        );
        head.add(tuft);

        // Large luminous cat eyes
        addEllipsoid(head, 0.052, 0.068, 0.042, sign * 0.135, 0.04, 0.24, coreMaterial, 0, sign * 0.25, -sign * 0.2, 12, 10);
      }

      return { group, length };
    }

    default:
      return null;
  }
}
