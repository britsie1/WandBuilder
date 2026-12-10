import {
  CatmullRomCurve3,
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
  createSculptedLeafOrPetal,
  createSerpentHead,
  createVariableTube,
  type PartBuildContext,
  R_JT,
} from '../geometryUtils';
import { addTipShaft, addTipStrut, taperTipRadius } from './tipHelpers';

function piecewiseTaper(t: number, midR: number, endR: number, split = 0.86): number {
  if (t <= split) {
    const u = t / split;
    return R_JT * (1 - u) + midR * u;
  }
  const u = (t - split) / (1 - split);
  return midR * (1 - u) + endR * u;
}

export function buildNatureTip(variantId: string, ctx: PartBuildContext): BuiltPart | null {
  const { shellMaterial, accentMaterial, coreMaterial } = ctx;

  switch (variantId) {
    case 'narwhal-tusk': {
      const length = 7.65;
      const group = new Group();

      const tusk = new Mesh(
        createParametricShaftGeometry(length, 112, 48, (t, theta) => {
          const base = piecewiseTaper(t, 0.098, 0.016, 0.86);
          const fade = Math.sin(t * Math.PI);
          const spiral = Math.sin(theta * 3 - t * Math.PI * 16) * 0.016 * fade;
          return Math.max(0.01, base + spiral);
        }),
        shellMaterial,
      );
      group.add(tusk);

      // Continuous slim accent inlay filament seated inside one helical groove (y = 0.35..7.35)
      const inlayPts: Vector3[] = [];
      const steps = 96;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const y = 0.35 + u * 7.0;
        const t = y / length;
        const base = piecewiseTaper(t, 0.098, 0.016, 0.86);
        const theta = (t * Math.PI * 16 - Math.PI / 2) / 3;
        const r = Math.max(0.01, base - 0.008 * Math.sin(t * Math.PI));
        inlayPts.push(new Vector3(Math.cos(theta) * r, y, Math.sin(theta) * r));
      }
      group.add(
        new Mesh(
          createVariableTube(new CatmullRomCurve3(inlayPts), 108, 8, (u) => 0.014 * (1 - u * 0.55)),
          accentMaterial,
        ),
      );

      group.add(createBevelCollar(0.25, R_JT + 0.004, 0.024, accentMaterial));
      return { group, length, tipLocalPos: new Vector3(0, length, 0) };
    }

    case 'serpent-fang': {
      const length = 7.55;
      const group = new Group();

      const shaft = new Mesh(
        createParametricShaftGeometry(length, 56, 32, (t) => piecewiseTaper(t, 0.088, 0.02, 0.86)),
        shellMaterial,
      );
      group.add(shaft);

      // Glowing venom-drop crystal seated directly at the tip apex
      const venomDrop = new Mesh(new OctahedronGeometry(0.052, 1), coreMaterial);
      venomDrop.scale.set(0.75, 1.45, 0.75);
      venomDrop.position.y = length - 0.02;
      venomDrop.userData.coreAnim = 'pulse';
      group.add(venomDrop);

      // Tapered serpent coiling tightly against the shaft surface (y = 2.4..6.2)
      const coilPts: Vector3[] = [];
      const steps = 64;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const y = 2.4 + u * 3.8;
        const t = y / length;
        const ang = u * Math.PI * 5.2;
        const r = piecewiseTaper(t, 0.088, 0.02, 0.86) + 0.012;
        coilPts.push(new Vector3(Math.cos(ang) * r, y, Math.sin(ang) * r));
      }
      const snakeCurve = new CatmullRomCurve3(coilPts);
      group.add(
        new Mesh(
          createVariableTube(snakeCurve, 72, 12, (u) => 0.02 + Math.sin(u * Math.PI) * 0.024 + u * 0.01),
          shellMaterial,
        ),
      );

      const headPos = snakeCurve.getPointAt(1);
      const tangent = snakeCurve.getTangentAt(1);
      const outward = new Vector3(headPos.x, 0, headPos.z).normalize();
      group.add(createSerpentHead(headPos, tangent, outward, 0.72, shellMaterial, coreMaterial));

      group.add(createBevelCollar(0.24, R_JT + 0.005, 0.024, accentMaterial));
      return { group, length, tipLocalPos: new Vector3(0, length, 0) };
    }

    case 'stag-antler-tip': {
      const shaftLen = 6.65;
      const length = 7.7;
      const group = new Group();

      // Gently ringed organic horn shaft extending past 86% of total length so core stays enclosed
      const shaft = new Mesh(
        createParametricShaftGeometry(shaftLen, 64, 32, (t) => {
          const base = taperTipRadius(t, 0.095);
          const fade = Math.sin(t * Math.PI);
          const rings = Math.pow(Math.abs(Math.sin(t * Math.PI * 10)), 5) * 0.012 * fade;
          return base + rings;
        }),
        shellMaterial,
      );
      group.add(shaft);
      group.add(createBevelCollar(shaftLen, 0.112, 0.022, accentMaterial));

      // Solid central calyx stem rising directly into the seated amber heart orb
      addTipStrut(
        group,
        [new Vector3(0, shaftLen - 0.05, 0), new Vector3(0, 6.9, 0), new Vector3(0, 7.12, 0)],
        (u) => 0.048 * (1 - u * 0.32),
        accentMaterial,
        12,
        10,
      );
      const amberHeart = new Mesh(new SphereGeometry(0.1, 18, 14), coreMaterial);
      amberHeart.position.y = 7.18;
      amberHeart.userData.coreAnim = 'pulse';
      group.add(amberHeart);

      // Twin branching stag antler beams (±X) rooted deeply in the burr collar
      for (const sign of [-1, 1]) {
        addTipStrut(
          group,
          [
            new Vector3(sign * 0.075, shaftLen - 0.04, 0),
            new Vector3(sign * 0.28, 7.0, 0.04),
            new Vector3(sign * 0.34, 7.36, -0.02),
            new Vector3(sign * 0.2, length, 0.03),
          ],
          (u) => 0.046 * (1 - u * 0.78),
          shellMaterial,
          24,
          10,
        );

        // Secondary brow tine sweeping forward/upward
        addTipStrut(
          group,
          [
            new Vector3(sign * 0.26, 6.96, 0.03),
            new Vector3(sign * 0.42, 7.14, 0.14),
            new Vector3(sign * 0.4, 7.36, 0.18),
          ],
          (u) => 0.032 * (1 - u * 0.82),
          shellMaterial,
          14,
          8,
        );
      }

      return { group, length, tipLocalPos: new Vector3(0, 7.18, 0) };
    }

    case 'coral-frond-tip': {
      const length = 7.5;
      const group = new Group();

      // Gentle sway keeping core centerline inside the stem up to 86% length
      const stemOffset = (t: number) => {
        const endFade = Math.sin(t * Math.PI);
        return {
          x: Math.sin(t * Math.PI * 2.1) * 0.022 * endFade,
          z: Math.cos(t * Math.PI * 1.4) * 0.016 * endFade,
        };
      };

      const stem = new Mesh(
        createParametricShaftGeometry(
          length,
          72,
          36,
          (t, theta) => {
            const base = piecewiseTaper(t, 0.104, 0.032, 0.86);
            const flutes = Math.sin(theta * 7 + t * 8) * 0.008 * (1 - t * 0.7);
            return base + flutes;
          },
          stemOffset,
        ),
        shellMaterial,
      );
      group.add(stem);

      // 6 staggered forked sea-fan branches rooted inside the upper half with tide-pearls in each fork
      const branchSpec = [
        { t: 0.48, ang: 0.3, len: 0.56 },
        { t: 0.57, ang: 2.3, len: 0.52 },
        { t: 0.66, ang: 4.1, len: 0.48 },
        { t: 0.74, ang: 1.2, len: 0.42 },
        { t: 0.82, ang: 3.4, len: 0.36 },
        { t: 0.88, ang: 5.4, len: 0.3 },
      ];
      for (const spec of branchSpec) {
        const off = stemOffset(spec.t);
        const y0 = spec.t * length;
        const cosA = Math.cos(spec.ang);
        const sinA = Math.sin(spec.ang);
        const root = new Vector3(off.x, y0, off.z);
        const forkPt = new Vector3(
          off.x + cosA * spec.len * 0.52,
          y0 + spec.len * 0.58,
          off.z + sinA * spec.len * 0.52,
        );
        const tipA = new Vector3(
          off.x + cosA * spec.len,
          y0 + spec.len * 1.12,
          off.z + sinA * spec.len,
        );
        addTipStrut(
          group,
          [root, forkPt, tipA],
          (u) => 0.036 * (1 - u * 0.72),
          shellMaterial,
          14,
          8,
        );

        // Secondary offshoot springing directly from the fork
        const sideAng = spec.ang + 0.75;
        const tipB = new Vector3(
          forkPt.x + Math.cos(sideAng) * spec.len * 0.46,
          forkPt.y + spec.len * 0.48,
          forkPt.z + Math.sin(sideAng) * spec.len * 0.46,
        );
        addTipStrut(
          group,
          [forkPt.clone(), forkPt.clone().lerp(tipB, 0.55), tipB],
          (u) => 0.026 * (1 - u * 0.75),
          accentMaterial,
          10,
          8,
        );

        // Glowing tide-pearl embedded directly in the branch fork
        const pearl = new Mesh(new SphereGeometry(0.036, 10, 8), coreMaterial);
        pearl.position.copy(forkPt);
        group.add(pearl);
      }

      return { group, length, tipLocalPos: new Vector3(0, length, 0) };
    }

    case 'briar-rose-tip': {
      const shaftLen = 6.62;
      const length = 7.55;
      const group = new Group();

      addTipShaft(group, shaftLen, 0.092, shellMaterial, 44, 32);

      // Continuous thorned climbing vine wrapping the stem (y = 0.2..6.45)
      const vinePts: Vector3[] = [];
      for (let i = 0; i <= 56; i++) {
        const u = i / 56;
        const y = 0.2 + u * 6.25;
        const t = y / shaftLen;
        const ang = u * Math.PI * 7;
        const r = taperTipRadius(t, 0.092) + 0.006;
        vinePts.push(new Vector3(Math.cos(ang) * r, y, Math.sin(ang) * r));
      }
      const vineCurve = new CatmullRomCurve3(vinePts);
      group.add(
        new Mesh(createVariableTube(vineCurve, 72, 8, (u) => 0.022 * (1 - u * 0.45)), accentMaterial),
      );

      for (let k = 1; k <= 8; k++) {
        const u = k / 9;
        const p = vineCurve.getPointAt(u);
        const out = new Vector3(p.x, 0, p.z).normalize();
        const thornCurve = new CatmullRomCurve3([
          p.clone(),
          p.clone().addScaledVector(out, 0.05).add(new Vector3(0, 0.04, 0)),
          p.clone().addScaledVector(out, 0.085).add(new Vector3(0, 0.08, 0)),
        ]);
        group.add(
          new Mesh(
            createBladeTube(
              thornCurve,
              6,
              (bt) => 0.018 * (1 - bt * 0.85),
              (bt) => 0.012 * (1 - bt * 0.85),
            ),
            accentMaterial,
          ),
        );
      }

      // Solid leafy calyx cup at y = 6.62
      group.add(createBevelCollar(shaftLen, 0.112, 0.024, accentMaterial));
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const sepal = new CatmullRomCurve3([
          new Vector3(Math.cos(a) * 0.078, shaftLen - 0.03, Math.sin(a) * 0.078),
          new Vector3(Math.cos(a) * 0.22, shaftLen + 0.12, Math.sin(a) * 0.22),
          new Vector3(Math.cos(a) * 0.28, shaftLen + 0.05, Math.sin(a) * 0.28),
        ]);
        group.add(
          new Mesh(
            createSculptedLeafOrPetal(
              sepal,
              10,
              (u) => 0.025 + Math.sin(u * Math.PI) * 0.04,
              () => 0.01,
              8,
            ),
            accentMaterial,
          ),
        );
      }

      // 2 staggered tiers of cupped rose petals (5 outer + 5 inner) rooted in the calyx
      for (let tier = 0; tier < 2; tier++) {
        const count = 5;
        const rMid = tier === 0 ? 0.24 : 0.145;
        const rTop = tier === 0 ? 0.26 : 0.11;
        const h = tier === 0 ? 0.56 : 0.62;
        const twist = tier === 0 ? 0.25 : 0.35;
        for (let i = 0; i < count; i++) {
          const a0 = ((i + tier * 0.5) / count) * Math.PI * 2;
          const petalCurve = new CatmullRomCurve3([
            new Vector3(Math.cos(a0) * 0.062, shaftLen - 0.02, Math.sin(a0) * 0.062),
            new Vector3(Math.cos(a0 + twist * 0.5) * rMid, shaftLen + h * 0.52, Math.sin(a0 + twist * 0.5) * rMid),
            new Vector3(Math.cos(a0 + twist) * rTop, shaftLen + h, Math.sin(a0 + twist) * rTop),
          ]);
          group.add(
            new Mesh(
              createSculptedLeafOrPetal(
                petalCurve,
                16,
                (u) => 0.024 + Math.sin(Math.pow(u, 0.75) * Math.PI) * (tier === 0 ? 0.088 : 0.068),
                (u) => 0.011 + Math.sin(u * Math.PI) * 0.01,
                10,
              ),
              shellMaterial,
            ),
          );
        }
      }

      // Solid central stem receptacle + seated glowing rose-heart bud
      addTipStrut(
        group,
        [new Vector3(0, shaftLen - 0.04, 0), new Vector3(0, shaftLen + 0.35, 0)],
        0.055,
        accentMaterial,
        8,
        10,
      );
      const heartBud = new Mesh(new SphereGeometry(0.092, 16, 14), coreMaterial);
      heartBud.position.y = shaftLen + 0.37;
      heartBud.userData.coreAnim = 'pulse';
      group.add(heartBud);

      return { group, length, tipLocalPos: new Vector3(0, shaftLen + 0.55, 0) };
    }

    case 'dragon-tail-tip': {
      const shaftLen = 6.75;
      const length = 7.65;
      const group = new Group();

      // Segmented draconic tail shaft with subtle annular scale rings
      const tailShaft = new Mesh(
        createParametricShaftGeometry(shaftLen, 72, 32, (t) => {
          const base = taperTipRadius(t, 0.085);
          const scale = Math.pow(Math.abs(Math.sin(t * Math.PI * 16)), 4) * 0.012 * Math.sin(t * Math.PI);
          return base + scale;
        }),
        shellMaterial,
      );
      group.add(tailShaft);

      // 9 swept dorsal bone-spines rooted along the +Z dorsal ridge (y = 1.2..6.4)
      for (let i = 0; i < 9; i++) {
        const u = i / 8;
        const y = 1.2 + u * 5.2;
        const t = y / shaftLen;
        const r = taperTipRadius(t, 0.085);
        const s = 1 - u * 0.45;
        const spineCurve = new CatmullRomCurve3([
          new Vector3(0, y, r - 0.02),
          new Vector3(0, y + 0.14 * s, r + 0.11 * s),
          new Vector3(0, y + 0.28 * s, r + 0.16 * s),
        ]);
        group.add(
          new Mesh(
            createBladeTube(
              spineCurve,
              10,
              (bt) => 0.028 * s * (1 - bt * 0.85),
              (bt) => 0.042 * s * (1 - bt * 0.85),
            ),
            accentMaterial,
          ),
        );
      }

      // Bold sculpted barbed spade-shaped tail-blade (y = 6.6..7.65)
      const centralSpine = new Mesh(
        createBladeTube(
          new CatmullRomCurve3([new Vector3(0, 6.6, 0), new Vector3(0, 7.15, 0), new Vector3(0, length, 0)]),
          14,
          (u) => 0.072 * (1 - u * 0.88),
          (u) => 0.048 * (1 - u * 0.85),
        ),
        shellMaterial,
      );
      group.add(centralSpine);

      for (const sign of [-1, 1]) {
        const finCurve = new CatmullRomCurve3([
          new Vector3(0, 6.72, 0),
          new Vector3(sign * 0.27, 6.7, 0),
          new Vector3(sign * 0.17, 7.18, 0),
          new Vector3(0, length - 0.04, 0),
        ]);
        group.add(
          new Mesh(
            createBladeTube(
              finCurve,
              18,
              (u) => 0.048 * Math.sin(u * Math.PI) + 0.012,
              (u) => 0.02 * (1 - u * 0.6),
            ),
            shellMaterial,
          ),
        );
      }

      return { group, length, tipLocalPos: new Vector3(0, length, 0) };
    }

    case 'phoenix-quill-tip': {
      const length = 7.55;
      const group = new Group();

      const quillOffset = (t: number) => ({
        x: Math.sin(t * Math.PI) * 0.024,
        z: 0,
      });

      const rachis = new Mesh(
        createParametricShaftGeometry(
          length,
          64,
          28,
          (t) => piecewiseTaper(t, 0.104, 0.02, 0.86),
          quillOffset,
        ),
        shellMaterial,
      );
      group.add(rachis);

      // 7 overlapping paired left/right sculpted feather vane plumes rooted in the central rachis
      for (let i = 0; i < 7; i++) {
        const u = i / 6;
        const t = 0.46 + u * 0.48;
        const y = t * length;
        const off = quillOffset(t);
        const span = 0.28 * (0.55 + Math.sin(u * Math.PI) * 0.55) * (1 - u * 0.35);

        for (const sign of [-1, 1]) {
          const vaneCurve = new CatmullRomCurve3([
            new Vector3(off.x, y, 0),
            new Vector3(off.x + sign * span * 0.55, y + span * 0.45, 0.015),
            new Vector3(off.x + sign * span, y + span * 0.95, 0),
          ]);
          group.add(
            new Mesh(
              createSculptedLeafOrPetal(
                vaneCurve,
                12,
                (bt) => 0.018 + Math.sin(bt * Math.PI) * 0.055 * (1 - u * 0.28),
                () => 0.009,
                8,
              ),
              i % 2 === 0 ? shellMaterial : accentMaterial,
            ),
          );
        }
      }

      const nibOff = quillOffset(7.25 / length);
      const nibCollar = createBevelCollar(7.25, 0.052, 0.014, accentMaterial);
      nibCollar.position.x = nibOff.x;
      group.add(nibCollar);

      const tipBead = new Mesh(new SphereGeometry(0.036, 12, 10), coreMaterial);
      tipBead.position.set(0, length, 0);
      tipBead.userData.coreAnim = 'pulse';
      group.add(tipBead);

      return { group, length, tipLocalPos: new Vector3(0, length, 0) };
    }

    default:
      return null;
  }
}
