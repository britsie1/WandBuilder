import {
  CatmullRomCurve3,
  CylinderGeometry,
  Group,
  Mesh,
  OctahedronGeometry,
  Vector3,
} from 'three/webgpu';
import {
  type BuiltPart,
  createBevelCollar,
  createBladeTube,
  createFacetedShaft,
  createParametricShaftGeometry,
  createProfileLathe,
  createVariableTube,
  type PartBuildContext,
  R_JT,
} from '../geometryUtils';
import { addTipShaft, taperTipRadius } from './tipHelpers';

function piecewiseTaper(t: number, midR: number, endR: number, split = 0.86): number {
  if (t <= split) {
    const u = t / split;
    return R_JT * (1 - u) + midR * u;
  }
  const u = (t - split) / (1 - split);
  return midR * (1 - u) + endR * u;
}

export function buildBladeTip(variantId: string, ctx: PartBuildContext): BuiltPart | null {
  const { shellMaterial, accentMaterial, coreMaterial } = ctx;

  switch (variantId) {
    case 'rapier-estoc': {
      const length = 7.5;
      const group = new Group();

      const blade = new Mesh(
        createParametricShaftGeometry(length, 76, 48, (t, theta) => {
          const base = piecewiseTaper(t, 0.105, 0.016, 0.86);
          const blend = t < 0.12 ? t / 0.12 : 1;
          const tipFade = t > 0.88 ? (1 - t) / 0.12 : 1;
          const hollowGrind = (Math.pow(Math.abs(Math.cos(theta * 2)), 2.6) - 0.35) * 0.048;
          return Math.max(0.014, base + hollowGrind * blend * tipFade);
        }),
        shellMaterial,
      );
      group.add(blade);

      // Welded ricasso collar at y = 0.85 with twin swept parrying lugs rooted inside the collar
      const ricassoY = 0.85;
      const ricassoR = piecewiseTaper(ricassoY / length, 0.105, 0.016, 0.86);
      group.add(createBevelCollar(ricassoY, ricassoR + 0.012, 0.03, accentMaterial));
      group.add(createBevelCollar(0.24, R_JT + 0.005, 0.024, accentMaterial));

      for (const sign of [-1, 1]) {
        const lugCurve = new CatmullRomCurve3([
          new Vector3(sign * (ricassoR * 0.65), ricassoY - 0.04, 0),
          new Vector3(sign * (ricassoR + 0.14), ricassoY + 0.12, 0),
          new Vector3(sign * (ricassoR + 0.18), ricassoY + 0.34, 0),
        ]);
        group.add(
          new Mesh(
            createBladeTube(
              lugCurve,
              12,
              (u) => 0.034 * (1 - u * 0.82),
              (u) => 0.022 * (1 - u * 0.82),
            ),
            accentMaterial,
          ),
        );
      }

      return { group, length, tipLocalPos: new Vector3(0, length, 0) };
    }

    case 'flamberge-wave': {
      const length = 7.6;
      const group = new Group();

      const blade = new Mesh(
        createParametricShaftGeometry(length, 108, 44, (t, theta) => {
          const base = piecewiseTaper(t, 0.088, 0.014, 0.86);
          const blend = t < 0.14 ? t / 0.14 : 1;
          const tipFade = t > 0.92 ? (1 - t) / 0.08 : 1;
          const mask = blend * tipFade;

          const wave = Math.sin(t * Math.PI * 11) * 0.026 * mask;
          const zPinch = -Math.pow(Math.sin(theta), 2) * base * 0.08 * mask;
          const edgeFlare = Math.pow(Math.abs(Math.cos(theta)), 2) * (0.055 + wave) * mask;
          const fullerSpine = Math.pow(Math.abs(Math.sin(theta)), 4) * 0.018 * mask;
          return Math.max(0.012, base + zPinch + edgeFlare + fullerSpine);
        }),
        shellMaterial,
      );
      group.add(blade);
      group.add(
        createBevelCollar(
          0.4,
          piecewiseTaper(0.4 / length, 0.088, 0.014, 0.86) + 0.01,
          0.026,
          accentMaterial,
        ),
      );

      return { group, length, tipLocalPos: new Vector3(0, length, 0) };
    }

    case 'barley-spire': {
      const length = 7.55;
      const group = new Group();

      // Solid tapered lower shaft (y = 0..1.5)
      const lowerLen = 1.5;
      const lowerShaft = new Mesh(
        createParametricShaftGeometry(lowerLen, 20, 32, (t) => R_JT * (1 - t) + 0.195 * t),
        shellMaterial,
      );
      group.add(lowerShaft);

      // Continuous glowing core rod wide enough to fully enclose the inner 3D core up to 86% length
      const rodStart = 1.35;
      const rodEnd = 6.52;
      const rodLen = rodEnd - rodStart;
      const coreRod = new Mesh(new CylinderGeometry(0.078, 0.096, rodLen, 18), coreMaterial);
      coreRod.position.y = rodStart + rodLen * 0.5;
      group.add(coreRod);

      // Twin open Jacobean helical barley-twist columns spiraling 4 turns around the core rod
      const turns = 4;
      const steps = 84;
      for (let s = 0; s < 2; s++) {
        const phase = s * Math.PI;
        const pts: Vector3[] = [];
        for (let i = 0; i <= steps; i++) {
          const u = i / steps;
          const y = rodStart + u * rodLen;
          const ang = phase + u * Math.PI * 2 * turns;
          const endTuck = Math.sin(u * Math.PI);
          const orbit = (0.17 * (1 - u) + 0.115 * u) * (0.58 + 0.42 * endTuck);
          pts.push(new Vector3(Math.cos(ang) * orbit, y, Math.sin(ang) * orbit));
        }
        group.add(
          new Mesh(
            createVariableTube(new CatmullRomCurve3(pts), 96, 10, (u) => 0.042 * (1 - u * 0.35)),
            shellMaterial,
          ),
        );
      }

      // Solid turned finial cone (y = 6.38..7.55)
      const finialStart = 6.38;
      const finialLen = length - finialStart;
      const finial = new Mesh(
        createParametricShaftGeometry(finialLen, 20, 28, (t) => 0.125 * (1 - t) + 0.012 * t),
        shellMaterial,
      );
      finial.position.y = finialStart;
      group.add(finial);

      group.add(createBevelCollar(1.45, 0.198, 0.026, accentMaterial));
      group.add(createBevelCollar(6.42, 0.128, 0.022, accentMaterial));
      return { group, length, tipLocalPos: new Vector3(0, length, 0) };
    }

    case 'gothic-pinnacle': {
      const length = 7.55;
      const group = new Group();

      // Solid circular base collar transitioning cleanly into 8-sided spire
      const baseCollar = new Mesh(
        createParametricShaftGeometry(0.35, 8, 32, (t) => R_JT * (1 - t) + 0.23 * t),
        shellMaterial,
      );
      group.add(baseCollar);

      const spireStart = 0.25;
      const spireLen = length - spireStart;
      const splitT = (0.86 * length - spireStart) / spireLen;
      const spireRadiusAt = (st: number) => {
        if (st <= splitT) {
          const u = st / splitT;
          return 0.235 * (1 - u) + 0.095 * u;
        }
        const u = (st - splitT) / (1 - splitT);
        return 0.095 * (1 - u) + 0.012 * u;
      };

      const spire = new Mesh(
        createFacetedShaft(spireLen, 8, 36, spireRadiusAt),
        shellMaterial,
      );
      spire.position.y = spireStart;
      group.add(spire);

      // 4 corner rib tubes embedded flush along the spire corners with 6 staggered tiers of crocket buds
      for (let i = 0; i < 4; i++) {
        const ang = (i / 4) * Math.PI * 2;
        const cosA = Math.cos(ang);
        const sinA = Math.sin(ang);
        const ribPts: Vector3[] = [];
        for (let s = 0; s <= 12; s++) {
          const u = s / 12;
          const y = 0.3 + u * 6.4;
          const st = (y - spireStart) / spireLen;
          const r = spireRadiusAt(st) * 0.96;
          ribPts.push(new Vector3(cosA * r, y, sinA * r));
        }
        group.add(
          new Mesh(
            createVariableTube(new CatmullRomCurve3(ribPts), 32, 8, (u) => 0.022 * (1 - u * 0.45)),
            accentMaterial,
          ),
        );

        for (let tier = 0; tier < 6; tier++) {
          const u = 0.14 + tier * 0.145;
          const y = 0.3 + u * 6.0;
          const st = (y - spireStart) / spireLen;
          const rBase = spireRadiusAt(st) * 0.96;
          const scale = 1 - tier * 0.09;
          const crocketCurve = new CatmullRomCurve3([
            new Vector3(cosA * (rBase - 0.014), y, sinA * (rBase - 0.014)),
            new Vector3(cosA * (rBase + 0.048 * scale), y + 0.06 * scale, sinA * (rBase + 0.048 * scale)),
            new Vector3(cosA * (rBase + 0.032 * scale), y + 0.14 * scale, sinA * (rBase + 0.032 * scale)),
          ]);
          group.add(
            new Mesh(
              createBladeTube(
                crocketCurve,
                8,
                (bt) => 0.022 * scale * (1 - bt * 0.8),
                (bt) => 0.016 * scale * (1 - bt * 0.8),
              ),
              shellMaterial,
            ),
          );
        }
      }

      // Cruciform gothic collar at y = 6.50
      const crossY = 6.5;
      const crossR = spireRadiusAt((crossY - spireStart) / spireLen);
      group.add(createBevelCollar(crossY, crossR + 0.012, 0.022, accentMaterial));
      for (let i = 0; i < 4; i++) {
        const ang = (i / 4) * Math.PI * 2;
        const fin = new Mesh(new OctahedronGeometry(0.032, 0), accentMaterial);
        fin.position.set(Math.cos(ang) * (crossR + 0.032), crossY, Math.sin(ang) * (crossR + 0.032));
        group.add(fin);
      }

      return { group, length, tipLocalPos: new Vector3(0, length, 0) };
    }

    case 'trident-halberd': {
      const shaftLen = 6.52;
      const length = 7.68;
      const group = new Group();

      addTipShaft(group, shaftLen, 0.105, shellMaterial, 44, 32);
      group.add(createBevelCollar(shaftLen, 0.132, 0.026, accentMaterial));

      // Central faceted diamond spearhead (y = 6.44..7.68) rooted inside the socket
      const spearStart = 6.44;
      const spearLen = length - spearStart;
      const spear = new Mesh(
        createFacetedShaft(spearLen, 4, 14, (t) => {
          if (t < 0.22) return 0.115 + (t / 0.22) * 0.04;
          return 0.155 * (1 - (t - 0.22) / 0.78) + 0.008;
        }),
        shellMaterial,
      );
      spear.position.y = spearStart;
      group.add(spear);

      // Horizontal structural crossbar at y = 6.62 passing through the central socket and both prongs
      const crossbar = new Mesh(new CylinderGeometry(0.026, 0.026, 0.56, 12), accentMaterial);
      crossbar.rotation.z = Math.PI / 2;
      crossbar.position.y = 6.62;
      group.add(crossbar);

      // Symmetrical swept barbed side-prongs
      for (const sign of [-1, 1]) {
        const prongCurve = new CatmullRomCurve3([
          new Vector3(sign * 0.09, 6.48, 0),
          new Vector3(sign * 0.28, 6.64, 0),
          new Vector3(sign * 0.3, 7.05, 0),
          new Vector3(sign * 0.18, 7.42, 0),
        ]);
        group.add(
          new Mesh(
            createBladeTube(
              prongCurve,
              22,
              (u) => 0.05 * (1 - u * 0.8),
              (u) => 0.032 * (1 - u * 0.8),
            ),
            shellMaterial,
          ),
        );

        // Swept inner barb rooted in the prong shoulder
        const barbCurve = new CatmullRomCurve3([
          new Vector3(sign * 0.28, 6.76, 0),
          new Vector3(sign * 0.37, 6.58, 0),
        ]);
        group.add(
          new Mesh(
            createBladeTube(
              barbCurve,
              8,
              (u) => 0.025 * (1 - u * 0.85),
              (u) => 0.018 * (1 - u * 0.85),
            ),
            accentMaterial,
          ),
        );
      }

      return { group, length, tipLocalPos: new Vector3(0, length, 0) };
    }

    case 'stepped-pagoda': {
      const length = 7.5;
      const group = new Group();

      // Continuous turned baroque/pagoda spire with 5 graduated flared eaves and pinched coves
      const profile: Array<[number, number]> = [[0, R_JT]];
      const tiers = 5;
      for (let i = 0; i < tiers; i++) {
        const t0 = i / (tiers + 0.9);
        const tMid = (i + 0.45) / (tiers + 0.9);
        const tTop = (i + 0.82) / (tiers + 0.9);
        const rBase = R_JT * (1 - t0 * 0.56);
        const rEave = rBase * 1.18;
        const rCove = Math.max(0.084, rBase * 0.78);
        profile.push([t0 + 0.02, rBase]);
        profile.push([tMid, rEave]);
        profile.push([tTop, rCove]);
      }
      profile.push([0.88, 0.082]);
      profile.push([1, 0.01]);

      const spire = new Mesh(createProfileLathe(length, profile, 36), shellMaterial);
      group.add(spire);

      // Flush accent bevel collars seated in the coves beneath each flared eave
      for (let i = 0; i < tiers; i++) {
        const t0 = i / (tiers + 0.9);
        const tTop = (i + 0.82) / (tiers + 0.9);
        const rBase = R_JT * (1 - t0 * 0.56);
        const rCove = Math.max(0.084, rBase * 0.78);
        group.add(createBevelCollar(tTop * length, rCove + 0.008, 0.016 * (1 - i * 0.08), accentMaterial));
      }

      return { group, length, tipLocalPos: new Vector3(0, length, 0) };
    }

    case 'ribbon-sabre': {
      const length = 7.5;
      const group = new Group();

      // Keep centerline near (0,0) for t <= 0.86 so the internal core is completely enclosed, then sweep tip
      const sabreOffset = (t: number) => {
        if (t <= 0.86) {
          return { x: Math.pow(t / 0.86, 2) * 0.022, z: 0 };
        }
        const u = (t - 0.86) / 0.14;
        return { x: 0.022 + Math.pow(u, 1.35) * 0.26, z: 0 };
      };

      const blade = new Mesh(
        createParametricShaftGeometry(
          length,
          84,
          44,
          (t, theta) => {
            const base = piecewiseTaper(t, 0.105, 0.018, 0.86);
            const blend = t < 0.12 ? t / 0.12 : 1;
            const tipFade = t > 0.92 ? (1 - t) / 0.08 : 1;
            const mask = blend * tipFade;
            const cosT = Math.cos(theta);
            const flatZ = -0.18 * Math.pow(Math.sin(theta), 2) * base * mask;
            const edgeFlare = cosT > 0 ? cosT * 0.052 * mask : Math.abs(cosT) * 0.012 * mask;
            return Math.max(0.012, base + flatZ + edgeFlare);
          },
          sabreOffset,
        ),
        shellMaterial,
      );
      group.add(blade);

      // Flush accent fuller wire tracing the exact spine offset
      const fullerPts: Vector3[] = [];
      for (let i = 0; i <= 40; i++) {
        const u = i / 40;
        const t = 0.06 + u * 0.86;
        const off = sabreOffset(t);
        const r = piecewiseTaper(t, 0.105, 0.018, 0.86);
        fullerPts.push(new Vector3(off.x - r * 0.68, t * length, 0));
      }
      group.add(
        new Mesh(
          createVariableTube(new CatmullRomCurve3(fullerPts), 48, 8, (u) => 0.018 * (1 - u * 0.55)),
          accentMaterial,
        ),
      );

      group.add(createBevelCollar(0.35, taperTipRadius(0.35 / length, 0.02) + 0.01, 0.026, accentMaterial));
      return { group, length, tipLocalPos: new Vector3(0.282, length, 0) };
    }

    default:
      return null;
  }
}
