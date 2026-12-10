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
import {
  type BuiltPart,
  createBevelCollar,
  createBladeTube,
  createFacetedShaft,
  createParametricShaftGeometry,
  createVariableTube,
  type PartBuildContext,
  R_JT,
} from '../geometryUtils';
import { addCrystalSpire, addTipShaft, addTipStrut, taperTipRadius } from './tipHelpers';

export function buildArcaneTip(variantId: string, ctx: PartBuildContext): BuiltPart | null {
  const { shellMaterial, accentMaterial, coreMaterial } = ctx;

  switch (variantId) {
    case 'eclipse-crescent': {
      const shaftLen = 6.65;
      const length = 7.7;
      const group = new Group();

      addTipShaft(group, shaftLen, 0.095, shellMaterial, 44, 32);
      group.add(createBevelCollar(shaftLen, 0.112, 0.024, accentMaterial));

      // Vertical eclipse ring centered at y = 7.00 so its lower belly embeds cleanly into shaft collar (6.65)
      const ringCenterY = 7.0;
      const ringR = 0.36;
      const ring = new Mesh(new TorusGeometry(ringR, 0.045, 12, 42), shellMaterial);
      ring.position.y = ringCenterY;
      group.add(ring);

      const innerBezel = new Mesh(new TorusGeometry(ringR - 0.03, 0.018, 8, 36), accentMaterial);
      innerBezel.position.y = ringCenterY;
      group.add(innerBezel);

      // 12 radiating sunburst spikes rooted around the outer rim (top ray reaches y = 7.70)
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2 + Math.PI / 2;
        if (Math.abs(Math.sin(ang) + 1) < 0.05) continue;
        const isCardinal = i % 3 === 0;
        const spikeLen = i === 0 ? 0.32 : isCardinal ? 0.28 : 0.18;
        const cosA = Math.cos(ang);
        const sinA = Math.sin(ang);
        const spikeCurve = new CatmullRomCurve3([
          new Vector3(cosA * (ringR + 0.02), ringCenterY + sinA * (ringR + 0.02), 0),
          new Vector3(
            cosA * (ringR + 0.02 + spikeLen),
            ringCenterY + sinA * (ringR + 0.02 + spikeLen),
            0,
          ),
        ]);
        group.add(
          new Mesh(
            createBladeTube(
              spikeCurve,
              8,
              (u) => (isCardinal ? 0.034 : 0.022) * (1 - u * 0.88),
              (u) => (isCardinal ? 0.022 : 0.015) * (1 - u * 0.88),
            ),
            isCardinal ? shellMaterial : accentMaterial,
          ),
        );
      }

      // Crossed physical spoke pins bridging inner ring rim straight into the central glowing eclipse orb
      for (const rotZ of [0, Math.PI / 2]) {
        const spoke = new Mesh(new CylinderGeometry(0.016, 0.016, ringR * 2, 8), accentMaterial);
        spoke.position.y = ringCenterY;
        spoke.rotation.z = rotZ;
        group.add(spoke);
      }

      const eclipseOrb = new Mesh(new SphereGeometry(0.125, 20, 16), coreMaterial);
      eclipseOrb.position.y = ringCenterY;
      eclipseOrb.userData.coreAnim = 'pulse';
      group.add(eclipseOrb);

      return { group, length, tipLocalPos: new Vector3(0, ringCenterY, 0) };
    }

    case 'armillary-spire': {
      const shaftLen = 6.65;
      const length = 7.7;
      const group = new Group();

      addTipShaft(group, shaftLen, 0.095, shellMaterial, 44, 32);
      group.add(createBevelCollar(shaftLen, 0.112, 0.024, accentMaterial));

      const centerY = 6.97;
      const upperCollarY = 7.29;

      // Continuous central axial spire rod piercing lower collar, star-core, and upper finial
      const axialStart = 6.6;
      const axialLen = length - axialStart;
      const axialSpire = new Mesh(
        createParametricShaftGeometry(axialLen, 20, 20, (t) => 0.042 * (1 - t) + 0.008 * t),
        shellMaterial,
      );
      axialSpire.position.y = axialStart;
      group.add(axialSpire);
      group.add(createBevelCollar(upperCollarY, 0.072, 0.02, accentMaterial));

      const starCore = new Mesh(new SphereGeometry(0.098, 18, 14), coreMaterial);
      starCore.position.y = centerY;
      starCore.userData.coreAnim = 'pulse';
      group.add(starCore);

      // Ring 1 (XY meridian) & Ring 2 (YZ meridian) welded directly to lower & upper collars
      const ringXY = new Mesh(new TorusGeometry(0.325, 0.024, 10, 36), shellMaterial);
      ringXY.position.y = centerY;
      group.add(ringXY);

      const ringYZ = new Mesh(new TorusGeometry(0.315, 0.022, 10, 36), accentMaterial);
      ringYZ.position.y = centerY;
      ringYZ.rotation.y = Math.PI / 2;
      group.add(ringYZ);

      // Ring 3 (tilted ecliptic) anchored to central spire via 2 orthogonal equatorial cross-pins
      const eclipticGroup = new Group();
      eclipticGroup.position.y = centerY;
      eclipticGroup.rotation.set(0.42, 0.35, 0.25);
      group.add(eclipticGroup);

      const ringEcliptic = new Mesh(new TorusGeometry(0.29, 0.02, 10, 36), accentMaterial);
      ringEcliptic.rotation.x = Math.PI / 2;
      eclipticGroup.add(ringEcliptic);

      for (const rotY of [0, Math.PI / 2]) {
        const pin = new Mesh(new CylinderGeometry(0.013, 0.013, 0.6, 8), accentMaterial);
        pin.rotation.z = Math.PI / 2;
        pin.rotation.y = rotY;
        eclipticGroup.add(pin);
      }

      return { group, length, tipLocalPos: new Vector3(0, centerY, 0) };
    }

    case 'prism-cluster-tip': {
      const shaftLen = 6.48;
      const length = 7.7;
      const group = new Group();

      // Circular base collar transitioning into 6-sided faceted mineral shaft
      const baseCollar = new Mesh(
        createParametricShaftGeometry(0.35, 8, 32, (t) => R_JT * (1 - t) + 0.23 * t),
        shellMaterial,
      );
      group.add(baseCollar);

      const mineralShaft = new Mesh(
        createFacetedShaft(shaftLen - 0.25, 6, 20, (t) => 0.232 * (1 - t) + 0.115 * t),
        shellMaterial,
      );
      mineralShaft.position.y = 0.25;
      group.add(mineralShaft);

      // Solid flared metallic bezel crown cradling all 7 crystal prisms (y = 6.38..6.72)
      const crown = new Mesh(
        createParametricShaftGeometry(0.34, 10, 24, (t) => 0.115 + Math.sin(t * Math.PI * 0.7) * 0.05),
        accentMaterial,
      );
      crown.position.y = 6.38;
      group.add(crown);
      group.add(createBevelCollar(6.4, 0.13, 0.022, accentMaterial));

      // Tall central crystal spire rooted deeply in the bezel crown (reaching y = 7.70)
      addCrystalSpire(
        group,
        1.22,
        0.095,
        6,
        coreMaterial,
        new Vector3(0, 6.48, 0),
        new Vector3(0, 1, 0),
      );

      // 6 surrounding canted quartz prisms rooted inside the crown bezel
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const tilt = 0.3 + (i % 2) * 0.14;
        const spireLen = 0.62 + (i % 3) * 0.14;
        const spireR = 0.048 + (i % 2) * 0.01;
        const dir = new Vector3(
          Math.cos(ang) * Math.sin(tilt),
          Math.cos(tilt),
          Math.sin(ang) * Math.sin(tilt),
        );
        addCrystalSpire(
          group,
          spireLen,
          spireR,
          6,
          i % 2 === 0 ? coreMaterial : accentMaterial,
          new Vector3(Math.cos(ang) * 0.072, 6.52, Math.sin(ang) * 0.072),
          dir,
        );
      }

      return { group, length, tipLocalPos: new Vector3(0, length, 0) };
    }

    case 'twisted-prism-tip': {
      const length = 7.45;
      const bodyStart = 0.15;
      const bodyLen = 7.1;
      const twistRad = Math.PI * 3;
      const splitT = (0.86 * length - bodyStart) / bodyLen;
      const prismRadiusAt = (pt: number) => {
        if (pt <= splitT) {
          const u = pt / splitT;
          return R_JT * (1 - u) + 0.105 * u;
        }
        const u = (pt - splitT) / (1 - splitT);
        return 0.105 * (1 - u) + 0.058 * u;
      };

      const group = new Group();

      // Circular mating base collar for flush joint connection
      const baseCollar = new Mesh(
        createParametricShaftGeometry(0.32, 8, 32, (t) => R_JT * (1 - t) + 0.23 * t),
        shellMaterial,
      );
      group.add(baseCollar);

      const prism = new Mesh(
        createFacetedShaft(bodyLen, 5, 64, prismRadiusAt, twistRad),
        shellMaterial,
      );
      prism.position.y = bodyStart;
      group.add(prism);

      // 5 continuous glowing edge conduit wires tracing the exact twisted prism corners
      for (let k = 0; k < 5; k++) {
        const baseAng = (k / 5) * Math.PI * 2;
        const pts: Vector3[] = [];
        const steps = 64;
        for (let i = 0; i <= steps; i++) {
          const u = i / steps;
          const t = 0.02 + u * 0.96;
          const r = prismRadiusAt(t);
          const ang = baseAng + t * twistRad;
          pts.push(new Vector3(Math.cos(ang) * r, bodyStart + t * bodyLen, Math.sin(ang) * r));
        }
        group.add(
          new Mesh(
            createVariableTube(new CatmullRomCurve3(pts), 72, 8, (u) => 0.016 * (1 - u * 0.55)),
            k % 2 === 0 ? coreMaterial : accentMaterial,
          ),
        );
      }

      // Seated faceted crystal apex point (y = 7.21..7.45)
      addCrystalSpire(
        group,
        0.24,
        0.06,
        5,
        coreMaterial,
        new Vector3(0, 7.21, 0),
        new Vector3(0, 1, 0),
      );

      return { group, length, tipLocalPos: new Vector3(0, length, 0) };
    }

    case 'harmonic-ring-spire': {
      const lowerLen = 3.8;
      const length = 7.6;
      const group = new Group();

      // Solid tapered lower shaft (y = 0..3.8)
      addTipShaft(group, lowerLen, 0.16, shellMaterial, 32, 32);
      group.add(createBevelCollar(lowerLen, 0.165, 0.022, accentMaterial));

      // Continuous glowing central energy rod wide enough to enclose the inner core up to 86% length
      const rodStart = 3.7;
      const rodEnd = 7.55;
      const rodLen = rodEnd - rodStart;
      const rodSplit = (0.86 * length - rodStart) / rodLen;
      const coreRod = new Mesh(
        createParametricShaftGeometry(rodLen, 28, 20, (t) => {
          if (t <= rodSplit) {
            const u = t / rodSplit;
            return 0.095 * (1 - u) + 0.078 * u;
          }
          const u = (t - rodSplit) / (1 - rodSplit);
          return 0.078 * (1 - u) + 0.024 * u;
        }),
        coreMaterial,
      );
      coreRod.position.y = rodStart;
      group.add(coreRod);

      // 3 continuous tapered guide-rails bridging lower shaft into upper emitter needle cap
      let sampleRail: CatmullRomCurve3 | null = null;
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const cosA = Math.cos(a);
        const sinA = Math.sin(a);
        const railCurve = new CatmullRomCurve3([
          new Vector3(cosA * 0.16, 3.65, sinA * 0.16),
          new Vector3(cosA * 0.145, 5.4, sinA * 0.145),
          new Vector3(cosA * 0.078, 7.12, sinA * 0.078),
        ]);
        if (!sampleRail) sampleRail = railCurve;
        group.add(
          new Mesh(
            createVariableTube(railCurve, 36, 8, (u) => 0.024 * (1 - u * 0.4)),
            shellMaterial,
          ),
        );
      }

      // 6 graduated concentric harmonic rings locked onto the 3 guide-rails with radial spoke pins
      if (sampleRail) {
        for (let rIdx = 0; rIdx < 6; rIdx++) {
          const u = 0.14 + (rIdx / 5) * 0.74;
          const p = sampleRail.getPointAt(u);
          const ringR = Math.hypot(p.x, p.z);
          const mat = rIdx % 2 === 0 ? accentMaterial : shellMaterial;
          group.add(createBevelCollar(p.y, ringR, 0.018 * (1 - u * 0.25), mat, 10, 28));

          for (let s = 0; s < 3; s++) {
            const a = (s / 3) * Math.PI * 2;
            const spoke = new Mesh(new CylinderGeometry(0.012, 0.012, ringR, 6), accentMaterial);
            spoke.position.set(Math.cos(a) * ringR * 0.5, p.y, Math.sin(a) * ringR * 0.5);
            spoke.rotation.y = -a;
            spoke.rotation.z = Math.PI / 2;
            group.add(spoke);
          }
        }
      }

      // Solid upper emitter needle cap (y = 7.05..7.6)
      const cap = new Mesh(
        createParametricShaftGeometry(length - 7.05, 12, 24, (t) => 0.095 * (1 - t) + 0.008 * t),
        shellMaterial,
      );
      cap.position.y = 7.05;
      group.add(cap);

      return { group, length, tipLocalPos: new Vector3(0, length, 0) };
    }

    case 'lantern-beacon-tip': {
      const shaftLen = 6.65;
      const length = 7.72;
      const group = new Group();

      addTipShaft(group, shaftLen, 0.095, shellMaterial, 44, 32);
      group.add(createBevelCollar(shaftLen, 0.115, 0.022, accentMaterial));

      // Solid central stem pedestal rising from lower collar into pulsing lantern orb
      addTipStrut(
        group,
        [new Vector3(0, shaftLen - 0.05, 0), new Vector3(0, 7.0, 0)],
        0.04,
        accentMaterial,
        10,
        10,
      );
      const lanternOrb = new Mesh(new SphereGeometry(0.115, 20, 16), coreMaterial);
      lanternOrb.position.y = 7.06;
      lanternOrb.userData.coreAnim = 'pulse';
      group.add(lanternOrb);

      // 6 bowed filigree ribs anchored into lower collar and uniting into upper finial spire
      let sampleRib: CatmullRomCurve3 | null = null;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const cosA = Math.cos(a);
        const sinA = Math.sin(a);
        const ribCurve = new CatmullRomCurve3([
          new Vector3(cosA * 0.1, shaftLen - 0.03, sinA * 0.1),
          new Vector3(cosA * 0.25, 7.02, sinA * 0.25),
          new Vector3(cosA * 0.07, 7.4, sinA * 0.07),
        ]);
        if (!sampleRib) sampleRib = ribCurve;
        group.add(new Mesh(createVariableTube(ribCurve, 24, 8, () => 0.02), shellMaterial));
      }

      // Horizontal filigree waist ring welded across all 6 ribs
      if (sampleRib) {
        const midPt = sampleRib.getPointAt(0.5);
        group.add(createBevelCollar(midPt.y, Math.hypot(midPt.x, midPt.z), 0.017, accentMaterial));
      }

      // Solid upper lantern finial spire (y = 7.36..7.72)
      const spire = new Mesh(
        createParametricShaftGeometry(length - 7.36, 12, 24, (t) => 0.088 * (1 - t) + 0.008 * t),
        shellMaterial,
      );
      spire.position.y = 7.36;
      group.add(spire);
      group.add(createBevelCollar(7.38, 0.085, 0.018, accentMaterial));

      return { group, length, tipLocalPos: new Vector3(0, 7.06, 0) };
    }

    case 'compass-star-tip': {
      const shaftLen = 6.65;
      const length = 7.72;
      const group = new Group();

      // Fluted astral shaft reaching past 86% length
      const shaft = new Mesh(
        createParametricShaftGeometry(shaftLen, 52, 36, (t, theta) => {
          const base = taperTipRadius(t, 0.095);
          const fade = Math.sin(t * Math.PI);
          const flute = Math.sin(theta * 8) * 0.01 * fade;
          return base + flute;
        }),
        shellMaterial,
      );
      group.add(shaft);
      group.add(createBevelCollar(shaftLen, 0.112, 0.022, accentMaterial));

      const hubY = 7.08;
      // Solid central compass hub
      const hub = new Mesh(new CylinderGeometry(0.11, 0.11, 0.11, 16), shellMaterial);
      hub.rotation.x = Math.PI / 2;
      hub.position.y = hubY;
      group.add(hub);

      // Front & back glowing lodestar octahedrons embedded in the hub faces
      for (const zSign of [-1, 1]) {
        const starGem = new Mesh(new OctahedronGeometry(0.065, 0), coreMaterial);
        starGem.scale.set(1, 1, 0.6);
        starGem.position.set(0, hubY, zSign * 0.06);
        group.add(starGem);
      }

      // 8 diamond blade-rays radiating in the XY plane (bottom ray anchors into shaft at 6.60, top reaches 7.72)
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2 + Math.PI / 2;
        const isTop = i === 0;
        const isBottom = i === 4;
        const isCard = i % 2 === 0;
        const reach = isTop ? length - hubY : isBottom ? hubY - 6.6 : isCard ? 0.38 : 0.27;
        const cosA = Math.cos(ang);
        const sinA = Math.sin(ang);
        const rayCurve = new CatmullRomCurve3([
          new Vector3(0, hubY, 0),
          new Vector3(cosA * reach, hubY + sinA * reach, 0),
        ]);
        group.add(
          new Mesh(
            createBladeTube(
              rayCurve,
              10,
              (u) => (isCard ? 0.052 : 0.034) * (1 - u * 0.88),
              (u) => (isCard ? 0.03 : 0.018) * (1 - u * 0.88),
            ),
            isCard ? shellMaterial : accentMaterial,
          ),
        );
      }

      // Welded meridian ring intersecting all 8 rays
      const meridianRing = new Mesh(new TorusGeometry(0.24, 0.019, 10, 36), accentMaterial);
      meridianRing.position.y = hubY;
      group.add(meridianRing);

      return { group, length, tipLocalPos: new Vector3(0, length, 0) };
    }

    default:
      return null;
  }
}
