import {
  BoxGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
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
  createParametricShaftGeometry,
  createProfileLathe,
  createSerpentHead,
  createVariableTube,
  type PartBuildContext,
  R_JT,
} from '../geometryUtils';
import { addTipShaft, addTipStrut, createSplineExtrudeMesh, taperTipRadius } from './tipHelpers';

export function buildArtificeTip(variantId: string, ctx: PartBuildContext): BuiltPart | null {
  const { shellMaterial, accentMaterial, coreMaterial } = ctx;

  switch (variantId) {
    case 'tesla-emitter-tip': {
      const shaftLen = 5.75;
      const length = 7.65;
      const group = new Group();

      // Ribbed brass shaft (y = 0..5.75)
      const shaft = new Mesh(
        createParametricShaftGeometry(shaftLen, 56, 32, (t) => {
          const base = taperTipRadius(t, 0.125);
          const rib = t > 0.12 && t < 0.88 ? Math.sin(t * Math.PI * 14) * 0.008 : 0;
          return base + rib;
        }),
        shellMaterial,
      );
      group.add(shaft);
      group.add(createBevelCollar(shaftLen, 0.14, 0.025, accentMaterial));

      // Tight helical copper winding along shaft (y = 1.0..5.55)
      const coilPts: Vector3[] = [];
      const coilSteps = 120;
      const turns = 12;
      for (let i = 0; i <= coilSteps; i++) {
        const u = i / coilSteps;
        const y = 1.0 + u * 4.55;
        const t = y / shaftLen;
        const ang = u * Math.PI * 2 * turns;
        const r = taperTipRadius(t, 0.125) + 0.012;
        coilPts.push(new Vector3(Math.cos(ang) * r, y, Math.sin(ang) * r));
      }
      group.add(
        new Mesh(createVariableTube(new CatmullRomCurve3(coilPts), 140, 8, () => 0.014), accentMaterial),
      );

      // Continuous central insulator core wide enough to enclose inner core up to 86% length
      const insStart = 5.65;
      const insEnd = 7.52;
      const insLen = insEnd - insStart;
      const insulator = new Mesh(new CylinderGeometry(0.078, 0.095, insLen, 18), shellMaterial);
      insulator.position.y = insStart + insLen * 0.5;
      group.add(insulator);

      // 5 graduated horizontal toroidal resonator discs (y = 5.95..7.15)
      const discs = 5;
      const discYs: number[] = [];
      const discRs: number[] = [];
      for (let d = 0; d < discs; d++) {
        const u = d / (discs - 1);
        const y = 5.95 + u * 1.2;
        const r = 0.26 * (1 - u) + 0.16 * u;
        discYs.push(y);
        discRs.push(r);
        group.add(createBevelCollar(y, r, 0.021, accentMaterial, 10, 28));

        const plate = new Mesh(new CylinderGeometry(r, r, 0.02, 20), shellMaterial);
        plate.position.y = y;
        group.add(plate);
      }

      // 4 tapered copper busbars bridging lower collar through all resonator discs to top socket
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const cosA = Math.cos(a);
        const sinA = Math.sin(a);
        addTipStrut(
          group,
          [
            new Vector3(cosA * 0.12, 5.7, sinA * 0.12),
            new Vector3(cosA * discRs[0], discYs[0], sinA * discRs[0]),
            new Vector3(cosA * discRs[4], discYs[4], sinA * discRs[4]),
            new Vector3(cosA * 0.078, 7.46, sinA * 0.078),
          ],
          (u) => 0.02 * (1 - u * 0.35),
          accentMaterial,
          24,
          8,
        );
      }

      group.add(createBevelCollar(7.44, 0.09, 0.02, accentMaterial));

      // Glowing high-voltage discharge orb seated directly on top socket
      const dischargeOrb = new Mesh(new SphereGeometry(0.11, 20, 16), coreMaterial);
      dischargeOrb.position.y = 7.54;
      dischargeOrb.userData.coreAnim = 'pulse';
      group.add(dischargeOrb);

      return { group, length, tipLocalPos: new Vector3(0, 7.54, 0) };
    }

    case 'spyglass-lens-tip': {
      const length = 7.35;
      const barrelLen = 7.18;
      const group = new Group();

      // Continuous 5-tier stepped telescoping lathe barrel flaring into optical lens bezel
      const barrel = new Mesh(
        createProfileLathe(
          barrelLen,
          [
            [0, R_JT],
            [0.2, 0.215],
            [0.21, 0.185],
            [0.42, 0.172],
            [0.43, 0.148],
            [0.64, 0.138],
            [0.65, 0.118],
            [0.84, 0.11],
            [0.85, 0.095],
            [0.95, 0.105],
            [0.97, 0.155],
            [1, 0.15],
          ],
          36,
        ),
        shellMaterial,
      );
      group.add(barrel);

      // Knurled accent collars at each telescoping tier step
      const steps = [
        { t: 0.2, r: 0.218 },
        { t: 0.42, r: 0.175 },
        { t: 0.64, r: 0.141 },
        { t: 0.84, r: 0.113 },
      ];
      for (const st of steps) {
        group.add(createBevelCollar(st.t * barrelLen, st.r, 0.018, accentMaterial, 10, 32));
      }

      // Optical bezel rim
      group.add(createBevelCollar(barrelLen - 0.04, 0.158, 0.022, accentMaterial));

      // Convex glowing focusing lens dome seated deeply inside the bezel
      const lens = new Mesh(new SphereGeometry(0.132, 20, 14), coreMaterial);
      lens.scale.set(1, 1.38, 1);
      lens.position.y = 7.16;
      group.add(lens);

      // 3 exterior brass caliper brackets anchored at y = 6.4 and clasping the outer bezel rim
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const cosA = Math.cos(a);
        const sinA = Math.sin(a);
        addTipStrut(
          group,
          [
            new Vector3(cosA * 0.095, 6.4, sinA * 0.095),
            new Vector3(cosA * 0.168, 6.82, sinA * 0.168),
            new Vector3(cosA * 0.155, 7.16, sinA * 0.155),
          ],
          0.018,
          accentMaterial,
          14,
          8,
        );
      }

      return { group, length, tipLocalPos: new Vector3(0, length, 0) };
    }

    case 'alchemical-pipette': {
      const shaftLen = 4.85;
      const length = 7.5;
      const group = new Group();

      addTipShaft(group, shaftLen, 0.125, shellMaterial, 40, 32);

      // Lower and upper brass manifold caps
      const lowerCap = new Mesh(
        createProfileLathe(0.25, [
          [0, 0.125],
          [0.4, 0.17],
          [1, 0.155],
        ]),
        shellMaterial,
      );
      lowerCap.position.y = 4.8;
      group.add(lowerCap);
      group.add(createBevelCollar(4.92, 0.172, 0.02, accentMaterial));

      const upperCap = new Mesh(
        createProfileLathe(0.25, [
          [0, 0.15],
          [0.5, 0.16],
          [1, 0.115],
        ]),
        shellMaterial,
      );
      upperCap.position.y = 6.65;
      group.add(upperCap);
      group.add(createBevelCollar(6.76, 0.162, 0.02, accentMaterial));

      // Continuous glowing elixir capillary cylinder wide enough to enclose internal core
      const capLen = 1.8;
      const capillary = new Mesh(new CylinderGeometry(0.08, 0.086, capLen, 18), coreMaterial);
      capillary.position.y = 4.95 + capLen * 0.5;
      group.add(capillary);

      // 6 merged bubble blisters directly on the capillary surface
      for (let i = 0; i < 6; i++) {
        const y = 5.2 + (i / 5) * 1.3;
        const a = i * 2.1;
        const bubble = new Mesh(new SphereGeometry(0.026 + (i % 2) * 0.008, 10, 8), coreMaterial);
        bubble.position.set(Math.cos(a) * 0.076, y, Math.sin(a) * 0.076);
        group.add(bubble);
      }

      // Helical brass condenser coil wrapping the capillary
      const coilPts: Vector3[] = [];
      const steps = 84;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const y = 5.0 + u * 1.7;
        const ang = u * Math.PI * 10;
        coilPts.push(new Vector3(Math.cos(ang) * 0.114, y, Math.sin(ang) * 0.114));
      }
      group.add(
        new Mesh(createVariableTube(new CatmullRomCurve3(coilPts), 96, 8, () => 0.012), accentMaterial),
      );

      // 3 vertical tie-rods bridging lower and upper manifold caps
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const rod = new Mesh(new CylinderGeometry(0.016, 0.016, 1.82, 8), shellMaterial);
        rod.position.set(Math.cos(a) * 0.145, 5.85, Math.sin(a) * 0.145);
        group.add(rod);
      }

      // Solid tapered dropper nozzle (y = 6.85..7.5)
      const nozzle = new Mesh(
        createParametricShaftGeometry(length - 6.85, 14, 24, (t) => 0.115 * (1 - t) + 0.015 * t),
        shellMaterial,
      );
      nozzle.position.y = 6.85;
      group.add(nozzle);
      group.add(createBevelCollar(7.15, 0.07, 0.016, accentMaterial));

      return { group, length, tipLocalPos: new Vector3(0, length, 0) };
    }

    case 'clockwork-escapement': {
      const shaftLen = 6.65;
      const length = 7.72;
      const group = new Group();

      // Precision-fluted shaft extending past 86% length
      const shaft = new Mesh(
        createParametricShaftGeometry(shaftLen, 48, 36, (t, theta) => {
          const base = taperTipRadius(t, 0.095);
          const fade = Math.sin(t * Math.PI);
          const flute = Math.sin(theta * 6) * 0.01 * fade;
          return base + flute;
        }),
        shellMaterial,
      );
      group.add(shaft);
      group.add(createBevelCollar(shaftLen, 0.112, 0.022, accentMaterial));

      // Twin symmetrical arched brass bridge arms (±X) bowing around y = 7.00
      const bridgeY = 7.0;
      for (const sign of [-1, 1]) {
        addTipStrut(
          group,
          [
            new Vector3(sign * 0.085, 6.62, 0),
            new Vector3(sign * 0.23, bridgeY, 0),
            new Vector3(sign * 0.068, 7.38, 0),
          ],
          0.026,
          shellMaterial,
          20,
          10,
        );
      }

      // Solid horizontal cross-axle spanning between both bridge arms at y = 7.00
      const axle = new Mesh(new CylinderGeometry(0.02, 0.02, 0.48, 10), accentMaterial);
      axle.rotation.z = Math.PI / 2;
      axle.position.y = bridgeY;
      group.add(axle);

      // Centered animated escapement gear group
      const gearGroup = new Group();
      gearGroup.position.y = bridgeY;
      gearGroup.userData.animate = 'gear';
      gearGroup.userData.axis = 'z';
      gearGroup.userData.speed = 0.85;
      group.add(gearGroup);

      const gearDisc = new Mesh(new CylinderGeometry(0.125, 0.125, 0.05, 18), shellMaterial);
      gearDisc.rotation.x = Math.PI / 2;
      gearGroup.add(gearDisc);

      for (let t = 0; t < 10; t++) {
        const a = (t / 10) * Math.PI * 2;
        const tooth = new Mesh(new BoxGeometry(0.04, 0.032, 0.044), accentMaterial);
        tooth.position.set(Math.cos(a) * 0.14, Math.sin(a) * 0.14, 0);
        tooth.rotation.z = a;
        gearGroup.add(tooth);
      }

      const gearJewel = new Mesh(new OctahedronGeometry(0.048, 0), coreMaterial);
      gearJewel.scale.set(1, 1, 0.7);
      gearGroup.add(gearJewel);

      // Solid turned pendulum-pointer finial (y = 7.34..7.72)
      const finial = new Mesh(
        createParametricShaftGeometry(length - 7.34, 14, 24, (t) => 0.086 * (1 - t) + 0.008 * t),
        shellMaterial,
      );
      finial.position.y = 7.34;
      group.add(finial);
      group.add(createBevelCollar(7.37, 0.084, 0.018, accentMaterial));

      return { group, length, tipLocalPos: new Vector3(0, length, 0) };
    }

    case 'tuning-fork-tip': {
      const shaftLen = 6.65;
      const length = 7.72;
      const group = new Group();

      addTipShaft(group, shaftLen, 0.095, shellMaterial, 44, 32);

      // 4 spaced harmonic chime-rings along the shaft
      for (let i = 1; i <= 4; i++) {
        const t = i / 5;
        group.add(createBevelCollar(t * shaftLen, taperTipRadius(t, 0.095) + 0.008, 0.018, accentMaterial));
      }

      // Solid U-yoke saddle at y = 6.65..6.90
      const yokeCurve = new CatmullRomCurve3([
        new Vector3(-0.16, 6.9, 0),
        new Vector3(-0.145, 6.72, 0),
        new Vector3(0, 6.65, 0),
        new Vector3(0.145, 6.72, 0),
        new Vector3(0.16, 6.9, 0),
      ]);
      group.add(new Mesh(createVariableTube(yokeCurve, 24, 10, () => 0.042), shellMaterial));

      // Twin parallel beveled tuning tines (±X = ±0.155, y = 6.76..7.72)
      for (const sign of [-1, 1]) {
        const tineCurve = new CatmullRomCurve3([
          new Vector3(sign * 0.155, 6.76, 0),
          new Vector3(sign * 0.155, 7.25, 0),
          new Vector3(sign * 0.15, length, 0),
        ]);
        group.add(
          new Mesh(
            createBladeTube(
              tineCurve,
              20,
              (u) => 0.032 * (1 - u * 0.35),
              (u) => 0.044 * (1 - u * 0.35),
            ),
            shellMaterial,
          ),
        );
      }

      // Solid central pedestal post supporting seated glowing harmonic resonator crystal
      addTipStrut(
        group,
        [new Vector3(0, 6.6, 0), new Vector3(0, 7.06, 0)],
        0.04,
        accentMaterial,
        8,
        10,
      );
      const resonator = new Mesh(new OctahedronGeometry(0.095, 0), coreMaterial);
      resonator.scale.set(0.85, 1.5, 0.85);
      resonator.position.y = 7.14;
      resonator.userData.coreAnim = 'pulse';
      group.add(resonator);

      return { group, length, tipLocalPos: new Vector3(0, 7.35, 0) };
    }

    case 'caduceus-scepter-tip': {
      const length = 7.65;
      const shaftLen = 6.72;
      const group = new Group();

      // Smoothly turned heraldic staff tapering from R_JT to 0.092 at y = 6.72 (past 86% core end)
      addTipShaft(group, shaftLen, 0.092, shellMaterial, 52, 32);

      const midY = 3.85;
      const midR = taperTipRadius(midY / shaftLen, 0.092);
      group.add(createBevelCollar(0.28, R_JT + 0.004, 0.022, accentMaterial));
      group.add(createBevelCollar(midY, midR + 0.012, 0.022, accentMaterial));
      group.add(createBevelCollar(shaftLen, 0.105, 0.022, accentMaterial));

      // Flared chalice pedestal (y = 6.68..6.94) cradling the glowing crown orb
      const chalice = new Mesh(
        createProfileLathe(0.26, [
          [0, 0.092],
          [0.45, 0.142],
          [1, 0.128],
        ]),
        shellMaterial,
      );
      chalice.position.y = 6.68;
      group.add(chalice);

      const crownOrb = new Mesh(new SphereGeometry(0.145, 20, 16), coreMaterial);
      crownOrb.position.y = 7.04;
      crownOrb.userData.coreAnim = 'pulse';
      group.add(crownOrb);

      // Accent crown collar (y = 7.16) & crisp turned finial spire (y = 7.14..7.65)
      group.add(createBevelCollar(7.16, 0.088, 0.018, accentMaterial));
      const finial = new Mesh(
        createParametricShaftGeometry(length - 7.14, 14, 24, (t) => 0.08 * (1 - t) + 0.008 * t),
        shellMaterial,
      );
      finial.position.y = 7.14;
      group.add(finial);

      // Twin opposing caduceus serpents coiling from mid-shaft collar (3.85) to face each other under the orb
      for (const dir of [-1, 1]) {
        const pts: Vector3[] = [];
        const steps = 64;
        for (let i = 0; i <= steps; i++) {
          const u = i / steps;
          if (u <= 0.86) {
            const k = u / 0.86;
            const y = midY + k * (6.68 - midY);
            const r = taperTipRadius(y / shaftLen, 0.092) + 0.014;
            const ang = (dir === 1 ? 0 : Math.PI) + dir * k * Math.PI * 4.5;
            pts.push(new Vector3(Math.cos(ang) * r, y, Math.sin(ang) * r));
          } else {
            const k = (u - 0.86) / 0.14;
            const flare = Math.sin(k * Math.PI) * 0.055;
            const x = dir * (0.105 + flare + (0.145 - 0.105) * k);
            const y = 6.68 + k * 0.14;
            pts.push(new Vector3(x, y, 0));
          }
        }
        const snakeCurve = new CatmullRomCurve3(pts);
        group.add(
          new Mesh(
            createVariableTube(snakeCurve, 72, 10, (u) => 0.036 * (1 - u * 0.38)),
            shellMaterial,
          ),
        );

        // Sculpted serpent head facing inward toward the crown orb
        const headPos = snakeCurve.getPointAt(1);
        const tangent = new Vector3(-dir, 0.45, 0).normalize();
        const outward = new Vector3(0, 0, 1);
        group.add(createSerpentHead(headPos, tangent, outward, 0.56, shellMaterial, coreMaterial));
      }

      // Cohesive sculpted heraldic wings in the XY plane (±X) deeply rooted into the crown collar
      for (const sign of [-1, 1]) {
        const wingMesh = createSplineExtrudeMesh(
          [
            [sign * 0.08, 6.96],
            [sign * 0.34, 7.18],
            [sign * 0.60, 7.33],
            [sign * 0.78, 7.36],
            [sign * 0.66, 7.16],
            [sign * 0.56, 7.13],
            [sign * 0.54, 7.01],
            [sign * 0.42, 7.00],
            [sign * 0.40, 6.89],
            [sign * 0.28, 6.89],
            [sign * 0.26, 6.79],
            [sign * 0.10, 6.74],
          ],
          0.03,
          0.01,
          0.01,
          shellMaterial,
          24,
        );
        group.add(wingMesh);

        // Smooth tapered leading wing-arch framing the upper edge
        const archCurve = new CatmullRomCurve3([
          new Vector3(sign * 0.08, 6.94, 0),
          new Vector3(sign * 0.34, 7.18, 0),
          new Vector3(sign * 0.60, 7.33, 0),
          new Vector3(sign * 0.78, 7.36, 0),
        ]);
        group.add(
          new Mesh(
            createVariableTube(archCurve, 22, 10, (u) => 0.032 * (1 - u * 0.56)),
            accentMaterial,
          ),
        );

        // 3 delicate raised accent feather-rib tubes proud of the wing faces
        const featherTips: Array<[number, number]> = [
          [0.64, 7.18],
          [0.52, 7.04],
          [0.38, 6.92],
        ];
        for (const [fx, fy] of featherTips) {
          const ribCurve = new CatmullRomCurve3([
            new Vector3(sign * 0.14, 6.86, 0),
            new Vector3(sign * ((0.14 + fx) * 0.52), (6.86 + fy) * 0.5 + 0.03, 0),
            new Vector3(sign * fx, fy, 0),
          ]);
          group.add(
            new Mesh(
              createVariableTube(ribCurve, 12, 8, (u) => 0.02 - u * 0.008),
              accentMaterial,
            ),
          );
        }
      }

      return { group, length, tipLocalPos: new Vector3(0, length, 0) };
    }

    case 'hourglass-finial-tip': {
      const shaftLen = 6.65;
      const length = 7.72;
      const group = new Group();

      addTipShaft(group, shaftLen, 0.098, shellMaterial, 44, 32);

      // Solid lower and upper hourglass caps
      const lowerCap = new Mesh(
        createProfileLathe(0.18, [
          [0, 0.098],
          [0.45, 0.175],
          [1, 0.165],
        ]),
        shellMaterial,
      );
      lowerCap.position.y = 6.62;
      group.add(lowerCap);
      group.add(createBevelCollar(6.74, 0.178, 0.018, accentMaterial));

      const upperCap = new Mesh(
        createProfileLathe(0.18, [
          [0, 0.16],
          [0.55, 0.168],
          [1, 0.09],
        ]),
        shellMaterial,
      );
      upperCap.position.y = 7.22;
      group.add(upperCap);
      group.add(createBevelCollar(7.28, 0.17, 0.018, accentMaterial));

      // 4 slender vertical brass columns bridging lower cap to upper cap
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const col = new Mesh(new CylinderGeometry(0.018, 0.02, 0.62, 8), shellMaterial);
        col.position.set(Math.cos(a) * 0.155, 7.01, Math.sin(a) * 0.155);
        group.add(col);
      }

      // Twin continuous glowing conical sand bulbs meeting at waist collar (y = 7.01)
      const lowerBulb = new Mesh(
        createProfileLathe(0.29, [
          [0, 0.105],
          [0.5, 0.075],
          [0.92, 0.026],
          [1, 0.016],
        ]),
        coreMaterial,
      );
      lowerBulb.position.y = 6.72;
      group.add(lowerBulb);

      const upperBulb = new Mesh(
        createProfileLathe(0.29, [
          [0, 0.016],
          [0.08, 0.026],
          [0.5, 0.072],
          [1, 0.098],
        ]),
        coreMaterial,
      );
      upperBulb.position.y = 7.01;
      group.add(upperBulb);

      group.add(createBevelCollar(7.01, 0.048, 0.015, accentMaterial));
      const waistBead = new Mesh(new SphereGeometry(0.038, 12, 10), coreMaterial);
      waistBead.position.y = 7.01;
      waistBead.userData.coreAnim = 'pulse';
      group.add(waistBead);

      // Solid sundial gnomon needle finial rising from upper cap (y = 7.36..7.72)
      const gnomon = new Mesh(
        createParametricShaftGeometry(length - 7.36, 14, 24, (t) => 0.092 * (1 - t) + 0.008 * t),
        shellMaterial,
      );
      gnomon.position.y = 7.36;
      group.add(gnomon);

      return { group, length, tipLocalPos: new Vector3(0, length, 0) };
    }

    default:
      return null;
  }
}
