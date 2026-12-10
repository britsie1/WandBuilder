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
  createBladeTube,
  createFacetedShaft,
  createProfileLathe,
  createSculptedLeafOrPetal,
  createSerpentHead,
  createVariableTube,
  type PartBuildContext,
  R_HJ,
  R_JT,
} from './geometryUtils';
import { buildArcaneJoint } from './joints/arcaneJoints';
import { buildArtificeJoint } from './joints/artificeJoints';
import { buildGuardJoint } from './joints/guardJoints';
import { buildNatureJoint } from './joints/natureJoints';

export function buildJoint(variantId: string, ctx: PartBuildContext): BuiltPart {
  const group = new Group();
  group.name = `joint_${variantId}`;
  const { shellMaterial, accentMaterial, coreMaterial } = ctx;

  switch (variantId) {
    case 'celtic-knot': {
      const length = 1.05;
      const body = new Mesh(
        createProfileLathe(length, [
          [0, R_HJ],
          [0.2, 0.3],
          [0.5, 0.27],
          [0.8, 0.25],
          [1, R_JT],
        ]),
        shellMaterial,
      );
      group.add(body);

      // 3 interlaced endless-knot strands weaving cleanly over & under around the ferrule
      for (let s = 0; s < 3; s++) {
        const phase = (s / 3) * Math.PI * 2;
        const pts: Vector3[] = [];
        const steps = 64;
        for (let i = 0; i <= steps; i++) {
          const t = i / steps;
          const ang = t * Math.PI * 2 + phase;
          const waveY = length * 0.5 + Math.sin(t * Math.PI * 6 + phase) * 0.22;
          const weaveR = 0.315 + Math.cos(t * Math.PI * 6 + phase) * 0.036;
          pts.push(new Vector3(Math.cos(ang) * weaveR, waveY, Math.sin(ang) * weaveR));
        }
        const strandCurve = new CatmullRomCurve3(pts, true);
        group.add(
          new Mesh(
            createVariableTube(strandCurve, 72, 10, () => 0.036, false),
            s === 0 ? accentMaterial : shellMaterial,
          ),
        );
      }

      group.add(createBevelCollar(0.06, R_HJ + 0.01, 0.026, accentMaterial));
      group.add(createBevelCollar(length - 0.06, R_JT + 0.01, 0.024, accentMaterial));
      return { group, length };
    }

    case 'twinned-serpents': {
      const length = 1.25;
      const sleeve = new Mesh(
        createProfileLathe(length, [
          [0, R_HJ],
          [0.2, 0.28],
          [0.8, 0.25],
          [1, R_JT],
        ]),
        shellMaterial,
      );
      group.add(sleeve);

      // True caduceus: twin serpents coiling in OPPOSITE helical directions
      for (let s = 0; s < 2; s++) {
        const dir = s === 0 ? 1 : -1;
        const phase = s * Math.PI;
        const pts: Vector3[] = [];
        for (let i = 0; i <= 42; i++) {
          const t = i / 42;
          const ang = phase + dir * t * Math.PI * 3.0;
          const r = 0.28 + Math.sin(t * Math.PI) * 0.11;
          pts.push(new Vector3(Math.cos(ang) * r, t * (length * 0.88), Math.sin(ang) * r));
        }
        const curve = new CatmullRomCurve3(pts);
        const serpent = new Mesh(
          createVariableTube(curve, 52, 12, (t) => 0.032 + Math.sin(t * Math.PI) * 0.034),
          shellMaterial,
        );
        group.add(serpent);

        // Sculpted serpent head with twin glowing eyes facing forward at the top
        const tipPos = curve.getPointAt(1);
        const tangent = curve.getTangentAt(1);
        const outward = new Vector3(tipPos.x, 0, tipPos.z).normalize();
        group.add(createSerpentHead(tipPos, tangent, outward, 1.05, shellMaterial, coreMaterial));
      }
      group.add(createBevelCollar(0.06, R_HJ + 0.01, 0.024, accentMaterial));
      return { group, length };
    }

    case 'leaf-vine': {
      const length = 1.15;
      const coreCollar = new Mesh(
        createProfileLathe(length, [
          [0, R_HJ],
          [0.3, 0.29],
          [0.75, 0.25],
          [1, R_JT],
        ]),
        shellMaterial,
      );
      group.add(coreCollar);

      // 6 sculpted flattened, pointed botanical calyx leaves unfurling outward
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const curve = new CatmullRomCurve3([
          new Vector3(Math.cos(ang) * 0.28, 0.08, Math.sin(ang) * 0.28),
          new Vector3(Math.cos(ang) * 0.43, 0.42, Math.sin(ang) * 0.43),
          new Vector3(Math.cos(ang) * 0.48, 0.78, Math.sin(ang) * 0.48),
          new Vector3(Math.cos(ang) * 0.36, 1.06, Math.sin(ang) * 0.36),
        ]);
        const leaf = new Mesh(
          createSculptedLeafOrPetal(
            curve,
            20,
            (t) => 0.035 + Math.sin(Math.pow(t, 0.75) * Math.PI) * 0.11,
            (t) => 0.016 + Math.sin(t * Math.PI) * 0.018,
            12,
          ),
          shellMaterial,
        );
        group.add(leaf);
      }

      // Delicate spiral vine wrap with glowing dew-buds
      const vinePts: Vector3[] = [];
      for (let i = 0; i <= 28; i++) {
        const t = i / 28;
        const ang = t * Math.PI * 4;
        const r = 0.295 - t * 0.04;
        vinePts.push(new Vector3(Math.cos(ang) * r, 0.1 + t * (length - 0.2), Math.sin(ang) * r));
      }
      const vineCurve = new CatmullRomCurve3(vinePts);
      group.add(new Mesh(createVariableTube(vineCurve, 36, 8, () => 0.018), accentMaterial));

      for (let b = 0; b < 3; b++) {
        const pt = vineCurve.getPointAt((b + 0.5) / 3);
        const dew = new Mesh(new SphereGeometry(0.032, 8, 8), coreMaterial);
        dew.position.copy(pt);
        group.add(dew);
      }
      return { group, length };
    }

    case 'arcane-astrolabe': {
      const length = 1.35;
      const bottomCap = new Mesh(
        createProfileLathe(0.24, [
          [0, R_HJ],
          [0.6, R_HJ * 1.12],
          [1, 0.26],
        ]),
        shellMaterial,
      );
      group.add(bottomCap);

      const topCap = new Mesh(
        createProfileLathe(0.24, [
          [0, 0.26],
          [0.5, R_JT * 1.15],
          [1, R_JT],
        ]),
        shellMaterial,
      );
      topCap.position.y = length - 0.24;
      group.add(topCap);

      // Widened arched struts for crisp clearance around rotating gimbal rings
      for (let i = 0; i < 2; i++) {
        const sign = i === 0 ? 1 : -1;
        const strut = new Mesh(
          createVariableTube(
            new CatmullRomCurve3([
              new Vector3(sign * 0.26, 0.16, 0),
              new Vector3(sign * 0.6, length * 0.5, 0),
              new Vector3(sign * 0.24, length - 0.16, 0),
            ]),
            24,
            10,
            () => 0.042,
          ),
          shellMaterial,
        );
        group.add(strut);
      }

      // Revolving gimbal rings around the glowing core
      const ring1 = new Mesh(new TorusGeometry(0.45, 0.03, 12, 42), shellMaterial);
      ring1.position.y = length * 0.5;
      ring1.rotation.x = 0.45;
      ring1.userData.animate = 'astrolabe';
      ring1.userData.axis = 'y';
      ring1.userData.speed = 0.9;
      group.add(ring1);

      const ring2 = new Mesh(new TorusGeometry(0.35, 0.025, 12, 36), accentMaterial);
      ring2.position.y = length * 0.5;
      ring2.rotation.z = 0.65;
      ring2.userData.animate = 'astrolabe';
      ring2.userData.axis = 'x';
      ring2.userData.speed = -1.2;
      group.add(ring2);

      const coreBeacon = new Mesh(new OctahedronGeometry(0.16, 1), coreMaterial);
      coreBeacon.position.y = length * 0.5;
      coreBeacon.userData.coreAnim = 'spin';
      group.add(coreBeacon);
      return { group, length };
    }

    case 'flared-crossguard': {
      const length = 1.0;
      const hub = new Mesh(
        createProfileLathe(length, [
          [0, R_HJ],
          [0.35, 0.39],
          [0.65, 0.35],
          [1, R_JT],
        ]),
        shellMaterial,
      );
      group.add(hub);

      // Diamond-profiled swept dueling quillons flaring outward like wings
      const quillonCurve = new CatmullRomCurve3([
        new Vector3(-0.94, 0.74, 0),
        new Vector3(-0.48, 0.42, 0),
        new Vector3(0, 0.45, 0),
        new Vector3(0.48, 0.42, 0),
        new Vector3(0.94, 0.74, 0),
      ]);
      const quillons = new Mesh(
        createBladeTube(
          quillonCurve,
          36,
          (t) => {
            const dist = Math.abs(t - 0.5) * 2;
            return 0.13 * (1 - dist * 0.76);
          },
          (t) => {
            const dist = Math.abs(t - 0.5) * 2;
            return 0.075 * (1 - dist * 0.72);
          },
        ),
        shellMaterial,
      );
      group.add(quillons);

      // Independent front & back focal jewels (no shared geometry)
      const jewelFront = new Mesh(new OctahedronGeometry(0.12, 0), coreMaterial);
      jewelFront.position.set(0, 0.45, 0.37);
      group.add(jewelFront);

      const jewelBack = new Mesh(new OctahedronGeometry(0.12, 0), coreMaterial);
      jewelBack.position.set(0, 0.45, -0.37);
      group.add(jewelBack);
      return { group, length };
    }

    case 'crystal-cage': {
      const length = 1.3;
      const bot = new Mesh(
        createProfileLathe(0.24, [
          [0, R_HJ],
          [0.6, R_HJ * 1.1],
          [1, 0.28],
        ]),
        shellMaterial,
      );
      group.add(bot);

      const top = new Mesh(
        createProfileLathe(0.24, [
          [0, 0.26],
          [0.4, R_JT * 1.15],
          [1, R_JT],
        ]),
        shellMaterial,
      );
      top.position.y = length - 0.24;
      group.add(top);

      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const rib = new Mesh(
          createVariableTube(
            new CatmullRomCurve3([
              new Vector3(Math.cos(a) * 0.27, 0.18, Math.sin(a) * 0.27),
              new Vector3(Math.cos(a) * 0.42, length * 0.5, Math.sin(a) * 0.42),
              new Vector3(Math.cos(a) * 0.25, length - 0.18, Math.sin(a) * 0.25),
            ]),
            20,
            10,
            () => 0.044,
          ),
          shellMaterial,
        );
        group.add(rib);
      }

      const prism = new Mesh(new OctahedronGeometry(0.19, 0), coreMaterial);
      prism.scale.set(0.85, 1.45, 0.85);
      prism.position.y = length * 0.5;
      prism.userData.coreAnim = 'spin';
      group.add(prism);

      group.add(createBevelCollar(0.2, 0.32, 0.024, accentMaterial));
      group.add(createBevelCollar(length - 0.2, 0.27, 0.022, accentMaterial));
      return { group, length };
    }

    case 'alchemical-gear': {
      const length = 0.98;
      const body = new Mesh(
        createProfileLathe(length, [
          [0, R_HJ],
          [0.25, 0.33],
          [0.75, 0.27],
          [1, R_JT],
        ]),
        shellMaterial,
      );
      group.add(body);

      // Rotating clockwork spur gear hub with 12 radial involute-style box teeth
      const gearHub = new Group();
      gearHub.position.y = length * 0.46;
      gearHub.userData.animate = 'gear';
      gearHub.userData.speed = 0.45;
      group.add(gearHub);

      const gearDisk = new Mesh(new CylinderGeometry(0.41, 0.41, 0.14, 24), shellMaterial);
      gearHub.add(gearDisk);

      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2;
        const tooth = new Mesh(new BoxGeometry(0.095, 0.135, 0.068), accentMaterial);
        tooth.position.set(Math.cos(ang) * 0.43, 0, Math.sin(ang) * 0.43);
        tooth.rotation.y = -ang;
        gearHub.add(tooth);
      }

      const upperCog = new Mesh(new CylinderGeometry(0.32, 0.34, 0.1, 16), accentMaterial);
      upperCog.position.y = length * 0.72;
      group.add(upperCog);
      return { group, length };
    }

    case 'crown-collar': {
      const length = 1.1;
      const sleeve = new Mesh(
        createProfileLathe(length, [
          [0, R_HJ],
          [0.25, 0.36],
          [0.65, 0.32],
          [0.85, 0.26],
          [1, R_JT],
        ]),
        shellMaterial,
      );
      group.add(sleeve);

      // 8 outward-flared gothic lancet battlements pointing up toward the shaft
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const spireCurve = new CatmullRomCurve3([
          new Vector3(Math.cos(a) * 0.35, 0.18, Math.sin(a) * 0.35),
          new Vector3(Math.cos(a) * 0.41, 0.62, Math.sin(a) * 0.41),
          new Vector3(Math.cos(a) * 0.46, 1.0, Math.sin(a) * 0.46),
        ]);
        const spire = new Mesh(
          createBladeTube(
            spireCurve,
            12,
            (t) => 0.064 * (1 - t * 0.85),
            (t) => 0.045 * (1 - t * 0.85),
          ),
          shellMaterial,
        );
        group.add(spire);

        const tipDot = new Mesh(new OctahedronGeometry(0.028, 0), accentMaterial);
        tipDot.position.set(Math.cos(a) * 0.46, 1.01, Math.sin(a) * 0.46);
        group.add(tipDot);
      }
      group.add(createBevelCollar(0.24, 0.37, 0.03, accentMaterial));
      return { group, length };
    }

    case 'hex-coupling': {
      const length = 1.05;
      // Smoothly beveled chamfer ramps up to a crisp hex flange and down to R_JT
      const hex = new Mesh(
        createFacetedShaft(length, 6, 24, (t) => {
          if (t < 0.16) return R_HJ;
          if (t < 0.28) {
            const k = (t - 0.16) / 0.12;
            return R_HJ * (1 - k) + 0.39 * k;
          }
          if (t < 0.68) return 0.39;
          if (t < 0.82) {
            const k = (t - 0.68) / 0.14;
            return 0.39 * (1 - k) + R_JT * k;
          }
          return R_JT;
        }),
        shellMaterial,
      );
      group.add(hex);
      group.add(createBevelCollar(0.28, 0.39, 0.024, accentMaterial, 8, 6));
      group.add(createBevelCollar(0.68, 0.39, 0.024, accentMaterial, 8, 6));
      return { group, length };
    }

    case 'woven-wire': {
      const length = 1.1;
      const base = new Mesh(
        createProfileLathe(length, [
          [0, R_HJ],
          [0.5, 0.28],
          [1, R_JT],
        ]),
        shellMaterial,
      );
      group.add(base);

      // Continuous multi-turn helical coiled wire wrap
      const coilPts: Vector3[] = [];
      const coilSteps = 120;
      const turns = 6.5;
      for (let i = 0; i <= coilSteps; i++) {
        const t = i / coilSteps;
        const ang = t * Math.PI * 2 * turns;
        const r = R_HJ * (1 - t) + R_JT * t + 0.022 + Math.sin(t * Math.PI) * 0.035;
        coilPts.push(new Vector3(Math.cos(ang) * r, 0.05 + t * (length - 0.1), Math.sin(ang) * r));
      }
      group.add(
        new Mesh(createVariableTube(new CatmullRomCurve3(coilPts), 140, 8, () => 0.026), shellMaterial),
      );

      // Two opposing diagonal filigree lashing wires
      for (let s = 0; s < 2; s++) {
        const dir = s === 0 ? 1 : -1;
        const lashPts: Vector3[] = [];
        for (let i = 0; i <= 36; i++) {
          const t = i / 36;
          const ang = s * Math.PI + dir * t * Math.PI * 3.0;
          const r = R_HJ * (1 - t) + R_JT * t + 0.04 + Math.sin(t * Math.PI) * 0.032;
          lashPts.push(new Vector3(Math.cos(ang) * r, 0.06 + t * (length - 0.12), Math.sin(ang) * r));
        }
        group.add(
          new Mesh(createVariableTube(new CatmullRomCurve3(lashPts), 44, 8, () => 0.017), accentMaterial),
        );
      }

      group.add(createBevelCollar(0.05, R_HJ + 0.012, 0.025, accentMaterial));
      group.add(createBevelCollar(length - 0.05, R_JT + 0.012, 0.022, accentMaterial));
      return { group, length };
    }

    case 'fae-wings': {
      const length = 1.2;
      const chalice = new Mesh(
        createProfileLathe(length, [
          [0, R_HJ],
          [0.32, 0.33],
          [0.68, 0.3],
          [1, R_JT],
        ]),
        shellMaterial,
      );
      group.add(chalice);

      // Symmetrical upper & lower dragonfly/fae wing-guards on ±X
      for (const sign of [-1, 1]) {
        // Upper swept wing frame
        const upperFrame = new CatmullRomCurve3([
          new Vector3(sign * 0.24, 0.62, 0),
          new Vector3(sign * 0.72, 0.96, 0.04),
          new Vector3(sign * 1.05, 0.88, -0.02),
          new Vector3(sign * 0.76, 0.64, 0),
          new Vector3(sign * 0.26, 0.54, 0),
        ]);
        group.add(
          new Mesh(
            createBladeTube(
              upperFrame,
              32,
              (t) => 0.032 * (0.4 + Math.sin(t * Math.PI) * 0.8),
              () => 0.022,
            ),
            shellMaterial,
          ),
        );

        // Glowing inner wing vane rib
        const upperVein = new CatmullRomCurve3([
          new Vector3(sign * 0.28, 0.59, 0),
          new Vector3(sign * 0.66, 0.81, 0.02),
          new Vector3(sign * 0.94, 0.83, 0),
        ]);
        group.add(
          new Mesh(
            createSculptedLeafOrPetal(
              upperVein,
              16,
              (t) => 0.02 + Math.sin(t * Math.PI) * 0.11,
              () => 0.01,
              10,
            ),
            accentMaterial,
          ),
        );

        // Lower delicate hind-wing frame
        const lowerFrame = new CatmullRomCurve3([
          new Vector3(sign * 0.26, 0.48, 0),
          new Vector3(sign * 0.62, 0.36, 0.03),
          new Vector3(sign * 0.82, 0.2, -0.02),
          new Vector3(sign * 0.54, 0.22, 0),
          new Vector3(sign * 0.28, 0.38, 0),
        ]);
        group.add(
          new Mesh(
            createBladeTube(lowerFrame, 26, () => 0.024, () => 0.016),
            shellMaterial,
          ),
        );
      }

      // Front & back glowing dewdrop crystals
      for (const zSign of [-1, 1]) {
        const drop = new Mesh(new OctahedronGeometry(0.11, 0), coreMaterial);
        drop.scale.set(0.85, 1.35, 0.65);
        drop.position.set(0, 0.54, zSign * 0.34);
        group.add(drop);
      }

      group.add(createBevelCollar(0.08, R_HJ + 0.01, 0.024, accentMaterial));
      group.add(createBevelCollar(length - 0.08, R_JT + 0.01, 0.022, accentMaterial));
      return { group, length };
    }

    case 'fern-fiddlehead':
    default: {
      if (variantId !== 'fern-fiddlehead') {
        const custom =
          buildGuardJoint(variantId, ctx) ??
          buildNatureJoint(variantId, ctx) ??
          buildArcaneJoint(variantId, ctx) ??
          buildArtificeJoint(variantId, ctx);
        if (custom) {
          custom.group.name = `joint_${variantId}`;
          return custom;
        }
      }
      const length = 1.15;
      const collar = new Mesh(
        createProfileLathe(length, [
          [0, R_HJ],
          [0.35, 0.31],
          [0.75, 0.27],
          [1, R_JT],
        ]),
        shellMaterial,
      );
      group.add(collar);

      // 4 spiral-curled fern fiddlehead croziers around the ferrule
      for (let i = 0; i < 4; i++) {
        const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const cosA = Math.cos(ang);
        const sinA = Math.sin(ang);
        const pts: Vector3[] = [];
        const steps = 36;
        for (let k = 0; k <= steps; k++) {
          const t = k / steps;
          if (t < 0.45) {
            const u = t / 0.45;
            const r = 0.29 + u * 0.16;
            const y = 0.08 + u * 0.66;
            pts.push(new Vector3(cosA * r, y, sinA * r));
          } else {
            // Tight logarithmic crozier spiral at the top
            const u = (t - 0.45) / 0.55;
            const theta = u * Math.PI * 2.4;
            const spiralR = 0.14 * (1 - u * 0.72);
            const centerR = 0.35;
            const centerY = 0.84;
            const r = centerR + Math.cos(theta) * spiralR;
            const y = centerY + Math.sin(theta) * spiralR;
            pts.push(new Vector3(cosA * r, y, sinA * r));
          }
        }
        const crozierCurve = new CatmullRomCurve3(pts);
        group.add(
          new Mesh(
            createVariableTube(crozierCurve, 44, 10, (t) => 0.048 * (1 - t * 0.68)),
            shellMaterial,
          ),
        );

        const endPt = crozierCurve.getPointAt(1);
        const spore = new Mesh(new SphereGeometry(0.042, 10, 8), coreMaterial);
        spore.position.copy(endPt);
        group.add(spore);
      }

      group.add(createBevelCollar(0.08, R_HJ + 0.015, 0.025, accentMaterial));
      return { group, length };
    }
  }
}
