import {
  BoxGeometry,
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
  createProfileLathe,
  createVariableTube,
  type PartBuildContext,
  R_HJ,
  R_JT,
} from '../geometryUtils';
import { addJointSleeve, addOpenJointCaps, addSolidStrut } from './jointHelpers';

export function buildArtificeJoint(variantId: string, ctx: PartBuildContext): BuiltPart | null {
  const { shellMaterial, accentMaterial, coreMaterial } = ctx;

  switch (variantId) {
    case 'twin-gears': {
      const length = 1.28;
      const group = new Group();

      // Solid central spindle sleeve bridging R_HJ to R_JT with a slim gear-clearance waist
      addJointSleeve(
        group,
        length,
        [
          [0.14, 0.24],
          [0.5, 0.18],
          [0.86, 0.22],
        ],
        shellMaterial,
      );
      group.add(createBevelCollar(0.06, R_HJ + 0.012, 0.025, accentMaterial));
      group.add(createBevelCollar(length - 0.06, R_JT + 0.012, 0.022, accentMaterial));

      // Lower & upper counter-rotating horizontal crown cogs
      const crownConfigs = [
        { y: 0.34, speed: 0.6, radius: 0.37 },
        { y: 0.94, speed: -0.6, radius: 0.35 },
      ];
      for (const cfg of crownConfigs) {
        const cogGroup = new Group();
        cogGroup.position.y = cfg.y;
        cogGroup.userData.animate = 'gear';
        cogGroup.userData.axis = 'y';
        cogGroup.userData.speed = cfg.speed;
        group.add(cogGroup);

        cogGroup.add(new Mesh(new CylinderGeometry(cfg.radius, cfg.radius, 0.11, 24), shellMaterial));
        for (let i = 0; i < 12; i++) {
          const ang = (i / 12) * Math.PI * 2;
          const tooth = new Mesh(new BoxGeometry(0.085, 0.1, 0.06), accentMaterial);
          tooth.position.set(Math.cos(ang) * (cfg.radius + 0.02), 0, Math.sin(ang) * (cfg.radius + 0.02));
          tooth.rotation.y = -ang;
          cogGroup.add(tooth);
        }
      }

      // Twin side bevel gears mounted on horizontal axle stubs at ±X clear of the waist
      const midY = length * 0.5;
      const axle = new Mesh(new CylinderGeometry(0.042, 0.042, 0.84, 10), shellMaterial);
      axle.rotation.z = Math.PI / 2;
      axle.position.y = midY;
      group.add(axle);

      for (const sign of [-1, 1]) {
        const sideGear = new Group();
        sideGear.position.set(sign * 0.39, midY, 0);
        sideGear.userData.animate = 'gear';
        sideGear.userData.axis = 'x';
        sideGear.userData.speed = sign * 0.9;
        group.add(sideGear);

        const disc = new Mesh(new CylinderGeometry(0.19, 0.19, 0.085, 18), shellMaterial);
        disc.rotation.z = Math.PI / 2;
        sideGear.add(disc);

        const hubCap = new Mesh(new CylinderGeometry(0.072, 0.072, 0.115, 12), accentMaterial);
        hubCap.rotation.z = Math.PI / 2;
        sideGear.add(hubCap);

        for (let i = 0; i < 10; i++) {
          const ang = (i / 10) * Math.PI * 2;
          const tooth = new Mesh(new BoxGeometry(0.075, 0.065, 0.048), accentMaterial);
          tooth.position.set(0, Math.cos(ang) * 0.2, Math.sin(ang) * 0.2);
          tooth.rotation.x = ang;
          sideGear.add(tooth);
        }
      }
      return { group, length };
    }

    case 'tesla-coil': {
      const length = 1.3;
      const group = new Group();
      addOpenJointCaps(group, length, 0.22, 0.28, shellMaterial, accentMaterial);

      // 3 vertical conductive busbars physically bridging caps & resonator rings
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const bar = new Mesh(new CylinderGeometry(0.034, 0.038, length - 0.28, 10), shellMaterial);
        bar.position.set(Math.cos(a) * 0.33, length * 0.5, Math.sin(a) * 0.33);
        group.add(bar);
      }

      // 4 graduated stacked toroidal resonator rings physically bridged by the 3 busbars
      const ringSpecs = [
        { y: 0.34, r: 0.38, tube: 0.042 },
        { y: 0.54, r: 0.45, tube: 0.046 },
        { y: 0.76, r: 0.43, tube: 0.044 },
        { y: 0.96, r: 0.35, tube: 0.038 },
      ];
      for (let rIdx = 0; rIdx < ringSpecs.length; rIdx++) {
        const spec = ringSpecs[rIdx];
        group.add(createBevelCollar(spec.y, spec.r, spec.tube, shellMaterial, 12, 36));
        group.add(createBevelCollar(spec.y, spec.r + spec.tube * 0.75, 0.014, accentMaterial, 8, 36));
      }

      // Pulsing central arc-coil core column inside the resonator cage
      const arcCore = new Mesh(new CylinderGeometry(0.095, 0.11, length - 0.34, 14), coreMaterial);
      arcCore.position.y = length * 0.5;
      arcCore.userData.coreAnim = 'pulse';
      group.add(arcCore);

      return { group, length };
    }

    case 'gothic-arch': {
      const length = 1.36;
      const group = new Group();
      addOpenJointCaps(group, length, 0.22, 0.29, shellMaterial, accentMaterial);

      // 4 stepped flying buttresses & pointed cathedral lancet arches
      const pierCurves: CatmullRomCurve3[] = [];
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const cosA = Math.cos(a);
        const sinA = Math.sin(a);
        const pierCurve = new CatmullRomCurve3([
          new Vector3(cosA * 0.3, 0.16, sinA * 0.3),
          new Vector3(cosA * 0.48, length * 0.45, sinA * 0.48),
          new Vector3(cosA * 0.42, length * 0.74, sinA * 0.42),
          new Vector3(cosA * 0.26, length - 0.16, sinA * 0.26),
        ]);
        pierCurves.push(pierCurve);
        group.add(
          new Mesh(createVariableTube(pierCurve, 20, 8, (t) => 0.048 - t * 0.008), shellMaterial),
        );
      }

      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const midA = a + Math.PI / 4;
        const pSpringL = pierCurves[i].getPointAt(0.28);
        const pSpringR = pierCurves[(i + 1) % 4].getPointAt(0.28);
        const apexPos = new Vector3(Math.cos(midA) * 0.43, length * 0.72, Math.sin(midA) * 0.43);

        // Two clean pointed gothic half-arches meeting at apexPos (zero overshoot)
        for (const pSpring of [pSpringL, pSpringR]) {
          const halfArch = new CatmullRomCurve3([
            pSpring,
            pSpring.clone().lerp(apexPos, 0.55).add(new Vector3(0, 0.06, 0)),
            apexPos,
          ]);
          group.add(
            new Mesh(createVariableTube(halfArch, 12, 8, () => 0.026), accentMaterial),
          );
        }

        // Rib connecting arch apex cleanly to upper cathedral cap
        const topTie = new CatmullRomCurve3([
          apexPos,
          new Vector3(Math.cos(midA) * 0.26, length - 0.16, Math.sin(midA) * 0.26),
        ]);
        group.add(new Mesh(createVariableTube(topTie, 8, 6, () => 0.022), accentMaterial));

        // Glowing rose-tracery medallion seated beneath each arch apex
        const rose = new Mesh(new OctahedronGeometry(0.052, 0), coreMaterial);
        rose.position.set(Math.cos(midA) * 0.37, length * 0.56, Math.sin(midA) * 0.37);
        group.add(rose);
      }

      // Inner central structural core column
      const lancetSpine = new Mesh(new CylinderGeometry(0.11, 0.13, length - 0.34, 8), coreMaterial);
      lancetSpine.position.y = length * 0.5;
      group.add(lancetSpine);

      return { group, length };
    }

    case 'chain-collar': {
      const length = 1.18;
      const group = new Group();
      addJointSleeve(
        group,
        length,
        [
          [0.18, 0.34],
          [0.5, 0.31],
          [0.82, 0.26],
        ],
        shellMaterial,
      );

      // Thick riveted bottom & top collar flanges
      group.add(createBevelCollar(0.12, 0.37, 0.04, shellMaterial));
      group.add(createBevelCollar(length - 0.12, 0.31, 0.036, shellMaterial));
      group.add(createBevelCollar(0.12, 0.39, 0.016, accentMaterial));
      group.add(createBevelCollar(length - 0.12, 0.33, 0.016, accentMaterial));

      // Two offset rows of interlocking forged chain links cinched tightly around the sleeve
      const rows = [
        { y: 0.42, r: 0.35, count: 10, offset: 0, linkR: 0.105 },
        { y: 0.74, r: 0.33, count: 10, offset: Math.PI / 10, linkR: 0.098 },
      ];
      for (const row of rows) {
        for (let i = 0; i < row.count; i++) {
          const a = (i / row.count) * Math.PI * 2 + row.offset;
          const link = new Mesh(
            new TorusGeometry(row.linkR, 0.032, 10, 20),
            i % 2 === 0 ? shellMaterial : accentMaterial,
          );
          link.scale.set(1.25, 0.85, 1);
          link.position.set(Math.cos(a) * row.r, row.y, Math.sin(a) * row.r);
          link.rotation.y = -a + Math.PI / 2;
          link.rotation.x = i % 2 === 0 ? 0.48 : -0.48;
          group.add(link);
        }
      }

      // Rivet studs on bottom/top flanges
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const rivet = new Mesh(new SphereGeometry(0.026, 8, 6), accentMaterial);
        rivet.position.set(Math.cos(a) * 0.395, 0.12, Math.sin(a) * 0.395);
        group.add(rivet);
      }
      return { group, length };
    }

    case 'iris-aperture': {
      const length = 1.1;
      const group = new Group();
      addJointSleeve(
        group,
        length,
        [
          [0.2, 0.38],
          [0.44, 0.44],
          [0.64, 0.42],
          [0.86, 0.27],
        ],
        shellMaterial,
      );

      // Expanded optical aperture housing ring + perimeter bolts
      const housingY = length * 0.5;
      const housing = new Mesh(new CylinderGeometry(0.49, 0.49, 0.22, 24), shellMaterial);
      housing.position.y = housingY;
      group.add(housing);

      group.add(createBevelCollar(housingY - 0.11, 0.495, 0.024, accentMaterial));
      group.add(createBevelCollar(housingY + 0.11, 0.495, 0.024, accentMaterial));

      // 8 perimeter optical bolts around the housing
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const bolt = new Mesh(new CylinderGeometry(0.028, 0.028, 0.04, 6), accentMaterial);
        bolt.rotation.z = Math.PI / 2;
        bolt.rotation.y = -a;
        bolt.position.set(Math.cos(a) * 0.505, housingY, Math.sin(a) * 0.505);
        group.add(bolt);
      }

      // 8 overlapping curved shutter blades recessed strictly inside the housing rim (r <= 0.45)
      for (let i = 0; i < 8; i++) {
        const a0 = (i / 8) * Math.PI * 2;
        const a1 = a0 + 0.62;
        const bladeCurve = new CatmullRomCurve3([
          new Vector3(Math.cos(a0) * 0.43, housingY + 0.105, Math.sin(a0) * 0.43),
          new Vector3(Math.cos((a0 + a1) * 0.5) * 0.37, housingY + 0.145, Math.sin((a0 + a1) * 0.5) * 0.37),
          new Vector3(Math.cos(a1) * 0.29, housingY + 0.18, Math.sin(a1) * 0.29),
        ]);
        group.add(
          new Mesh(
            createVariableTube(bladeCurve, 12, 8, (t) => 0.026 * (1 - t * 0.35)),
            i % 2 === 0 ? shellMaterial : accentMaterial,
          ),
        );
      }

      // Glowing optical lens ring tucked under the shutter edge
      group.add(createBevelCollar(housingY + 0.18, 0.29, 0.022, coreMaterial));

      return { group, length };
    }

    case 'ribcage-collar': {
      const length = 1.34;
      const group = new Group();
      addOpenJointCaps(group, length, 0.22, 0.27, shellMaterial, accentMaterial);

      // Dorsal spine column at -Z and front sternum bridge at +Z
      addSolidStrut(
        group,
        [
          new Vector3(0, 0.16, -0.26),
          new Vector3(0, length * 0.5, -0.34),
          new Vector3(0, length - 0.16, -0.24),
        ],
        () => 0.068,
        shellMaterial,
        16,
        10,
      );
      addSolidStrut(
        group,
        [
          new Vector3(0, 0.16, 0.26),
          new Vector3(0, length * 0.5, 0.34),
          new Vector3(0, length - 0.16, 0.24),
        ],
        (t) => 0.042 + Math.sin(t * Math.PI) * 0.015,
        shellMaterial,
        16,
        10,
      );

      // Spine vertebrae ridge bumps along -Z
      for (let v = 0; v < 5; v++) {
        const vy = 0.28 + v * 0.19;
        const bump = new Mesh(new SphereGeometry(0.052, 8, 6), accentMaterial);
        bump.position.set(0, vy, -0.36 - Math.sin((v / 4) * Math.PI) * 0.04);
        group.add(bump);
      }

      // 4 pairs of curved skeletal ribs wrapping from spine (-Z) around ±X to sternum (+Z)
      const ribYs = [0.36, 0.54, 0.72, 0.9];
      for (let r = 0; r < ribYs.length; r++) {
        const y = ribYs[r];
        const flare = 0.4 + Math.sin(((r + 0.6) / ribYs.length) * Math.PI) * 0.12;
        for (const sign of [-1, 1]) {
          const ribCurve = new CatmullRomCurve3([
            new Vector3(0, y + 0.04, -0.32),
            new Vector3(sign * flare * 0.82, y + 0.02, -0.18),
            new Vector3(sign * flare, y - 0.02, 0.04),
            new Vector3(sign * flare * 0.68, y - 0.04, 0.26),
            new Vector3(0, y - 0.05, 0.33),
          ]);
          group.add(
            new Mesh(
              createVariableTube(ribCurve, 22, 8, (t) => 0.036 - Math.abs(t - 0.5) * 0.012),
              shellMaterial,
            ),
          );
        }
      }

      // Pulsing heart-ember orb housed inside the ribcage
      const heart = new Mesh(new SphereGeometry(0.16, 18, 14), coreMaterial);
      heart.scale.set(0.9, 1.25, 0.9);
      heart.position.y = length * 0.5;
      heart.userData.coreAnim = 'pulse';
      group.add(heart);

      return { group, length };
    }

    case 'alchemical-vial': {
      const length = 1.34;
      const group = new Group();
      addOpenJointCaps(group, length, 0.22, 0.29, shellMaterial, accentMaterial);

      // Glowing central elixir chamber column + rising luminous bubbles
      const chamber = new Mesh(
        createProfileLathe(length - 0.38, [
          [0, 0.21],
          [0.2, 0.23],
          [0.8, 0.21],
          [1, 0.19],
        ]),
        coreMaterial,
      );
      chamber.position.y = 0.19;
      chamber.userData.coreAnim = 'pulse';
      group.add(chamber);

      // 4 strapped metallic cage bands around the vial
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const cosA = Math.cos(a);
        const sinA = Math.sin(a);
        const strap = new Mesh(new CylinderGeometry(0.026, 0.028, length - 0.32, 8), shellMaterial);
        strap.position.set(cosA * 0.27, length * 0.5, sinA * 0.27);
        group.add(strap);
      }

      // Equatorial brass-style manifold hoop
      group.add(createBevelCollar(length * 0.5, 0.285, 0.024, accentMaterial));

      // Twin curved external pressure pipes on ±X with elbow collars
      for (const sign of [-1, 1]) {
        addSolidStrut(
          group,
          [
            new Vector3(sign * 0.29, 0.18, 0),
            new Vector3(sign * 0.48, 0.3, 0),
            new Vector3(sign * 0.49, length * 0.5, 0),
            new Vector3(sign * 0.46, length - 0.3, 0),
            new Vector3(sign * 0.25, length - 0.18, 0),
          ],
          () => 0.036,
          shellMaterial,
          24,
          10,
        );

        for (const yValve of [0.34, length - 0.34]) {
          const valve = new Mesh(new TorusGeometry(0.048, 0.016, 8, 14), accentMaterial);
          valve.rotation.x = Math.PI / 2;
          valve.position.set(sign * 0.48, yValve, 0);
          group.add(valve);
        }
      }

      return { group, length };
    }

    default:
      return null;
  }
}
