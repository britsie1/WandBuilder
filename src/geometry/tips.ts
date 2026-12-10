import {
  CatmullRomCurve3,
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
  createParametricShaftGeometry,
  createProfileLathe,
  createRuneGlyphMeshes,
  createSculptedLeafOrPetal,
  createVariableTube,
  type PartBuildContext,
  R_JT,
} from './geometryUtils';
import { buildArcaneTip } from './tips/arcaneTips';
import { buildArtificeTip } from './tips/artificeTips';
import { buildBladeTip } from './tips/bladeTips';
import { buildNatureTip } from './tips/natureTips';

function taperRadius(t: number, endR = 0.055): number {
  return R_JT * (1 - t) + endR * t;
}

export function buildTip(variantId: string, ctx: PartBuildContext): BuiltPart {
  const group = new Group();
  group.name = `tip_${variantId}`;
  const { shellMaterial, accentMaterial, coreMaterial } = ctx;

  switch (variantId) {
    case 'classic-needle': {
      const length = 7.2;
      const shaft = new Mesh(
        createParametricShaftGeometry(length, 56, 36, (t) => {
          const smooth = Math.pow(t, 0.92);
          return R_JT * (1 - smooth) + 0.045 * smooth;
        }),
        shellMaterial,
      );
      group.add(shaft);

      const emitter = new Mesh(new SphereGeometry(0.052, 16, 12), coreMaterial);
      emitter.position.y = length;
      group.add(emitter);
      return { group, length, tipLocalPos: new Vector3(0, length, 0) };
    }

    case 'flame-spiral': {
      const length = 7.4;
      const shaft = new Mesh(
        createParametricShaftGeometry(
          length,
          96,
          36,
          (t, theta) => {
            const r =
              t <= 0.86
                ? R_JT * (1 - t / 0.86) + 0.096 * (t / 0.86)
                : 0.096 * (1 - (t - 0.86) / 0.14) + 0.042 * ((t - 0.86) / 0.14);
            const ridge = Math.sin(theta * 2 - t * Math.PI * 10) * 0.016 * Math.sin(t * Math.PI);
            return r + ridge;
          },
          (t) => {
            const amp = Math.sin(t * Math.PI) * 0.042 * (1 - t * 0.45);
            const ang = t * Math.PI * 7.5;
            return { x: Math.cos(ang) * amp, z: Math.sin(ang) * amp };
          },
        ),
        shellMaterial,
      );
      group.add(shaft);
      return { group, length, tipLocalPos: new Vector3(0, length, 0) };
    }

    case 'starlight-crystal': {
      const shaftLen = 6.3;
      const shaft = new Mesh(
        createParametricShaftGeometry(shaftLen, 44, 32, (t) => taperRadius(t, 0.11)),
        shellMaterial,
      );
      group.add(shaft);
      group.add(createBevelCollar(shaftLen, 0.125, 0.025, accentMaterial));

      // Faceted 6-sided crystal spire mounted at the end
      const crystalLen = 1.25;
      const crystal = new Mesh(
        createFacetedShaft(crystalLen, 6, 12, (t) => {
          if (t < 0.25) return 0.11 + t * 0.12;
          return 0.14 * (1 - (t - 0.25) / 0.75) + 0.008;
        }),
        coreMaterial,
      );
      crystal.position.y = shaftLen;
      group.add(crystal);

      // 4 slender tapered metallic claw prongs clasping the lower crystal collar
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const prongCurve = new CatmullRomCurve3([
          new Vector3(Math.cos(a) * 0.12, shaftLen - 0.02, Math.sin(a) * 0.12),
          new Vector3(Math.cos(a) * 0.16, shaftLen + 0.24, Math.sin(a) * 0.16),
          new Vector3(Math.cos(a) * 0.125, shaftLen + 0.52, Math.sin(a) * 0.125),
        ]);
        group.add(
          new Mesh(
            createBladeTube(
              prongCurve,
              12,
              (t) => 0.026 * (1 - t * 0.8),
              (t) => 0.018 * (1 - t * 0.8),
            ),
            shellMaterial,
          ),
        );
      }

      const length = shaftLen + crystalLen;
      return { group, length, tipLocalPos: new Vector3(0, length, 0) };
    }

    case 'twisted-branch': {
      const length = 7.5;
      const curve = new CatmullRomCurve3([
        new Vector3(0, 0, 0),
        new Vector3(0.048, 1.5, -0.032),
        new Vector3(-0.044, 3.2, 0.032),
        new Vector3(0.03, 5.0, -0.022),
        new Vector3(-0.018, 6.4, 0.014),
        new Vector3(0.0, length, 0),
      ]);
      const branch = new Mesh(
        createVariableTube(curve, 92, 28, (t, theta) => {
          const base =
            t <= 0.86
              ? R_JT * (1 - t / 0.86) + 0.104 * (t / 0.86)
              : 0.104 * (1 - (t - 0.86) / 0.14) + 0.036 * ((t - 0.86) / 0.14);
          const bark = Math.sin(theta * 5 + t * 14) * 0.012 * (1 - t * 0.72);
          const knot =
            Math.exp(-Math.pow((t - 0.35) * 18, 2)) * 0.024 +
            Math.exp(-Math.pow((t - 0.68) * 20, 2)) * 0.018;
          return base + bark + knot;
        }),
        shellMaterial,
      );
      group.add(branch);

      // 3 pruned organic offshoot twig nubs
      for (const [nt, ang, len] of [
        [0.35, 0.8, 0.36],
        [0.68, 3.9, 0.28],
        [0.86, 2.2, 0.22],
      ] as Array<[number, number, number]>) {
        const p = curve.getPointAt(nt);
        const twigCurve = new CatmullRomCurve3([
          p.clone(),
          p.clone().add(new Vector3(Math.cos(ang) * len * 0.65, len * 0.65, Math.sin(ang) * len * 0.65)),
          p.clone().add(new Vector3(Math.cos(ang) * len, len * 1.15, Math.sin(ang) * len)),
        ]);
        group.add(
          new Mesh(createVariableTube(twigCurve, 12, 8, (t) => 0.036 * (1 - t * 0.82)), shellMaterial),
        );
      }

      return { group, length, tipLocalPos: new Vector3(0, length, 0) };
    }

    case 'fluted-lance': {
      const length = 7.3;
      const lance = new Mesh(
        createParametricShaftGeometry(length, 56, 48, (t, theta) => {
          const base = taperRadius(t, 0.045);
          const endFade = Math.sin(t * Math.PI);
          const rib = Math.pow(Math.abs(Math.cos(theta * 2)), 3) * 0.035 * endFade;
          return base + rib - 0.015 * endFade;
        }),
        shellMaterial,
      );
      group.add(lance);
      group.add(createBevelCollar(0.45, R_JT - 0.005, 0.024, accentMaterial));
      return { group, length, tipLocalPos: new Vector3(0, length, 0) };
    }

    case 'crescent-fork': {
      const shaftLen = 6.5;
      const shaft = new Mesh(
        createParametricShaftGeometry(shaftLen, 44, 32, (t) => taperRadius(t, 0.095)),
        shellMaterial,
      );
      group.add(shaft);
      group.add(createBevelCollar(shaftLen, 0.11, 0.022, accentMaterial));

      for (const sign of [-1, 1]) {
        const tineCurve = new CatmullRomCurve3([
          new Vector3(sign * 0.07, shaftLen - 0.05, 0),
          new Vector3(sign * 0.25, shaftLen + 0.32, 0),
          new Vector3(sign * 0.22, shaftLen + 0.72, 0),
          new Vector3(sign * 0.08, shaftLen + 0.96, 0),
        ]);
        const tine = new Mesh(
          createVariableTube(tineCurve, 22, 10, (t) => 0.055 * (1 - t * 0.78)),
          shellMaterial,
        );
        group.add(tine);
      }

      const spark = new Mesh(new OctahedronGeometry(0.11, 0), coreMaterial);
      spark.position.y = shaftLen + 0.56;
      spark.userData.coreAnim = 'spin';
      group.add(spark);

      const length = shaftLen + 0.96;
      return { group, length, tipLocalPos: new Vector3(0, shaftLen + 0.56, 0) };
    }

    case 'beaded-elder': {
      const length = 7.7;
      const shaft = new Mesh(
        createParametricShaftGeometry(length, 110, 32, (t) => {
          const base = taperRadius(t, 0.045);
          let bead = 0;
          const numBeads = 6;
          for (let i = 1; i <= numBeads; i++) {
            const center = i / (numBeads + 1);
            const dist = (t - center) * 16;
            bead += Math.exp(-dist * dist) * 0.068 * (1 - t * 0.52);
          }
          return base + bead;
        }),
        shellMaterial,
      );
      group.add(shaft);

      for (let i = 1; i <= 5; i++) {
        const t = (i + 0.5) / 7;
        const r = taperRadius(t, 0.045);
        const ring = new Mesh(new TorusGeometry(r + 0.008, 0.011, 8, 24), accentMaterial);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = t * length;
        group.add(ring);
      }
      return { group, length, tipLocalPos: new Vector3(0, length, 0) };
    }

    case 'tri-prong-conduit': {
      const shaftLen = 6.35;
      const shaft = new Mesh(
        createParametricShaftGeometry(shaftLen, 44, 32, (t) => taperRadius(t, 0.1)),
        shellMaterial,
      );
      group.add(shaft);
      group.add(createBevelCollar(shaftLen, 0.115, 0.022, accentMaterial));

      for (let i = 0; i < 3; i++) {
        const ang = (i / 3) * Math.PI * 2;
        const prong = new Mesh(
          createVariableTube(
            new CatmullRomCurve3([
              new Vector3(Math.cos(ang) * 0.09, shaftLen - 0.04, Math.sin(ang) * 0.09),
              new Vector3(Math.cos(ang) * 0.21, shaftLen + 0.35, Math.sin(ang) * 0.21),
              new Vector3(Math.cos(ang) * 0.06, shaftLen + 0.95, Math.sin(ang) * 0.06),
            ]),
            22,
            10,
            (t) => 0.048 * (1 - t * 0.72),
          ),
          shellMaterial,
        );
        group.add(prong);
      }

      const bead = new Mesh(new SphereGeometry(0.095, 18, 14), coreMaterial);
      bead.position.y = shaftLen + 0.52;
      bead.userData.coreAnim = 'pulse';
      group.add(bead);

      const length = shaftLen + 0.95;
      return { group, length, tipLocalPos: new Vector3(0, length, 0) };
    }

    case 'runic-obelisk': {
      const length = 7.25;
      const obelisk = new Mesh(
        createFacetedShaft(length, 4, 24, (t) => {
          if (t < 0.9) return taperRadius(t / 0.9, 0.095);
          const tipT = (t - 0.9) / 0.1;
          return 0.095 * (1 - tipT) + 0.008;
        }),
        shellMaterial,
      );
      group.add(obelisk);

      // Flush, slope-matched multi-stroke glowing directional runes along all 4 obelisk faces
      const bodyLen = length * 0.9;
      const faceRadiusAt = (t: number) => taperRadius(t / 0.9, 0.095) * Math.SQRT1_2;
      const obeliskSlope = Math.atan2((R_JT - 0.095) * Math.SQRT1_2, bodyLen);

      for (let face = 0; face < 4; face++) {
        const faceAngle = ((face + 0.5) / 4) * Math.PI * 2;
        for (let b = 0; b < 4; b++) {
          const t = 0.14 + b * 0.19;
          const yCenter = t * length;
          const surfR = faceRadiusAt(t);
          const runeH = 0.28 * (1 - t * 0.35);
          const runes = createRuneGlyphMeshes(
            face + b,
            surfR,
            yCenter,
            faceAngle,
            runeH,
            obeliskSlope,
            accentMaterial,
          );
          for (const m of runes) group.add(m);
        }
      }
      return { group, length, tipLocalPos: new Vector3(0, length, 0) };
    }

    case 'lotus-bloom': {
      const shaftLen = 6.5;
      const shaft = new Mesh(
        createProfileLathe(shaftLen, [
          [0, R_JT],
          [0.5, 0.155],
          [0.9, 0.09],
          [1, 0.115],
        ]),
        shellMaterial,
      );
      group.add(shaft);
      group.add(createBevelCollar(shaftLen - 0.04, 0.125, 0.02, accentMaterial));

      // Outer tier: 6 wider flattened petals opening outward
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const petalCurve = new CatmullRomCurve3([
          new Vector3(Math.cos(ang) * 0.09, shaftLen - 0.04, Math.sin(ang) * 0.09),
          new Vector3(Math.cos(ang) * 0.27, shaftLen + 0.26, Math.sin(ang) * 0.27),
          new Vector3(Math.cos(ang) * 0.31, shaftLen + 0.56, Math.sin(ang) * 0.31),
        ]);
        group.add(
          new Mesh(
            createSculptedLeafOrPetal(
              petalCurve,
              18,
              (t) => 0.025 + Math.sin(Math.pow(t, 0.75) * Math.PI) * 0.088,
              (t) => 0.012 + Math.sin(t * Math.PI) * 0.014,
              12,
            ),
            shellMaterial,
          ),
        );
      }

      // Inner tier: 6 staggered cupped petals cradling the glowing stamen
      for (let i = 0; i < 6; i++) {
        const ang = ((i + 0.5) / 6) * Math.PI * 2;
        const petalCurve = new CatmullRomCurve3([
          new Vector3(Math.cos(ang) * 0.07, shaftLen, Math.sin(ang) * 0.07),
          new Vector3(Math.cos(ang) * 0.18, shaftLen + 0.36, Math.sin(ang) * 0.18),
          new Vector3(Math.cos(ang) * 0.12, shaftLen + 0.68, Math.sin(ang) * 0.12),
        ]);
        group.add(
          new Mesh(
            createSculptedLeafOrPetal(
              petalCurve,
              16,
              (t) => 0.02 + Math.sin(Math.pow(t, 0.8) * Math.PI) * 0.068,
              (t) => 0.01 + Math.sin(t * Math.PI) * 0.012,
              10,
            ),
            shellMaterial,
          ),
        );
      }

      const stamen = new Mesh(new SphereGeometry(0.11, 20, 16), coreMaterial);
      stamen.position.y = shaftLen + 0.42;
      stamen.userData.coreAnim = 'pulse';
      group.add(stamen);

      const length = shaftLen + 0.72;
      return { group, length, tipLocalPos: new Vector3(0, shaftLen + 0.5, 0) };
    }

    case 'moonflower-bud': {
      const shaftLen = 6.45;
      const shaft = new Mesh(
        createParametricShaftGeometry(shaftLen, 44, 32, (t) => taperRadius(t, 0.095)),
        shellMaterial,
      );
      group.add(shaft);
      group.add(createBevelCollar(shaftLen, 0.112, 0.022, accentMaterial));

      // 5 spirally twisted unfurling moonflower petals cradling a glowing lunar pistil
      for (let i = 0; i < 5; i++) {
        const baseAng = (i / 5) * Math.PI * 2;
        const pts: Vector3[] = [];
        for (let k = 0; k <= 12; k++) {
          const t = k / 12;
          const ang = baseAng + t * 0.62; // graceful spiral furl
          const r = 0.08 + Math.sin(t * Math.PI) * 0.15 + t * 0.04;
          pts.push(new Vector3(Math.cos(ang) * r, shaftLen + t * 0.88, Math.sin(ang) * r));
        }
        group.add(
          new Mesh(
            createSculptedLeafOrPetal(
              new CatmullRomCurve3(pts),
              18,
              (t) => 0.024 + Math.sin(Math.pow(t, 0.72) * Math.PI) * 0.078,
              (t) => 0.011 + Math.sin(t * Math.PI) * 0.012,
              10,
            ),
            shellMaterial,
          ),
        );
      }

      const pistil = new Mesh(new OctahedronGeometry(0.12, 1), coreMaterial);
      pistil.scale.set(0.75, 1.55, 0.75);
      pistil.position.y = shaftLen + 0.52;
      pistil.userData.coreAnim = 'pulse';
      group.add(pistil);

      const length = shaftLen + 0.92;
      return { group, length, tipLocalPos: new Vector3(0, length, 0) };
    }

    case 'weeping-willow':
    default: {
      if (variantId !== 'weeping-willow') {
        const custom =
          buildBladeTip(variantId, ctx) ??
          buildNatureTip(variantId, ctx) ??
          buildArcaneTip(variantId, ctx) ??
          buildArtificeTip(variantId, ctx);
        if (custom) {
          custom.group.name = `tip_${variantId}`;
          return custom;
        }
      }
      const length = 7.6;
      const willowR = (t: number) =>
        t <= 0.86
          ? R_JT * (1 - t / 0.86) + 0.092 * (t / 0.86)
          : 0.092 * (1 - (t - 0.86) / 0.14) + 0.038 * ((t - 0.86) / 0.14);
      const shoot = new Mesh(
        createParametricShaftGeometry(
          length,
          64,
          32,
          (t) => willowR(t),
          (t) => ({
            x: Math.sin(t * Math.PI * 1.5) * 0.024 * Math.sin(t * Math.PI),
            z: Math.cos(t * Math.PI * 1.2) * 0.018 * Math.sin(t * Math.PI),
          }),
        ),
        shellMaterial,
      );
      group.add(shoot);

      // 2 delicate spiralling willow tendrils with tiny flattened leaf blades along upper shaft
      for (let v = 0; v < 2; v++) {
        const phase = v * Math.PI;
        const tendrilPts: Vector3[] = [];
        for (let i = 0; i <= 40; i++) {
          const t = i / 40;
          const ang = phase + t * Math.PI * 8;
          const r = willowR(t) + 0.014 * (1 - t * 0.4);
          const bendX = Math.sin(t * Math.PI * 1.5) * 0.024 * Math.sin(t * Math.PI);
          const bendZ = Math.cos(t * Math.PI * 1.2) * 0.018 * Math.sin(t * Math.PI);
          tendrilPts.push(new Vector3(bendX + Math.cos(ang) * r, t * (length * 0.92), bendZ + Math.sin(ang) * r));
        }
        const tendrilCurve = new CatmullRomCurve3(tendrilPts);
        group.add(
          new Mesh(createVariableTube(tendrilCurve, 56, 8, (t) => 0.016 * (1 - t * 0.55)), accentMaterial),
        );

        // 5 small drooping willow leaves along the upper half of each tendril
        for (let k = 0; k < 5; k++) {
          const lt = 0.45 + k * 0.1;
          const p = tendrilCurve.getPointAt(lt);
          const out = new Vector3(p.x, 0, p.z).normalize();
          const leafCurve = new CatmullRomCurve3([
            p.clone(),
            p.clone().addScaledVector(out, 0.08).add(new Vector3(0, -0.05, 0)),
            p.clone().addScaledVector(out, 0.13).add(new Vector3(0, -0.22, 0)),
          ]);
          group.add(
            new Mesh(
              createSculptedLeafOrPetal(
                leafCurve,
                8,
                (t) => 0.028 * Math.sin(t * Math.PI),
                () => 0.008,
                8,
              ),
              shellMaterial,
            ),
          );
        }
      }

      const wispOrb = new Mesh(new SphereGeometry(0.068, 16, 12), coreMaterial);
      wispOrb.position.y = length;
      wispOrb.userData.coreAnim = 'pulse';
      group.add(wispOrb);
      return { group, length, tipLocalPos: new Vector3(0, length, 0) };
    }
  }
}
