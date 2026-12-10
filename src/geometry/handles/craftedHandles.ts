import {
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
  createFacetedShaft,
  createParametricShaftGeometry,
  createProfileLathe,
  createVariableTube,
  type PartBuildContext,
  R_HJ,
  R_PH,
} from '../geometryUtils';
import { addHandleCaps, addHandleStrut, lerpHandleRadius } from './handleHelpers';

export function buildCraftedHandle(variantId: string, ctx: PartBuildContext): BuiltPart | null {
  const { shellMaterial, accentMaterial, coreMaterial } = ctx;

  switch (variantId) {
    case 'tsuka-diamond': {
      const length = 4.2;
      const group = new Group();

      // Inner ray-skin grip barrel with subtle quilted diamond bumps
      const inner = new Mesh(
        createParametricShaftGeometry(length, 72, 40, (t, theta) => {
          const base = lerpHandleRadius(t) * 0.93 + Math.sin(t * Math.PI) * 0.025;
          const fade = Math.sin(t * Math.PI);
          const same = Math.abs(Math.sin(theta * 12) * Math.sin(t * Math.PI * 24)) * 0.012 * fade;
          return base + same;
        }),
        shellMaterial,
      );
      group.add(inner);

      // Fuchi & Kashira braided end collars
      group.add(createBevelCollar(0.14, R_PH + 0.026, 0.036, accentMaterial));
      group.add(createBevelCollar(length - 0.14, R_HJ + 0.024, 0.034, accentMaterial));

      // Two opposing helical sets of flat tsuka-ito cord bands creating diamond windows
      const turns = 4.5;
      const steps = 110;
      for (const dir of [-1, 1]) {
        for (let strand = 0; strand < 2; strand++) {
          const phase = strand * Math.PI;
          const pts: Vector3[] = [];
          for (let i = 0; i <= steps; i++) {
            const u = i / steps;
            const t = 0.04 + u * 0.92;
            const ang = phase + dir * u * Math.PI * 2 * turns;
            const r = lerpHandleRadius(t) * 0.94 + Math.sin(t * Math.PI) * 0.025 + 0.012;
            pts.push(new Vector3(Math.cos(ang) * r, t * length, Math.sin(ang) * r));
          }
          const curve = new CatmullRomCurve3(pts);
          const cord = new Mesh(
            createVariableTube(curve, 120, 8, (u, theta) => {
              const endPinch = Math.min(1, Math.sin(u * Math.PI) * 3.5);
              const flat = 1 + 0.42 * Math.cos(theta * 2);
              return (0.024 + 0.008 * endPinch) * flat;
            }),
            dir === 1 ? accentMaterial : shellMaterial,
          );
          group.add(cord);
        }
      }

      return { group, length };
    }

    case 'turned-baluster': {
      const length = 4.3;
      const group = new Group();

      // Dramatic baroque lathe-turned baluster profile
      const lathe = new Mesh(
        createProfileLathe(
          length,
          [
            [0, R_PH],
            [0.05, R_PH * 1.07],
            [0.09, 0.27],
            [0.14, 0.245],
            [0.2, 0.31],
            [0.32, 0.425],
            [0.43, 0.365],
            [0.5, 0.255],
            [0.54, 0.35],
            [0.58, 0.255],
            [0.68, 0.31],
            [0.79, 0.39],
            [0.88, 0.265],
            [0.94, 0.345],
            [1, R_HJ],
          ],
          44,
        ),
        shellMaterial,
      );
      group.add(lathe);

      // Crisp accent bead rings nested cleanly inside the turned coves & central collar
      group.add(createBevelCollar(0.14 * length, 0.255, 0.024, accentMaterial));
      group.add(createBevelCollar(0.5 * length, 0.268, 0.022, accentMaterial));
      group.add(createBevelCollar(0.54 * length, 0.355, 0.026, accentMaterial));
      group.add(createBevelCollar(0.58 * length, 0.268, 0.022, accentMaterial));
      group.add(createBevelCollar(0.88 * length, 0.275, 0.024, accentMaterial));

      return { group, length };
    }

    case 'hobnail-diamond': {
      const length = 4.15;
      const group = new Group();

      const cols = 8;
      const rows = 9;
      const body = new Mesh(
        createParametricShaftGeometry(length, 90, 48, (t, theta) => {
          const base = lerpHandleRadius(t) + Math.sin(t * Math.PI) * 0.035;
          const fade = Math.min(1, Math.sin(t * Math.PI) * 2.4);
          // Diamond lozenge grid in (theta, t) space
          const u = (theta / (Math.PI * 2)) * cols;
          const v = (t - 0.06) / 0.88 * rows;
          if (t < 0.06 || t > 0.94) return base;
          const d1 = Math.abs(Math.sin(Math.PI * (u + v) * 0.5));
          const d2 = Math.abs(Math.sin(Math.PI * (u - v) * 0.5));
          const pillow = Math.pow(d1 * d2, 0.55) * 0.048 * fade;
          return base - 0.015 * fade + pillow;
        }),
        shellMaterial,
      );
      group.add(body);

      // Metallic domed hobnail bosses seated directly at each diamond vertex intersection
      for (let rIdx = 1; rIdx < rows; rIdx++) {
        const t = 0.06 + (rIdx / rows) * 0.88;
        const y = t * length;
        const baseR = lerpHandleRadius(t) + Math.sin(t * Math.PI) * 0.035 - 0.005;
        const offset = rIdx % 2 === 0 ? 0 : Math.PI / cols;
        for (let cIdx = 0; cIdx < cols; cIdx++) {
          const ang = (cIdx / cols) * Math.PI * 2 + offset;
          const stud = new Mesh(new SphereGeometry(0.03, 10, 8), accentMaterial);
          stud.scale.set(1, 1, 1);
          stud.position.set(Math.cos(ang) * baseR, y, Math.sin(ang) * baseR);
          group.add(stud);
        }
      }

      group.add(createBevelCollar(0.14, R_PH + 0.018, 0.028, accentMaterial));
      group.add(createBevelCollar(length - 0.14, R_HJ + 0.018, 0.026, accentMaterial));
      return { group, length };
    }

    case 'gothic-lancet': {
      const length = 4.35;
      const group = new Group();

      // Solid recessed inner octagonal core shaft spanning end-to-end
      const innerShaft = new Mesh(
        createFacetedShaft(length, 8, 24, (t) => lerpHandleRadius(t) * 0.76),
        shellMaterial,
      );
      group.add(innerShaft);

      // Solid mating plinth caps
      addHandleCaps(group, length, 0.34, 0.3, shellMaterial, accentMaterial);

      // 4 stepped gothic buttress piers running full length
      const pierAngles: number[] = [];
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        pierAngles.push(a);
        const cosA = Math.cos(a);
        const sinA = Math.sin(a);
        addHandleStrut(
          group,
          [
            new Vector3(cosA * 0.29, 0.24, sinA * 0.29),
            new Vector3(cosA * 0.37, length * 0.34, sinA * 0.37),
            new Vector3(cosA * 0.36, length * 0.68, sinA * 0.36),
            new Vector3(cosA * 0.27, length - 0.24, sinA * 0.27),
          ],
          0.044,
          shellMaterial,
          30,
          8,
        );
      }

      // Two tiers of pointed cathedral lancet arches springing between adjacent piers
      const tiers = [0.46, 0.8];
      for (const tierT of tiers) {
        const springY = (tierT - 0.24) * length;
        const apexY = tierT * length;
        const rSpring = lerpHandleRadius(tierT - 0.24) * 1.06;
        const rApex = lerpHandleRadius(tierT) * 1.04;

        for (let i = 0; i < 4; i++) {
          const a0 = pierAngles[i];
          const a1 = pierAngles[(i + 1) % 4];
          const midA = a0 + Math.PI / 4;
          const pL = new Vector3(Math.cos(a0) * rSpring, springY, Math.sin(a0) * rSpring);
          const pR = new Vector3(Math.cos(a1) * rSpring, springY, Math.sin(a1) * rSpring);
          const apex = new Vector3(Math.cos(midA) * rApex, apexY, Math.sin(midA) * rApex);

          for (const pS of [pL, pR]) {
            const halfArch = new CatmullRomCurve3([
              pS,
              pS.clone().lerp(apex, 0.55).add(new Vector3(0, 0.12, 0)),
              apex,
            ]);
            group.add(new Mesh(createVariableTube(halfArch, 14, 8, () => 0.025), accentMaterial));
          }

          // Glowing quatrefoil rose boss seated directly onto the inner shaft beneath each arch
          const bossR = lerpHandleRadius(tierT - 0.1) * 0.74;
          const boss = new Mesh(new OctahedronGeometry(0.055, 0), coreMaterial);
          boss.position.set(Math.cos(midA) * bossR, (tierT - 0.1) * length, Math.sin(midA) * bossR);
          group.add(boss);
        }
      }

      return { group, length };
    }

    case 'dueling-crook': {
      const length = 4.3;
      const group = new Group();

      // Ergonomic saber-crook sweep returning strictly to (0,0) at t=0 and t=1
      // Max |x| ~ 0.15, while min radius >= 0.32 so r - |x| >= 0.17 > CORE_MAX_R (0.10)
      const crookOffset = (t: number) => ({
        x: Math.sin(t * Math.PI) * 0.135 + Math.sin(t * Math.PI * 2) * 0.032,
        z: 0,
      });

      const body = new Mesh(
        createParametricShaftGeometry(
          length,
          80,
          44,
          (t, theta) => {
            const base = lerpHandleRadius(t);
            const fade = Math.sin(t * Math.PI);
            // Pronounced palm swell on +X around t=0.38, thumb rest flare on -X around t=0.78
            const palmSwell =
              Math.exp(-Math.pow((t - 0.38) * 3.8, 2)) *
              (0.06 + Math.max(0, Math.cos(theta)) * 0.055);
            const thumbFlare =
              Math.exp(-Math.pow((t - 0.78) * 5.2, 2)) *
              (0.035 + Math.max(0, -Math.cos(theta)) * 0.05);
            const oval = 1 + 0.07 * Math.cos(theta * 2) * fade;
            return base * oval + (palmSwell + thumbFlare) * fade;
          },
          crookOffset,
        ),
        shellMaterial,
      );
      group.add(body);

      // Contoured accent ferrule bands seated flush along the curved axis
      for (const bandT of [0.16, 0.84]) {
        const off = crookOffset(bandT);
        const r = lerpHandleRadius(bandT) + 0.04;
        const band = createBevelCollar(bandT * length, r, 0.024, accentMaterial);
        band.position.x = off.x;
        group.add(band);
      }

      group.add(createBevelCollar(0.05, R_PH + 0.014, 0.025, accentMaterial));
      group.add(createBevelCollar(length - 0.05, R_HJ + 0.014, 0.023, accentMaterial));
      return { group, length };
    }

    case 'stacked-washers': {
      const length = 4.15;
      const group = new Group();

      // Build continuous alternating wide beveled disc + narrow recessed shim profile
      const discs = 13;
      const profile: Array<[number, number]> = [
        [0, R_PH],
        [0.04, R_PH * 1.04],
      ];
      const shimYs: Array<{ y: number; r: number }> = [];

      const spanStart = 0.06;
      const spanEnd = 0.94;
      const step = (spanEnd - spanStart) / discs;

      for (let i = 0; i < discs; i++) {
        const t0 = spanStart + i * step;
        const tMid = t0 + step * 0.5;
        const t1 = t0 + step;
        const env = Math.sin(((tMid - spanStart) / (spanEnd - spanStart)) * Math.PI);
        const rDisc = lerpHandleRadius(tMid) + 0.045 + env * 0.035;
        const rGroove = lerpHandleRadius(tMid) - 0.045;

        profile.push([t0 + step * 0.08, rGroove]);
        profile.push([t0 + step * 0.2, rDisc]);
        profile.push([t1 - step * 0.2, rDisc]);
        profile.push([t1 - step * 0.08, rGroove]);

        if (i < discs - 1) {
          shimYs.push({ y: t1 * length, r: rGroove + 0.035 });
        }
      }
      profile.push([0.96, R_HJ * 1.04], [1, R_HJ]);

      group.add(new Mesh(createProfileLathe(length, profile, 40), shellMaterial));

      // Crisp metallic shim rings seated inside every washer groove
      for (const shim of shimYs) {
        group.add(createBevelCollar(shim.y, shim.r, 0.018, accentMaterial, 8, 36));
      }

      group.add(createBevelCollar(0.04 * length, R_PH * 1.04, 0.024, accentMaterial));
      group.add(createBevelCollar(0.96 * length, R_HJ * 1.04, 0.022, accentMaterial));
      return { group, length };
    }

    case 'barley-twist': {
      const length = 4.3;
      const group = new Group();

      // Solid closed-socket mating caps at bottom & top
      addHandleCaps(group, length, 0.34, 0.26, shellMaterial, accentMaterial);

      // Continuous glowing central core rod bridging cap-to-cap cleanly around wand core
      const innerCore = new Mesh(
        new CylinderGeometry(0.11, 0.115, length - 0.44, 16),
        coreMaterial,
      );
      innerCore.position.y = length * 0.5;
      group.add(innerCore);

      // 2 thick sculpted Jacobean barley-twist columns spiraling 2.5 turns around the hollow window
      const turns = 2.5;
      const steps = 84;
      for (let s = 0; s < 2; s++) {
        const phase = s * Math.PI;
        const pts: Vector3[] = [];
        for (let i = 0; i <= steps; i++) {
          const t = i / steps;
          const y = 0.22 + t * (length - 0.44);
          const ang = phase + t * Math.PI * 2 * turns;
          const endTuck = Math.sin(t * Math.PI);
          const orbitR = 0.15 + endTuck * 0.1;
          pts.push(new Vector3(Math.cos(ang) * orbitR, y, Math.sin(ang) * orbitR));
        }
        const col = new Mesh(
          createVariableTube(
            new CatmullRomCurve3(pts),
            96,
            14,
            (t) => 0.088 + Math.sin(t * Math.PI) * 0.032,
          ),
          shellMaterial,
        );
        group.add(col);

        // Delicate recessed accent fillet hugging the inside spiral crease
        const filletPts: Vector3[] = [];
        for (let i = 0; i <= 60; i++) {
          const t = i / 60;
          const y = 0.26 + t * (length - 0.52);
          const ang = phase + t * Math.PI * 2 * turns + 0.35;
          const orbitR = 0.17 + Math.sin(t * Math.PI) * 0.095;
          filletPts.push(new Vector3(Math.cos(ang) * orbitR, y, Math.sin(ang) * orbitR));
        }
        group.add(
          new Mesh(
            createVariableTube(new CatmullRomCurve3(filletPts), 72, 8, () => 0.022),
            accentMaterial,
          ),
        );
      }

      return { group, length };
    }

    default:
      return null;
  }
}
