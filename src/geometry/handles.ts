import {
  CatmullRomCurve3,
  CylinderGeometry,
  Group,
  Mesh,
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
  createRuneGlyphMeshes,
  createVariableTube,
  type PartBuildContext,
  R_HJ,
  R_PH,
} from './geometryUtils';
import { buildArcaneHandle } from './handles/arcaneHandles';
import { buildArtificeHandle } from './handles/artificeHandles';
import { buildCraftedHandle } from './handles/craftedHandles';
import { buildOrganicHandle } from './handles/organicHandles';

function lerpRadius(t: number): number {
  return R_PH * (1 - t) + R_HJ * t;
}

export function buildHandle(variantId: string, ctx: PartBuildContext): BuiltPart {
  const group = new Group();
  group.name = `handle_${variantId}`;
  const { shellMaterial, accentMaterial, coreMaterial } = ctx;

  switch (variantId) {
    case 'spiral-twist': {
      const length = 4.2;
      const geom = createParametricShaftGeometry(length, 72, 48, (t, theta) => {
        const base = lerpRadius(t) + Math.sin(t * Math.PI) * 0.04;
        const endFade = Math.sin(Math.min(1, Math.max(0, t)) * Math.PI);
        const helix = Math.sin(theta * 3 - t * Math.PI * 8) * 0.055 * endFade;
        return base + helix;
      });
      group.add(new Mesh(geom, shellMaterial));
      group.add(createBevelCollar(0.03, R_PH + 0.01, 0.025, accentMaterial));
      group.add(createBevelCollar(length - 0.03, R_HJ + 0.01, 0.022, accentMaterial));
      return { group, length };
    }

    case 'leather-wrap': {
      const length = 4.1;
      // Crisp overlapping diagonal wrapped leather bands (asymmetric lapped ridge)
      const geom = createParametricShaftGeometry(length, 96, 48, (t, theta) => {
        const base = lerpRadius(t) + Math.sin(t * Math.PI) * 0.025;
        const endFade = Math.min(1, Math.sin(t * Math.PI) * 2.2);
        const raw = t * 9.5 + theta / (Math.PI * 2);
        const phase = ((raw % 1) + 1) % 1;
        // Overlapping bevel: sharp tuck at phase = 0, swelling gently across strap width
        const strap = (Math.pow(phase, 0.35) * (1 - Math.pow(phase, 6))) * 0.042;
        return base + strap * endFade;
      });
      group.add(new Mesh(geom, shellMaterial));

      // Stitched collar trim rings
      group.add(createBevelCollar(0.18, R_PH + 0.02, 0.026, accentMaterial));
      group.add(createBevelCollar(length - 0.18, R_HJ + 0.02, 0.024, accentMaterial));
      return { group, length };
    }

    case 'fluted-column': {
      const length = 4.3;
      const geom = createParametricShaftGeometry(length, 48, 64, (t, theta) => {
        const base = lerpRadius(t) * (1 + 0.03 * Math.sin(t * Math.PI));
        const endFade = Math.pow(Math.sin(t * Math.PI), 0.55);
        // 10 concave classical flutes
        const flute = Math.abs(Math.sin(theta * 5));
        return base - (1 - flute) * 0.042 * endFade;
      });
      group.add(new Mesh(geom, shellMaterial));
      group.add(createBevelCollar(0.12, R_PH + 0.02, 0.032, accentMaterial));
      group.add(createBevelCollar(length - 0.12, R_HJ + 0.02, 0.028, accentMaterial));
      return { group, length };
    }

    case 'gnarled-root': {
      const length = 4.4;
      const geom = createParametricShaftGeometry(
        length,
        72,
        40,
        (t, theta) => {
          const base = lerpRadius(t);
          const endFade = Math.sin(t * Math.PI);
          const burl =
            (Math.sin(theta * 3 + t * 11) * 0.045 +
              Math.cos(theta * 5 - t * 17) * 0.025 +
              Math.sin(t * 23) * 0.02) *
            endFade;
          return base + burl;
        },
        (t) => {
          const endFade = Math.sin(t * Math.PI);
          return {
            x: Math.sin(t * Math.PI * 2.1) * 0.065 * endFade,
            z: Math.cos(t * Math.PI * 1.8) * 0.045 * endFade,
          };
        },
      );
      group.add(new Mesh(geom, shellMaterial));
      return { group, length };
    }

    case 'hex-faceted': {
      const length = 4.05;
      // Crisp 6-sided straight faceted shaft (0 twist) aligned cleanly with hexagonal collars
      const geom = createFacetedShaft(
        length,
        6,
        36,
        (t) => lerpRadius(t) + Math.sin(t * Math.PI) * 0.05,
        0,
      );
      group.add(new Mesh(geom, shellMaterial));
      group.add(createBevelCollar(0.08, R_PH + 0.015, 0.026, accentMaterial, 10, 6));
      group.add(createBevelCollar(length - 0.08, R_HJ + 0.015, 0.024, accentMaterial, 10, 6));
      return { group, length };
    }

    case 'bamboo-nodes': {
      const length = 4.35;
      const nodes = 4;
      const geom = createParametricShaftGeometry(length, 72, 36, (t) => {
        const base = lerpRadius(t) * 0.94;
        const segPos = (t * nodes) % 1;
        const nodeDist = Math.min(segPos, 1 - segPos);
        const ridge = t > 0.04 && t < 0.96 ? Math.exp(-Math.pow(nodeDist * 11, 2)) * 0.068 : 0;
        const waist = -Math.sin(segPos * Math.PI) * 0.02;
        return base + ridge + waist;
      });
      group.add(new Mesh(geom, shellMaterial));

      for (let i = 1; i < nodes; i++) {
        const ny = (i / nodes) * length;
        const nr = lerpRadius(i / nodes);
        group.add(createBevelCollar(ny, nr + 0.01, 0.02, accentMaterial));
      }
      return { group, length };
    }

    case 'ribbed-ergonomic': {
      const length = 4.1;
      const geom = createParametricShaftGeometry(length, 76, 40, (t) => {
        const base = lerpRadius(t);
        const swell = Math.sin(t * Math.PI) * 0.065;
        const fingerGrooves =
          t > 0.12 && t < 0.88 ? Math.sin((t - 0.12) * Math.PI * 10.5) * 0.028 : 0;
        return base + swell + fingerGrooves;
      });
      group.add(new Mesh(geom, shellMaterial));
      group.add(createBevelCollar(0.28, R_PH + 0.035, 0.024, accentMaterial));
      group.add(createBevelCollar(length - 0.28, R_HJ + 0.035, 0.022, accentMaterial));
      return { group, length };
    }

    case 'braided-cord': {
      const length = 4.2;
      // Central core sleeve
      const inner = new Mesh(
        new CylinderGeometry(R_HJ * 0.72, R_PH * 0.72, length, 24),
        shellMaterial,
      );
      inner.position.y = length / 2;
      group.add(inner);

      // True 3-strand over-under plait: 2 strands sweep clockwise, 1 counter-phase weaving radially over/under
      for (let s = 0; s < 3; s++) {
        const phase = (s / 3) * Math.PI * 2;
        const pts: Vector3[] = [];
        const steps = 64;
        for (let i = 0; i <= steps; i++) {
          const t = i / steps;
          const endTuck = Math.sin(t * Math.PI);
          // Alternating over-under angular & radial weave
          const weavePhase = t * Math.PI * 12 + phase;
          const ang = phase + t * Math.PI * 3.5 + Math.sin(weavePhase) * 0.42 * endTuck;
          const r =
            (lerpRadius(t) - 0.085) +
            Math.cos(weavePhase) * 0.048 * endTuck;
          pts.push(new Vector3(Math.cos(ang) * r, t * length, Math.sin(ang) * r));
        }
        const strand = new Mesh(
          createVariableTube(
            new CatmullRomCurve3(pts),
            76,
            10,
            (t) => 0.065 + Math.sin(t * Math.PI) * 0.035,
          ),
          s === 1 ? accentMaterial : shellMaterial,
        );
        group.add(strand);
      }

      group.add(createBevelCollar(0.05, R_PH + 0.015, 0.032, accentMaterial));
      group.add(createBevelCollar(length - 0.05, R_HJ + 0.015, 0.03, accentMaterial));
      return { group, length };
    }

    case 'spine-vertebrae': {
      const length = 4.25;
      // Inner spinal column
      const column = new Mesh(
        createParametricShaftGeometry(length, 32, 24, (t) => lerpRadius(t) * 0.68),
        shellMaterial,
      );
      group.add(column);

      // 8 articulated vertebrae discs with dorsal spinous crests + paired transverse wing spurs
      const count = 8;
      for (let i = 0; i < count; i++) {
        const t = (i + 0.5) / count;
        const y = t * length;
        const r = lerpRadius(t);
        const disc = new Mesh(
          createParametricShaftGeometry(0.32, 12, 28, (dt, theta) => {
            const waist = 1 - Math.sin(dt * Math.PI) * 0.16;
            const dorsal = Math.pow(Math.max(0, Math.cos(theta)), 7) * 0.13;
            const transverse = Math.pow(Math.abs(Math.sin(theta)), 6) * 0.065;
            return (r + 0.03) * waist + dorsal + transverse;
          }),
          shellMaterial,
        );
        disc.position.y = y - 0.16;
        group.add(disc);

        if (i < count - 1) {
          const padY = ((i + 1) / count) * length;
          group.add(createBevelCollar(padY, lerpRadius((i + 1) / count) * 0.78, 0.026, accentMaterial));
        }
      }
      group.add(createBevelCollar(0.04, R_PH, 0.026, accentMaterial));
      group.add(createBevelCollar(length - 0.04, R_HJ, 0.024, accentMaterial));
      return { group, length };
    }

    case 'runic-carvings': {
      const length = 4.2;
      const geom = createParametricShaftGeometry(length, 48, 44, (t) => {
        return lerpRadius(t) + Math.sin(t * Math.PI) * 0.035;
      });
      group.add(new Mesh(geom, shellMaterial));

      // Glowing inlaid sigil bands along the grip with flush tangent multi-stroke Elder Futhark glyphs
      const ringYs = [0.55, 1.5, 2.45, 3.4];
      const slopeRad = Math.atan2(R_PH - R_HJ, length);
      for (let b = 0; b < ringYs.length; b++) {
        const ry = ringYs[b];
        const t = ry / length;
        const r = lerpRadius(t) + Math.sin(t * Math.PI) * 0.035;
        const ring = new Mesh(new TorusGeometry(r + 0.008, 0.017, 10, 36), accentMaterial);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = ry;
        group.add(ring);

        if (b < ringYs.length - 1) {
          const midY = (ry + ringYs[b + 1]) * 0.5;
          const midT = midY / length;
          const midR = lerpRadius(midT) + Math.sin(midT * Math.PI) * 0.035;
          for (let k = 0; k < 4; k++) {
            const ang = (k / 4) * Math.PI * 2 + b * 0.4;
            const runeMeshes = createRuneGlyphMeshes(
              b + k,
              midR,
              midY,
              ang,
              0.38,
              slopeRad * 0.6,
              accentMaterial,
            );
            for (const m of runeMeshes) group.add(m);
          }
        }
      }
      return { group, length };
    }

    case 'briar-thorn': {
      const length = 4.25;
      const shaft = new Mesh(
        createParametricShaftGeometry(length, 48, 32, (t) => lerpRadius(t) * 0.92 + Math.sin(t * Math.PI) * 0.02),
        shellMaterial,
      );
      group.add(shaft);

      // Two counter-spiraling thorny briar vines hugging the shaft
      for (let v = 0; v < 2; v++) {
        const dir = v === 0 ? 1 : -1;
        const phase = v * Math.PI;
        const pts: Vector3[] = [];
        for (let i = 0; i <= 48; i++) {
          const t = i / 48;
          const ang = phase + dir * t * Math.PI * 5;
          const r = lerpRadius(t) * 0.94 + 0.028 * Math.sin(t * Math.PI);
          pts.push(new Vector3(Math.cos(ang) * r, t * length, Math.sin(ang) * r));
        }
        const vineCurve = new CatmullRomCurve3(pts);
        group.add(
          new Mesh(
            createVariableTube(vineCurve, 64, 10, (t) => 0.034 + Math.sin(t * Math.PI) * 0.015),
            shellMaterial,
          ),
        );

        // 7 sharp curved briar thorns + occasional glowing bud per vine
        for (let k = 1; k <= 7; k++) {
          const t = k / 8;
          const p = vineCurve.getPointAt(t);
          const out = new Vector3(p.x, 0, p.z).normalize();
          const thornCurve = new CatmullRomCurve3([
            p.clone(),
            p.clone().addScaledVector(out, 0.08).add(new Vector3(0, 0.06, 0)),
            p.clone().addScaledVector(out, 0.13).add(new Vector3(0, 0.12, 0)),
          ]);
          group.add(
            new Mesh(
              createBladeTube(
                thornCurve,
                8,
                (tt) => 0.026 * (1 - tt * 0.88),
                (tt) => 0.02 * (1 - tt * 0.88),
              ),
              accentMaterial,
            ),
          );

          if (k % 3 === 0) {
            const bud = new Mesh(new SphereGeometry(0.03, 8, 8), coreMaterial);
            bud.position.copy(p).addScaledVector(out, 0.035);
            group.add(bud);
          }
        }
      }

      group.add(createBevelCollar(0.05, R_PH + 0.01, 0.026, accentMaterial));
      group.add(createBevelCollar(length - 0.05, R_HJ + 0.01, 0.024, accentMaterial));
      return { group, length };
    }

    case 'ancient-bark':
    default: {
      if (variantId !== 'ancient-bark') {
        const custom =
          buildCraftedHandle(variantId, ctx) ??
          buildOrganicHandle(variantId, ctx) ??
          buildArcaneHandle(variantId, ctx) ??
          buildArtificeHandle(variantId, ctx);
        if (custom) {
          custom.group.name = `handle_${variantId}`;
          return custom;
        }
      }
      const length = 4.35;
      // Deeply fissured organic bark ridges with subtle trunk-sway
      const bark = new Mesh(
        createParametricShaftGeometry(
          length,
          96,
          56,
          (t, theta) => {
            const base = lerpRadius(t);
            const endFade = Math.sin(t * Math.PI);
            const furrow =
              Math.cos(theta * 6 + Math.sin(t * 7) * 0.8) * 0.038 +
              Math.sin(theta * 12 - t * 9) * 0.014;
            return base + furrow * endFade;
          },
          (t) => ({
            x: Math.sin(t * Math.PI * 1.4) * 0.022 * Math.sin(t * Math.PI),
            z: Math.cos(t * Math.PI * 1.2) * 0.018 * Math.sin(t * Math.PI),
          }),
        ),
        shellMaterial,
      );
      group.add(bark);

      // 3 glowing heartwood moss/sap veins tucked cleanly inside bark crevices
      for (let v = 0; v < 3; v++) {
        const angBase = (v / 3) * Math.PI * 2 + Math.PI / 6;
        const pts: Vector3[] = [];
        for (let i = 0; i <= 24; i++) {
          const t = 0.1 + (i / 24) * 0.8;
          const ang = angBase - Math.sin(t * 7) * 0.12;
          const r = lerpRadius(t) - 0.012;
          pts.push(new Vector3(Math.cos(ang) * r, t * length, Math.sin(ang) * r));
        }
        group.add(
          new Mesh(
            createVariableTube(
              new CatmullRomCurve3(pts),
              30,
              6,
              (t) => 0.016 * Math.sin(t * Math.PI),
            ),
            coreMaterial,
          ),
        );
      }

      group.add(createBevelCollar(0.06, R_PH + 0.008, 0.025, accentMaterial));
      group.add(createBevelCollar(length - 0.06, R_HJ + 0.008, 0.022, accentMaterial));
      return { group, length };
    }
  }
}
