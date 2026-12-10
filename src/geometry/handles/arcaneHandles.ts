import {
  CatmullRomCurve3,
  CylinderGeometry,
  Group,
  Mesh,
  OctahedronGeometry,
  TorusGeometry,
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

export function buildArcaneHandle(variantId: string, ctx: PartBuildContext): BuiltPart | null {
  const { shellMaterial, accentMaterial, coreMaterial } = ctx;

  switch (variantId) {
    case 'resonant-ring-array': {
      const length = 4.3;
      const group = new Group();

      // Solid closed-socket mating caps at both ends
      addHandleCaps(group, length, 0.34, 0.28, shellMaterial, accentMaterial);

      // Continuous glowing central energy conduit bridging bottom cap to top cap
      const conduit = new Mesh(
        new CylinderGeometry(0.125, 0.135, length - 0.34, 20),
        coreMaterial,
      );
      conduit.position.y = length * 0.5;
      group.add(conduit);

      // 3 continuous vertical structural guide-rails connecting both caps and every ring
      const railOrbit = 0.315;
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const rail = new Mesh(
          new CylinderGeometry(0.032, 0.032, length - 0.36, 10),
          shellMaterial,
        );
        rail.position.set(Math.cos(a) * railOrbit, length * 0.5, Math.sin(a) * railOrbit);
        group.add(rail);
      }

      // 7 spaced harmonic rings physically welded to the 3 guide-rails & spoked to central conduit
      const ringCount = 7;
      for (let rIdx = 0; rIdx < ringCount; rIdx++) {
        const u = rIdx / (ringCount - 1);
        const y = 0.62 + u * (length - 1.24);
        const ringR = 0.34 + Math.sin(u * Math.PI) * 0.065;

        group.add(createBevelCollar(y, ringR, 0.044, shellMaterial, 12, 36));
        group.add(createBevelCollar(y, ringR + 0.034, 0.015, accentMaterial, 8, 36));
        group.add(createBevelCollar(y, 0.145, 0.022, accentMaterial, 8, 24));

        // 3 radial spoke struts bridging central conduit collar through guide-rails to outer ring
        for (let s = 0; s < 3; s++) {
          const a = (s / 3) * Math.PI * 2;
          const spokeLen = ringR - 0.12;
          const spoke = new Mesh(new CylinderGeometry(0.02, 0.02, spokeLen, 8), shellMaterial);
          const midR = 0.12 + spokeLen * 0.5;
          spoke.position.set(Math.cos(a) * midR, y, Math.sin(a) * midR);
          spoke.rotation.y = -a;
          spoke.rotation.z = Math.PI / 2;
          group.add(spoke);
        }
      }

      return { group, length };
    }

    case 'raw-crystal-cluster': {
      const length = 4.3;
      const group = new Group();

      // Continuous faceted mineral core shaft + flush circular end caps
      const coreRock = new Mesh(
        createFacetedShaft(length, 7, 20, (t) => lerpHandleRadius(t) * 0.8),
        shellMaterial,
      );
      group.add(coreRock);
      addHandleCaps(group, length, 0.28, 0.29, shellMaterial, accentMaterial);

      // 16 asymmetric hexagonal quartz prisms deeply rooted inside the core shaft
      const count = 16;
      for (let i = 0; i < count; i++) {
        const u = i / (count - 1);
        const y = 0.45 + u * (length - 0.9);
        const ang = i * 2.39996; // golden angle spread
        const tilt = 0.22 + (i % 3) * 0.11;
        const prismH = 0.48 + ((i * 7) % 5) * 0.11;
        const prismR = 0.072 + (i % 3) * 0.014;
        const tipH = prismH * 0.34;
        const mat = i % 4 === 0 ? coreMaterial : i % 3 === 0 ? accentMaterial : shellMaterial;

        const shardGroup = new Group();
        // Base anchored deep inside the core shaft at r = 0.13
        shardGroup.position.set(Math.cos(ang) * 0.13, y, Math.sin(ang) * 0.13);
        shardGroup.rotation.y = -ang;
        shardGroup.rotation.z = -tilt;
        group.add(shardGroup);

        const body = new Mesh(new CylinderGeometry(prismR * 0.84, prismR, prismH, 6), mat);
        body.position.y = prismH * 0.5;
        shardGroup.add(body);

        const tip = new Mesh(new CylinderGeometry(0.002, prismR * 0.84, tipH, 6), mat);
        tip.position.y = prismH + tipH * 0.5;
        shardGroup.add(tip);
      }

      return { group, length };
    }

    case 'filigree-cage': {
      const length = 4.3;
      const group = new Group();

      addHandleCaps(group, length, 0.36, 0.27, shellMaterial, accentMaterial);

      // Continuous slender glowing core rod spanning cap to cap
      const coreRod = new Mesh(
        new CylinderGeometry(0.11, 0.115, length - 0.44, 16),
        coreMaterial,
      );
      coreRod.position.y = length * 0.5;
      group.add(coreRod);

      // 6 gracefully bowed ornamental filigree ribs anchored into both caps
      let sampleCurve: CatmullRomCurve3 | null = null;
      const ribs = 6;
      for (let i = 0; i < ribs; i++) {
        const a = (i / ribs) * Math.PI * 2;
        const cosA = Math.cos(a);
        const sinA = Math.sin(a);
        const curve = new CatmullRomCurve3([
          new Vector3(cosA * 0.26, 0.24, sinA * 0.26),
          new Vector3(cosA * 0.39, length * 0.32, sinA * 0.39),
          new Vector3(cosA * 0.42, length * 0.5, sinA * 0.42),
          new Vector3(cosA * 0.37, length * 0.68, sinA * 0.37),
          new Vector3(cosA * 0.25, length - 0.24, sinA * 0.25),
        ]);
        if (!sampleCurve) sampleCurve = curve;
        group.add(
          new Mesh(
            createVariableTube(curve, 32, 10, (t) => 0.028 + Math.sin(t * Math.PI) * 0.012),
            shellMaterial,
          ),
        );
      }

      // 3 horizontal filigree waist rings locked directly onto the rib centerline
      if (sampleCurve) {
        for (const u of [0.28, 0.5, 0.72]) {
          const p = sampleCurve.getPointAt(u);
          const exactR = Math.hypot(p.x, p.z);
          group.add(createBevelCollar(p.y, exactR, 0.024, accentMaterial, 10, 36));
        }
      }

      return { group, length };
    }

    case 'astral-meridian': {
      const length = 4.35;
      const group = new Group();

      addHandleCaps(group, length, 0.36, 0.27, shellMaterial, accentMaterial);

      // Continuous slim inner celestial spindle
      const spindle = new Mesh(
        new CylinderGeometry(0.11, 0.115, length - 0.44, 16),
        coreMaterial,
      );
      spindle.position.y = length * 0.5;
      group.add(spindle);

      // 4 orthogonal vertical meridian arches bridging bottom cap to top cap
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const cosA = Math.cos(a);
        const sinA = Math.sin(a);
        const rMid = i % 2 === 0 ? 0.43 : 0.39;
        addHandleStrut(
          group,
          [
            new Vector3(cosA * 0.26, 0.24, sinA * 0.26),
            new Vector3(cosA * rMid, length * 0.5, sinA * rMid),
            new Vector3(cosA * 0.25, length - 0.24, sinA * 0.25),
          ],
          0.032,
          i % 2 === 0 ? shellMaterial : accentMaterial,
          30,
          10,
        );
      }

      // 4 tilted celestial latitude/ecliptic rings welded to the arches with star-beads on the rings
      const rings = [
        { y: length * 0.26, r: 0.38, rotX: 0.28, rotZ: -0.22, mat: accentMaterial },
        { y: length * 0.44, r: 0.42, rotX: -0.34, rotZ: 0.26, mat: shellMaterial },
        { y: length * 0.6, r: 0.41, rotX: 0.32, rotZ: 0.28, mat: accentMaterial },
        { y: length * 0.76, r: 0.36, rotX: -0.25, rotZ: -0.24, mat: shellMaterial },
      ];
      for (let idx = 0; idx < rings.length; idx++) {
        const cfg = rings[idx];
        const ringGroup = new Group();
        ringGroup.position.y = cfg.y;
        ringGroup.rotation.set(cfg.rotX, 0, cfg.rotZ);
        group.add(ringGroup);

        const torus = new Mesh(new TorusGeometry(cfg.r, 0.022, 10, 36), cfg.mat);
        torus.rotation.x = Math.PI / 2;
        ringGroup.add(torus);

        // 2 radial spoke pins anchoring the ring cleanly into the central celestial spindle
        for (const sign of [-1, 1]) {
          const pin = new Mesh(new CylinderGeometry(0.015, 0.015, cfg.r * 2, 8), accentMaterial);
          pin.rotation.z = Math.PI / 2;
          if (idx % 2 === 1) pin.rotation.y = Math.PI / 2;
          pin.position.y = sign * 0.002;
          ringGroup.add(pin);
        }

        // 3 luminous star-beads seated directly ON the ring torus perimeter
        for (let b = 0; b < 3; b++) {
          const ba = (b / 3) * Math.PI * 2 + idx * 0.7;
          const star = new Mesh(new OctahedronGeometry(0.036, 0), coreMaterial);
          star.position.set(Math.cos(ba) * cfg.r, 0, Math.sin(ba) * cfg.r);
          ringGroup.add(star);
        }
      }

      return { group, length };
    }

    case 'hourglass-waist': {
      const length = 4.25;
      const group = new Group();

      // Dramatic continuous hourglass silhouette pinching to r=0.16 (safely enclosing CORE_MAX_R=0.10)
      const body = new Mesh(
        createProfileLathe(
          length,
          [
            [0, R_PH],
            [0.08, 0.37],
            [0.16, 0.38],
            [0.28, 0.25],
            [0.44, 0.165],
            [0.5, 0.155],
            [0.56, 0.165],
            [0.72, 0.24],
            [0.84, 0.365],
            [0.92, 0.35],
            [1, R_HJ],
          ],
          40,
        ),
        shellMaterial,
      );
      group.add(body);

      // Glowing chronomantic nexus band hugging the pinched waist
      group.add(createBevelCollar(length * 0.5, 0.18, 0.038, coreMaterial, 12, 32));
      group.add(createBevelCollar(0.16 * length, 0.382, 0.024, accentMaterial));
      group.add(createBevelCollar(0.84 * length, 0.368, 0.024, accentMaterial));

      // 4 sleek exterior tension pillars bridging the lower and upper flares
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const cosA = Math.cos(a);
        const sinA = Math.sin(a);
        addHandleStrut(
          group,
          [
            new Vector3(cosA * 0.34, 0.15 * length, sinA * 0.34),
            new Vector3(cosA * 0.33, 0.5 * length, sinA * 0.33),
            new Vector3(cosA * 0.33, 0.85 * length, sinA * 0.33),
          ],
          0.038,
          shellMaterial,
          24,
          10,
        );

        const collar = new Mesh(new CylinderGeometry(0.052, 0.052, 0.12, 12), accentMaterial);
        collar.position.set(cosA * 0.33, 0.5 * length, sinA * 0.33);
        group.add(collar);
      }

      return { group, length };
    }

    case 'twisted-prism': {
      const length = 4.25;
      const group = new Group();

      const twistRad = Math.PI * 1.5;
      // 4-sided faceted prism twisted along Y, easing smoothly to R_PH and R_HJ at ends
      const prism = new Mesh(
        createFacetedShaft(
          length,
          4,
          48,
          (t) => {
            const base = lerpHandleRadius(t) * 1.08;
            const endBlend = Math.sin(t * Math.PI);
            return lerpHandleRadius(t) * (1 - endBlend * 0.25) + base * (endBlend * 0.25) + 0.03 * endBlend;
          },
          twistRad,
        ),
        shellMaterial,
      );
      group.add(prism);

      // Solid circular mating collars at both ends for flush seam transitions
      addHandleCaps(group, length, 0.24, 0.29, shellMaterial, accentMaterial);

      // 4 continuous glowing edge conduit tubes tracing the twisted prism corners
      for (let k = 0; k < 4; k++) {
        const baseAng = (k / 4) * Math.PI * 2;
        const pts: Vector3[] = [];
        const steps = 48;
        for (let i = 0; i <= steps; i++) {
          const u = i / steps;
          const t = 0.04 + u * 0.92;
          const endBlend = Math.sin(t * Math.PI);
          const r =
            lerpHandleRadius(t) * (1 - endBlend * 0.25) +
            lerpHandleRadius(t) * 1.08 * (endBlend * 0.25) +
            0.03 * endBlend;
          const ang = baseAng + t * twistRad;
          // In createFacetedShaft, twist rotates (x, z) by +ang around Y: x' = x cos - z sin, z' = x sin + z cos
          // Notice createParametricShaftGeometry places vertices at (cos(theta)*r, sin(theta)*r), so rotating by +t*twistRad puts them at theta + t*twistRad
          pts.push(new Vector3(Math.cos(ang) * r, t * length, Math.sin(ang) * r));
        }
        group.add(
          new Mesh(
            createVariableTube(new CatmullRomCurve3(pts), 56, 8, () => 0.022),
            k % 2 === 0 ? coreMaterial : accentMaterial,
          ),
        );
      }

      return { group, length };
    }

    case 'split-geode': {
      const length = 4.3;
      const group = new Group();

      const smoothstep = (e0: number, e1: number, x: number) => {
        const u = Math.max(0, Math.min(1, (x - e0) / Math.max(1e-5, e1 - e0)));
        return u * u * (3 - 2 * u);
      };

      // Rugged rock barrel cleft wide open along +Z (theta = PI/2) while keeping r >= 0.145 around core
      const shell = new Mesh(
        createParametricShaftGeometry(length, 110, 64, (t, theta) => {
          const endEnv = Math.sin(t * Math.PI);
          const base = lerpHandleRadius(t) + endEnv * 0.075;
          const vMask = smoothstep(0.11, 0.23, t) * (1 - smoothstep(0.77, 0.89, t));

          // Wide flat-bottomed geode cavity centered at theta = PI/2 (+Z)
          const angDiff = Math.atan2(Math.sin(theta - Math.PI / 2), Math.cos(theta - Math.PI / 2));
          const angularCavity = Math.exp(-Math.pow(angDiff / 0.78, 4));
          const cavityDepth = vMask * angularCavity;

          // Distinct raised craggy stone lip framing the open geode rim
          const rimAng = Math.exp(-Math.pow((Math.abs(angDiff) - 0.88) / 0.16, 2));
          const rimTopBot =
            (Math.exp(-Math.pow((t - 0.14) / 0.045, 2)) +
              Math.exp(-Math.pow((t - 0.86) / 0.045, 2))) *
            Math.exp(-Math.pow(angDiff / 0.75, 2));
          const rimBump =
            (vMask * rimAng + rimTopBot) *
            (0.045 + Math.sin(t * 26 + theta * 6) * 0.014);

          const rockNoise =
            (Math.sin(theta * 7 + t * 13) * 0.016 + Math.cos(theta * 11 - t * 19) * 0.01) *
            endEnv;

          const targetR = base + rockNoise + rimBump - cavityDepth * 0.265;
          return Math.max(0.145, targetR);
        }),
        shellMaterial,
      );
      group.add(shell);

      // 24 faceted crystal teeth nestled INSIDE the wide open geode cavity (staying within the rim)
      const teeth = 24;
      for (let i = 0; i < teeth; i++) {
        const u = i / (teeth - 1);
        const y = 0.78 + u * (length - 1.56);
        const spread = ((i % 5) - 2) * 0.22; // spans across the open ~120 deg cavity
        const sideAng = Math.PI / 2 + spread + Math.sin(i * 1.9) * 0.06;
        const crystalH = 0.09 + (i % 3) * 0.025;
        const crystalR = 0.042 + (i % 2) * 0.012;
        const mat = i % 3 === 0 ? accentMaterial : coreMaterial;

        // Seat crystal base inside the concave wall at r = 0.138, angled toward the cavity opening
        const toothGrp = new Group();
        toothGrp.position.set(Math.cos(sideAng) * 0.138, y, Math.sin(sideAng) * 0.138);
        // Point +Y radially outward along sideAng, with slight varied cant toward +Z
        const cantAng = Math.PI / 2 + spread * 0.45;
        toothGrp.rotation.y = -cantAng;
        toothGrp.rotation.z = -(Math.PI / 2 - 0.28 * Math.sin(i * 2.3));
        group.add(toothGrp);

        const body = new Mesh(new CylinderGeometry(crystalR * 0.78, crystalR, crystalH, 6), mat);
        body.position.y = crystalH * 0.5;
        toothGrp.add(body);

        const tip = new Mesh(new CylinderGeometry(0.002, crystalR * 0.78, crystalH * 0.45, 6), mat);
        tip.position.y = crystalH + crystalH * 0.225;
        toothGrp.add(tip);
      }

      group.add(createBevelCollar(0.08, R_PH + 0.014, 0.025, accentMaterial));
      group.add(createBevelCollar(length - 0.08, R_HJ + 0.014, 0.023, accentMaterial));
      return { group, length };
    }

    default:
      return null;
  }
}
