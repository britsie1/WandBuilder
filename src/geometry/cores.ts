import {
  CatmullRomCurve3,
  CylinderGeometry,
  Group,
  Mesh,
  OctahedronGeometry,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three/webgpu';
import { createSculptedLeafOrPetal, createVariableTube, type PartBuildContext } from './geometryUtils';

function coreEnvelope(t: number): number {
  return 0.085 * (1 - t * 0.62);
}

export function buildCore(
  variantId: string,
  startY: number,
  endY: number,
  ctx: PartBuildContext,
): Group {
  const group = new Group();
  group.name = `core_${variantId}`;
  const length = Math.max(2, endY - startY);
  const { coreMaterial, accentMaterial } = ctx;

  const container = new Group();
  container.position.y = startY;
  group.add(container);

  switch (variantId) {
    case 'phoenix-feather': {
      // Radiant curved quill rachis + angled plumed barbs
      const rachisPts: Vector3[] = [];
      for (let i = 0; i <= 24; i++) {
        const t = i / 24;
        rachisPts.push(new Vector3(Math.sin(t * Math.PI * 2) * 0.025, t * length, 0));
      }
      const rachis = new Mesh(
        createVariableTube(new CatmullRomCurve3(rachisPts), 40, 10, (t) => 0.024 * (1 - t * 0.45)),
        coreMaterial,
      );
      container.add(rachis);

      const barbCount = 26;
      for (let i = 1; i < barbCount; i++) {
        const t = i / barbCount;
        const y = t * length;
        const span = coreEnvelope(t) * 1.05;
        for (const sign of [-1, 1]) {
          const barb = new Mesh(
            new CylinderGeometry(0.004, 0.012, span * 1.45, 6),
            i % 2 === 0 ? coreMaterial : accentMaterial,
          );
          barb.position.set(sign * span * 0.42, y + 0.08, 0);
          barb.rotation.z = -sign * 0.95;
          barb.rotation.y = (i % 3) * 0.25;
          container.add(barb);
        }
      }
      container.userData.coreAnim = 'slow-spin';
      break;
    }

    case 'dragon-heartstring': {
      // Twin muscular braided sinew cords pulsing in double helix
      for (let s = 0; s < 2; s++) {
        const phase = s * Math.PI;
        const pts: Vector3[] = [];
        for (let i = 0; i <= 48; i++) {
          const t = i / 48;
          const ang = phase + t * Math.PI * 10;
          const rad = coreEnvelope(t) * 0.58;
          pts.push(new Vector3(Math.cos(ang) * rad, t * length, Math.sin(ang) * rad));
        }
        const cord = new Mesh(
          createVariableTube(new CatmullRomCurve3(pts), 64, 10, (t) => 0.028 * (1 - t * 0.4)),
          s === 0 ? coreMaterial : accentMaterial,
        );
        container.add(cord);
      }
      container.userData.coreAnim = 'pulse-spin';
      break;
    }

    case 'unicorn-hair': {
      // Triple iridescent fine braided strands
      for (let s = 0; s < 3; s++) {
        const phase = (s / 3) * Math.PI * 2;
        const pts: Vector3[] = [];
        for (let i = 0; i <= 54; i++) {
          const t = i / 54;
          const ang = phase + t * Math.PI * 14;
          const rad = coreEnvelope(t) * 0.52;
          pts.push(new Vector3(Math.cos(ang) * rad, t * length, Math.sin(ang) * rad));
        }
        const strand = new Mesh(
          createVariableTube(new CatmullRomCurve3(pts), 64, 8, (t) => 0.017 * (1 - t * 0.35)),
          s === 0 ? coreMaterial : accentMaterial,
        );
        container.add(strand);
      }
      container.userData.coreAnim = 'slow-spin';
      break;
    }

    case 'starlight-thread': {
      // Luminous central filament studded with glowing stars
      const thread = new Mesh(
        new CylinderGeometry(0.012, 0.02, length, 10),
        accentMaterial,
      );
      thread.position.y = length / 2;
      container.add(thread);

      const starCount = 14;
      for (let i = 0; i < starCount; i++) {
        const t = (i + 0.5) / starCount;
        const ang = i * 2.1;
        const r = coreEnvelope(t) * 0.55;
        const star = new Mesh(
          new OctahedronGeometry(0.048 * (1 - t * 0.4), 0),
          coreMaterial,
        );
        star.position.set(Math.cos(ang) * r, t * length, Math.sin(ang) * r);
        star.userData.coreAnim = 'spin';
        container.add(star);
      }
      container.userData.coreAnim = 'slow-spin';
      break;
    }

    case 'thunderbird-feather': {
      // Jagged lightning spine + angled electric-arc feather barbs
      const zigPts: Vector3[] = [];
      const steps = 22;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const amp = i === 0 || i === steps ? 0 : coreEnvelope(t) * 0.55;
        const ang = i * 1.9;
        zigPts.push(new Vector3(Math.cos(ang) * amp, t * length, Math.sin(ang) * amp));
      }
      const zigCurve = new CatmullRomCurve3(zigPts);
      const arc = new Mesh(
        createVariableTube(zigCurve, 52, 8, (t) => 0.02 * (1 - t * 0.45)),
        coreMaterial,
      );
      container.add(arc);

      // Sharp angled electric feather barbs branching from the storm spine
      const barbCount = 18;
      for (let i = 1; i < barbCount; i++) {
        const t = i / barbCount;
        const base = zigCurve.getPointAt(t);
        const span = coreEnvelope(t) * 0.9;
        for (const sign of [-1, 1]) {
          const barbCurve = new CatmullRomCurve3([
            base.clone(),
            base.clone().add(new Vector3(sign * span * 0.55, 0.14, (i % 2 === 0 ? 1 : -1) * 0.015)),
            base.clone().add(new Vector3(sign * span * 0.95, 0.24, 0)),
          ]);
          container.add(
            new Mesh(
              createVariableTube(barbCurve, 6, 5, (bt) => 0.011 * (1 - bt * 0.78)),
              i % 2 === 0 ? accentMaterial : coreMaterial,
            ),
          );
        }
      }
      container.userData.coreAnim = 'pulse-spin';
      break;
    }

    case 'basilisk-fang': {
      // Curved tapered conical venom-fang splinters arrayed along an emerald spine
      const spine = new Mesh(new CylinderGeometry(0.01, 0.02, length, 8), accentMaterial);
      spine.position.y = length / 2;
      container.add(spine);

      const fangs = 11;
      for (let i = 0; i < fangs; i++) {
        const t = (i + 0.5) / fangs;
        const ang = i * 1.75;
        const yBase = t * length;
        const fangLen = 0.28 * (1 - t * 0.35);
        const fangCurve = new CatmullRomCurve3([
          new Vector3(Math.cos(ang) * 0.012, yBase, Math.sin(ang) * 0.012),
          new Vector3(Math.cos(ang) * 0.048, yBase + fangLen * 0.55, Math.sin(ang) * 0.048),
          new Vector3(Math.cos(ang) * 0.028, yBase + fangLen, Math.sin(ang) * 0.028),
        ]);
        container.add(
          new Mesh(
            createVariableTube(fangCurve, 10, 8, (ft) => 0.028 * (1 - t * 0.35) * (1 - ft * 0.92)),
            coreMaterial,
          ),
        );
      }
      container.userData.coreAnim = 'slow-spin';
      break;
    }

    case 'veela-hair': {
      // Sinuous golden-rose dancing ribbon wave
      const pts: Vector3[] = [];
      for (let i = 0; i <= 60; i++) {
        const t = i / 60;
        const r = coreEnvelope(t) * 0.68;
        const ang = t * Math.PI * 10;
        pts.push(new Vector3(Math.cos(ang) * r, t * length, Math.sin(ang) * r));
      }
      const ribbon = new Mesh(
        createVariableTube(new CatmullRomCurve3(pts), 72, 8, (t, theta) => {
          const flat = 1 + 0.65 * Math.cos(theta * 2);
          return 0.022 * flat * (1 - t * 0.35);
        }),
        coreMaterial,
      );
      container.add(ribbon);
      container.userData.coreAnim = 'slow-spin';
      break;
    }

    case 'thestral-hair': {
      // Spectral dark-violet helix ringed by floating halo rings
      const pts: Vector3[] = [];
      for (let i = 0; i <= 48; i++) {
        const t = i / 48;
        const ang = t * Math.PI * 8;
        const r = coreEnvelope(t) * 0.48;
        pts.push(new Vector3(Math.cos(ang) * r, t * length, Math.sin(ang) * r));
      }
      const hair = new Mesh(
        createVariableTube(new CatmullRomCurve3(pts), 56, 10, (t) => 0.021 * (1 - t * 0.4)),
        coreMaterial,
      );
      container.add(hair);

      for (let i = 1; i <= 9; i++) {
        const t = i / 10;
        const halo = new Mesh(
          new TorusGeometry(coreEnvelope(t) * 0.78, 0.011, 8, 20),
          accentMaterial,
        );
        halo.rotation.x = Math.PI / 2 + (i % 2 === 0 ? 0.35 : -0.35);
        halo.position.y = t * length;
        container.add(halo);
      }
      container.userData.coreAnim = 'slow-spin';
      break;
    }

    case 'kraken-coral': {
      // Branching bioluminescent sea-coral trunk with true curved branches connecting every pearl polyp
      const trunkPts: Vector3[] = [];
      for (let i = 0; i <= 32; i++) {
        const t = i / 32;
        trunkPts.push(
          new Vector3(
            Math.sin(t * 14) * 0.022,
            t * length,
            Math.cos(t * 11) * 0.022,
          ),
        );
      }
      const trunkCurve = new CatmullRomCurve3(trunkPts);
      const trunk = new Mesh(
        createVariableTube(trunkCurve, 44, 10, (t) => 0.028 * (1 - t * 0.48)),
        coreMaterial,
      );
      container.add(trunk);

      for (let i = 0; i < 12; i++) {
        const t = (i + 0.5) / 12;
        const ang = i * 2.3;
        const r = coreEnvelope(t) * 0.72;
        const origin = trunkCurve.getPointAt(t);
        const pearlPos = new Vector3(Math.cos(ang) * r, t * length + 0.14, Math.sin(ang) * r);
        const midPos = origin.clone().lerp(pearlPos, 0.5).add(new Vector3(0, 0.04, 0));

        // Curved coral branch connecting trunk to polyp pearl
        const branchCurve = new CatmullRomCurve3([origin, midPos, pearlPos]);
        container.add(
          new Mesh(
            createVariableTube(branchCurve, 8, 6, (bt) => 0.015 * (1 - bt * 0.45)),
            coreMaterial,
          ),
        );

        const pearl = new Mesh(new SphereGeometry(0.026 * (1 - t * 0.35), 10, 8), accentMaterial);
        pearl.position.copy(pearlPos);
        container.add(pearl);
      }
      container.userData.coreAnim = 'slow-spin';
      break;
    }

    case 'aether-spine': {
      // Levitating chain of counter-rotating crystal octahedra along an energy beam
      const beam = new Mesh(new CylinderGeometry(0.01, 0.016, length, 8), accentMaterial);
      beam.position.y = length / 2;
      container.add(beam);

      const nodes = 13;
      for (let i = 0; i < nodes; i++) {
        const t = (i + 0.5) / nodes;
        const rad = 0.068 * (1 - t * 0.45);
        const prism = new Mesh(new OctahedronGeometry(rad, 0), coreMaterial);
        prism.scale.set(0.85, 1.55, 0.85);
        prism.position.y = t * length;
        prism.rotation.y = i * 0.45;
        prism.userData.coreAnim = 'spin';
        container.add(prism);
      }
      container.userData.coreAnim = 'slow-spin';
      break;
    }

    case 'dryad-heartwood': {
      // 3 intertwined living heartwood root-veins cradling golden-amber sap droplets
      for (let s = 0; s < 3; s++) {
        const phase = (s / 3) * Math.PI * 2;
        const pts: Vector3[] = [];
        for (let i = 0; i <= 40; i++) {
          const t = i / 40;
          const ang = phase + t * Math.PI * 6 + Math.sin(t * 11 + s) * 0.4;
          const rad = coreEnvelope(t) * (0.45 + 0.16 * Math.sin(t * 7 + phase));
          pts.push(new Vector3(Math.cos(ang) * rad, t * length, Math.sin(ang) * rad));
        }
        container.add(
          new Mesh(
            createVariableTube(new CatmullRomCurve3(pts), 48, 8, (t) => 0.018 * (1 - t * 0.4)),
            coreMaterial,
          ),
        );
      }

      // Luminous amber sap pearls nestled along the root forks
      for (let i = 0; i < 9; i++) {
        const t = (i + 0.5) / 9;
        const ang = i * 2.1;
        const r = coreEnvelope(t) * 0.28;
        const sap = new Mesh(new SphereGeometry(0.032 * (1 - t * 0.35), 10, 8), accentMaterial);
        sap.scale.set(0.85, 1.45, 0.85);
        sap.position.set(Math.cos(ang) * r, t * length, Math.sin(ang) * r);
        container.add(sap);
      }
      container.userData.coreAnim = 'slow-spin';
      break;
    }

    case 'moonmoth-wing':
    default: {
      // Twin opposing sculpted gossamer wing-ribbons + shimmering fae dust micro-stars
      for (let s = 0; s < 2; s++) {
        const phase = s * Math.PI;
        const pts: Vector3[] = [];
        for (let i = 0; i <= 54; i++) {
          const t = i / 54;
          const ang = phase + t * Math.PI * 7.5;
          const r = coreEnvelope(t) * 0.62;
          pts.push(new Vector3(Math.cos(ang) * r, t * length, Math.sin(ang) * r));
        }
        container.add(
          new Mesh(
            createSculptedLeafOrPetal(
              new CatmullRomCurve3(pts),
              64,
              (t) => 0.028 * (1 - t * 0.4),
              (t) => 0.007 * (1 - t * 0.35),
              8,
            ),
            s === 0 ? coreMaterial : accentMaterial,
          ),
        );
      }

      for (let i = 0; i < 14; i++) {
        const t = (i + 0.5) / 14;
        const ang = i * 1.95;
        const r = coreEnvelope(t) * 0.72;
        const mote = new Mesh(new OctahedronGeometry(0.024 * (1 - t * 0.3), 0), accentMaterial);
        mote.position.set(Math.cos(ang) * r, t * length, Math.sin(ang) * r);
        mote.userData.coreAnim = 'spin';
        container.add(mote);
      }
      container.userData.coreAnim = 'pulse-spin';
      break;
    }
  }

  return group;
}
