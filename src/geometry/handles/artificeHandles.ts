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
  createParametricShaftGeometry,
  createProfileLathe,
  createVariableTube,
  type PartBuildContext,
  R_HJ,
  R_PH,
} from '../geometryUtils';
import { addHandleCaps, lerpHandleRadius } from './handleHelpers';

export function buildArtificeHandle(variantId: string, ctx: PartBuildContext): BuiltPart | null {
  const { shellMaterial, accentMaterial, coreMaterial } = ctx;

  switch (variantId) {
    case 'alchemical-vial': {
      const length = 4.3;
      const group = new Group();

      addHandleCaps(group, length, 0.36, 0.29, shellMaterial, accentMaterial);

      // Continuous pressurized glowing elixir column bridging cap to cap
      const elixir = new Mesh(
        new CylinderGeometry(0.19, 0.2, length - 0.44, 22),
        coreMaterial,
      );
      elixir.position.y = length * 0.5;
      group.add(elixir);

      // Sculpted bubble blisters merged directly onto the elixir column surface (zero floating bits)
      for (let i = 0; i < 12; i++) {
        const y = 0.55 + (i / 11) * (length - 1.1);
        const a = i * 2.25;
        const rCol = 0.165;
        const rBub = 0.044 + (i % 3) * 0.012;
        const bubble = new Mesh(new SphereGeometry(rBub, 10, 8), coreMaterial);
        bubble.position.set(Math.cos(a) * rCol, y, Math.sin(a) * rCol);
        group.add(bubble);
      }

      // Coiled brass/accent condenser spiral hugging the elixir column from bottom cap to top cap
      const coilPts: Vector3[] = [];
      const coilSteps = 110;
      const turns = 6;
      for (let i = 0; i <= coilSteps; i++) {
        const u = i / coilSteps;
        const y = 0.28 + u * (length - 0.56);
        const ang = u * Math.PI * 2 * turns;
        const r = 0.245;
        coilPts.push(new Vector3(Math.cos(ang) * r, y, Math.sin(ang) * r));
      }
      group.add(
        new Mesh(createVariableTube(new CatmullRomCurve3(coilPts), 120, 8, () => 0.018), accentMaterial),
      );

      // 4 bolted longitudinal tie-rods bracing bottom cap to top cap
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const rod = new Mesh(
          new CylinderGeometry(0.028, 0.028, length - 0.38, 10),
          shellMaterial,
        );
        rod.position.set(Math.cos(a) * 0.335, length * 0.5, Math.sin(a) * 0.335);
        group.add(rod);
      }

      // 2 horizontal clamp bands intersecting all 4 tie-rods
      for (const clampT of [0.35, 0.65]) {
        group.add(createBevelCollar(clampT * length, 0.335, 0.026, accentMaterial, 10, 36));
      }

      return { group, length };
    }

    case 'forged-chain': {
      const length = 4.25;
      const group = new Group();

      addHandleCaps(group, length, 0.32, 0.25, shellMaterial, accentMaterial);

      // Continuous central forged iron spine bridging both caps inside the chain
      const spine = new Mesh(
        new CylinderGeometry(0.13, 0.135, length - 0.36, 14),
        shellMaterial,
      );
      spine.position.y = length * 0.5;
      group.add(spine);

      // 9 heavy alternating perpendicular oval forged links physically interlocking & welded to caps
      const links = 9;
      for (let i = 0; i < links; i++) {
        const u = i / (links - 1);
        const y = 0.44 + u * (length - 0.88);
        const link = new Mesh(
          new TorusGeometry(0.24, 0.062, 12, 24),
          i % 2 === 0 ? shellMaterial : accentMaterial,
        );
        link.scale.set(0.92, 1.38, 1);
        link.position.y = y;
        link.rotation.y = (i % 2) * (Math.PI / 2);
        group.add(link);
      }

      return { group, length };
    }

    case 'clockwork-piston': {
      const length = 4.35;
      const group = new Group();

      addHandleCaps(group, length, 0.34, 0.28, shellMaterial, accentMaterial);

      // Continuous central steel axle spanning bottom cap to top cap
      const axle = new Mesh(
        new CylinderGeometry(0.115, 0.115, length - 0.4, 16),
        shellMaterial,
      );
      axle.position.y = length * 0.5;
      group.add(axle);

      // Continuous coiled brass compression spring around the central axle
      const springPts: Vector3[] = [];
      const springSteps = 120;
      const springTurns = 7.5;
      for (let i = 0; i <= springSteps; i++) {
        const u = i / springSteps;
        const y = 0.24 + u * (length - 0.48);
        const ang = u * Math.PI * 2 * springTurns;
        springPts.push(new Vector3(Math.cos(ang) * 0.19, y, Math.sin(ang) * 0.19));
      }
      group.add(
        new Mesh(createVariableTube(new CatmullRomCurve3(springPts), 130, 8, () => 0.022), accentMaterial),
      );

      // Twin opposing hydraulic piston assemblies at ±X bridging cap to cap
      for (const sign of [-1, 1]) {
        const px = sign * 0.31;
        // Upper cylinder barrel anchored into top cap
        const barrel = new Mesh(new CylinderGeometry(0.056, 0.056, length * 0.48, 14), shellMaterial);
        barrel.position.set(px, length * 0.72, 0);
        group.add(barrel);

        // Barrel sleeve collar
        const sleeve = new Mesh(new CylinderGeometry(0.072, 0.072, 0.16, 14), accentMaterial);
        sleeve.position.set(px, length * 0.5, 0);
        group.add(sleeve);

        // Lower plunger rod anchored into bottom cap and extending inside upper barrel
        const plunger = new Mesh(new CylinderGeometry(0.032, 0.032, length * 0.5, 12), accentMaterial);
        plunger.position.set(px, length * 0.32, 0);
        group.add(plunger);
      }

      // Rear structural backbone rail at -Z bridging cap to cap
      const backRail = new Mesh(new CylinderGeometry(0.044, 0.044, length - 0.38, 12), shellMaterial);
      backRail.position.set(0, length * 0.5, -0.29);
      group.add(backRail);

      // 2 cross-axles at +Z carrying rotating clockwork spur gears
      const gearConfigs = [
        { y: length * 0.36, speed: 0.75, r: 0.17 },
        { y: length * 0.64, speed: -0.75, r: 0.16 },
      ];
      for (const cfg of gearConfigs) {
        const pin = new Mesh(new CylinderGeometry(0.028, 0.028, 0.28, 10), shellMaterial);
        pin.rotation.x = Math.PI / 2;
        pin.position.set(0, cfg.y, 0.14);
        group.add(pin);

        const gearGroup = new Group();
        gearGroup.position.set(0, cfg.y, 0.25);
        gearGroup.userData.animate = 'gear';
        gearGroup.userData.axis = 'z';
        gearGroup.userData.speed = cfg.speed;
        group.add(gearGroup);

        const disc = new Mesh(new CylinderGeometry(cfg.r, cfg.r, 0.075, 18), shellMaterial);
        disc.rotation.x = Math.PI / 2;
        gearGroup.add(disc);

        const hub = new Mesh(new CylinderGeometry(0.055, 0.055, 0.1, 12), accentMaterial);
        hub.rotation.x = Math.PI / 2;
        gearGroup.add(hub);

        for (let t = 0; t < 10; t++) {
          const a = (t / 10) * Math.PI * 2;
          const tooth = new Mesh(new BoxGeometry(0.055, 0.05, 0.068), accentMaterial);
          tooth.position.set(Math.cos(a) * (cfg.r + 0.015), Math.sin(a) * (cfg.r + 0.015), 0);
          tooth.rotation.z = a;
          gearGroup.add(tooth);
        }
      }

      return { group, length };
    }

    case 'organ-pipes': {
      const length = 4.3;
      const group = new Group();

      // Continuous solid inner core + windchest bottom cap + crown top cap
      const coreCol = new Mesh(
        createProfileLathe(length, [
          [0, R_PH],
          [0.08, R_PH * 1.03],
          [0.12, 0.24],
          [0.88, 0.23],
          [0.92, R_HJ * 1.03],
          [1, R_HJ],
        ]),
        shellMaterial,
      );
      group.add(coreCol);

      // 10 vertical acoustic pipes rooted in the bottom windchest, cinched by retaining bands
      const pipes = 10;
      for (let i = 0; i < pipes; i++) {
        const a = (i / pipes) * Math.PI * 2;
        const isLong = i % 2 === 0 || i === 3;
        const pipeH = isLong ? length - 0.36 : length * (0.64 + (i % 3) * 0.08);
        const pipeR = 0.064;
        const orbit = 0.265;
        const px = Math.cos(a) * orbit;
        const pz = Math.sin(a) * orbit;

        const pipe = new Mesh(new CylinderGeometry(pipeR, pipeR, pipeH, 14), shellMaterial);
        pipe.position.set(px, 0.18 + pipeH * 0.5, pz);
        group.add(pipe);

        // Beveled accent collar near pipe windway mouth & top lip
        const mouth = new Mesh(new CylinderGeometry(pipeR * 1.14, pipeR * 1.14, 0.08, 14), accentMaterial);
        mouth.position.set(px, 0.55, pz);
        group.add(mouth);

        if (!isLong) {
          const capRim = new Mesh(new CylinderGeometry(pipeR * 1.12, pipeR * 1.12, 0.06, 14), accentMaterial);
          capRim.position.set(px, 0.18 + pipeH - 0.02, pz);
          group.add(capRim);
        }
      }

      // Retaining brass straps cinching all pipes tightly together
      group.add(createBevelCollar(0.12 * length, 0.34, 0.032, accentMaterial));
      group.add(createBevelCollar(0.36 * length, 0.335, 0.026, accentMaterial));
      group.add(createBevelCollar(0.6 * length, 0.335, 0.026, accentMaterial));
      group.add(createBevelCollar(0.9 * length, 0.325, 0.03, accentMaterial));
      return { group, length };
    }

    case 'telescoping-spyglass': {
      const length = 4.25;
      const group = new Group();

      // Single continuous precision-stepped draw-tube lathe profile (4 tiers)
      const spyglass = new Mesh(
        createProfileLathe(
          length,
          [
            [0, R_PH],
            [0.05, 0.39],
            [0.24, 0.385],
            [0.255, 0.355],
            [0.49, 0.352],
            [0.505, 0.328],
            [0.74, 0.325],
            [0.755, 0.304],
            [0.94, 0.302],
            [0.97, R_HJ * 1.03],
            [1, R_HJ],
          ],
          44,
        ),
        shellMaterial,
      );
      group.add(spyglass);

      // Knurled focusing grip collars at each tier step
      const steps = [
        { t: 0.24, r: 0.388 },
        { t: 0.49, r: 0.355 },
        { t: 0.74, r: 0.328 },
      ];
      for (const st of steps) {
        const y = st.t * length;
        group.add(createBevelCollar(y, st.r, 0.02, accentMaterial, 10, 40));
        // Knurl ribs around collar
        for (let k = 0; k < 20; k++) {
          const ka = (k / 20) * Math.PI * 2;
          const knurl = new Mesh(new BoxGeometry(0.022, 0.14, 0.026), accentMaterial);
          knurl.position.set(Math.cos(ka) * (st.r + 0.006), y - 0.06, Math.sin(ka) * (st.r + 0.006));
          knurl.rotation.y = -ka;
          group.add(knurl);
        }
      }

      // Etched brass vernier calibration scale bar running flush along +Z
      const scaleBar = new Mesh(new BoxGeometry(0.045, length * 0.72, 0.04), accentMaterial);
      scaleBar.position.set(0, length * 0.5, 0.315);
      group.add(scaleBar);

      group.add(createBevelCollar(0.05 * length, 0.39, 0.025, accentMaterial));
      group.add(createBevelCollar(0.95 * length, R_HJ + 0.015, 0.022, accentMaterial));
      return { group, length };
    }

    case 'cryptex-tumbler': {
      const length = 4.3;
      const group = new Group();

      addHandleCaps(group, length, 0.36, 0.26, shellMaterial, accentMaterial);

      // Continuous solid inner core barrel
      const innerBarrel = new Mesh(
        new CylinderGeometry(0.24, 0.24, length - 0.4, 24),
        shellMaterial,
      );
      innerBarrel.position.y = length * 0.5;
      group.add(innerBarrel);

      // 5 chunky rotating cipher tumbler drums seated around the core barrel
      const drums = 5;
      const span = length - 0.92;
      for (let d = 0; d < drums; d++) {
        const y = 0.68 + (d / (drums - 1)) * (span - 0.44);
        const drumGroup = new Group();
        drumGroup.position.y = y;
        drumGroup.userData.animate = 'gear';
        drumGroup.userData.axis = 'y';
        drumGroup.userData.speed = (d % 2 === 0 ? 1 : -1) * (0.22 + d * 0.04);
        group.add(drumGroup);

        const drumBody = new Mesh(new CylinderGeometry(0.352, 0.352, 0.44, 24), shellMaterial);
        drumGroup.add(drumBody);

        const topTrim = new Mesh(new CylinderGeometry(0.362, 0.362, 0.05, 24), accentMaterial);
        topTrim.position.y = 0.2;
        drumGroup.add(topTrim);

        const botTrim = new Mesh(new CylinderGeometry(0.362, 0.362, 0.05, 24), accentMaterial);
        botTrim.position.y = -0.2;
        drumGroup.add(botTrim);

        // 8 raised index notch ridges around the cipher wheel
        for (let k = 0; k < 8; k++) {
          const ka = (k / 8) * Math.PI * 2;
          const notch = new Mesh(new BoxGeometry(0.036, 0.24, 0.044), accentMaterial);
          notch.position.set(Math.cos(ka) * 0.355, 0, Math.sin(ka) * 0.355);
          notch.rotation.y = -ka;
          drumGroup.add(notch);
        }
      }

      // Heavy exterior longitudinal locking rail along +X anchored into solid end-cap lugs
      const railBar = new Mesh(new BoxGeometry(0.068, length - 0.34, 0.088), accentMaterial);
      railBar.position.set(0.41, length * 0.5, 0);
      group.add(railBar);

      for (const lugY of [0.22, length - 0.22]) {
        const lug = new Mesh(new BoxGeometry(0.24, 0.22, 0.14), shellMaterial);
        lug.position.set(0.32, lugY, 0);
        group.add(lug);

        const pin = new Mesh(new OctahedronGeometry(0.042, 0), coreMaterial);
        pin.position.set(0.44, lugY, 0);
        group.add(pin);
      }

      return { group, length };
    }

    case 'plate-lames': {
      const length = 4.25;
      const group = new Group();

      // Continuous dark undersleeve
      const sleeve = new Mesh(
        createProfileLathe(length, [
          [0, R_PH],
          [0.12, 0.29],
          [0.88, 0.275],
          [1, R_HJ],
        ]),
        shellMaterial,
      );
      group.add(sleeve);

      // 7 overlapping articulated gothic steel armor lames with sharp dorsal keel along +Z
      const lames = 7;
      const spanStart = 0.09;
      const spanEnd = 0.91;
      const step = (spanEnd - spanStart) / lames;

      for (let i = 0; i < lames; i++) {
        const tBot = spanStart + i * step - 0.025;
        const lameLen = (step + 0.055) * length;
        const baseR = lerpHandleRadius(tBot + step * 0.5) * 0.94;

        const lameGeom = createParametricShaftGeometry(lameLen, 14, 36, (lt, theta) => {
          // Each lame flares gently downward (lt=0 wider than lt=1) so it overlaps the plate below
          const flare = (1 - lt) * 0.055;
          // Sharp central dorsal armor keel at +Z (theta = PI/2) and subtle side flutes
          const keel = Math.pow(Math.max(0, Math.sin(theta)), 6) * 0.055;
          const dipY = Math.sin(theta) * 0.012;
          return baseR + flare + keel + dipY;
        });
        const lame = new Mesh(lameGeom, shellMaterial);
        lame.position.y = tBot * length;
        group.add(lame);

        // Paired brass armor rivets seated on both flanks of each lame
        const rivetY = (tBot + step * 0.45) * length;
        const rivetR = baseR + 0.036;
        for (const rAng of [0.15, Math.PI - 0.15, -0.5, Math.PI + 0.5]) {
          const rivet = new Mesh(new SphereGeometry(0.024, 8, 6), accentMaterial);
          rivet.position.set(Math.cos(rAng) * rivetR, rivetY, Math.sin(rAng) * rivetR);
          group.add(rivet);
        }
      }

      group.add(createBevelCollar(0.09 * length, R_PH + 0.022, 0.03, accentMaterial));
      group.add(createBevelCollar(0.91 * length, R_HJ + 0.022, 0.028, accentMaterial));
      return { group, length };
    }

    default:
      return null;
  }
}
