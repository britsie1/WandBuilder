import {
  CatmullRomCurve3,
  ConeGeometry,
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
  createRuneGlyphMeshes,
  createSerpentHead,
  createVariableTube,
  type PartBuildContext,
  R_PH,
} from './geometryUtils';
import { buildAnimalPommel } from './pommels/animalPommels';
import { buildFloraPommel } from './pommels/floraPommels';
import { buildInsectPommel } from './pommels/insectPommels';
import { buildRelicPommel } from './pommels/relicPommels';

export function buildPommel(variantId: string, ctx: PartBuildContext): BuiltPart {
  const group = new Group();
  group.name = `pommel_${variantId}`;
  const { shellMaterial, accentMaterial, coreMaterial } = ctx;

  switch (variantId) {
    case 'orb-containment': {
      const length = 1.35;
      const orb = new Mesh(new SphereGeometry(0.42, 32, 24), shellMaterial);
      orb.position.y = 0.44;
      group.add(orb);

      const equator = createBevelCollar(0.44, 0.43, 0.04, accentMaterial);
      group.add(equator);

      const neck = new Mesh(
        createProfileLathe(0.58, [
          [0, 0.24],
          [0.3, 0.2],
          [0.7, R_PH * 1.05],
          [1, R_PH],
        ]),
        shellMaterial,
      );
      neck.position.y = 0.77;
      group.add(neck);

      const jewel = new Mesh(new OctahedronGeometry(0.11, 1), coreMaterial);
      jewel.position.y = 0.06;
      group.add(jewel);
      return { group, length };
    }

    case 'crown-thorns': {
      const length = 1.3;
      const base = new Mesh(
        createProfileLathe(length, [
          [0, 0.08],
          [0.18, 0.24],
          [0.52, 0.31],
          [0.78, 0.36],
          [1, R_PH],
        ]),
        shellMaterial,
      );
      group.add(base);

      // 8 alternating tall/short fierce outward-flared barbed crown spikes
      const numThorns = 8;
      for (let i = 0; i < numThorns; i++) {
        const ang = (i / numThorns) * Math.PI * 2;
        const isMajor = i % 2 === 0;
        const tipY = isMajor ? 0.02 : 0.18;
        const flareR = isMajor ? 0.54 : 0.46;
        const thornCurve = new CatmullRomCurve3([
          new Vector3(Math.cos(ang) * 0.34, 0.92, Math.sin(ang) * 0.34),
          new Vector3(Math.cos(ang) * (flareR * 0.85), 0.56, Math.sin(ang) * (flareR * 0.85)),
          new Vector3(Math.cos(ang) * flareR, tipY, Math.sin(ang) * flareR),
        ]);
        const thorn = new Mesh(
          createBladeTube(
            thornCurve,
            14,
            (t) => (isMajor ? 0.068 : 0.052) * (1 - t * 0.92),
            (t) => (isMajor ? 0.052 : 0.04) * (1 - t * 0.92),
          ),
          shellMaterial,
        );
        group.add(thorn);

        // Small inward barb near the middle of major spikes
        if (isMajor) {
          const barbCurve = new CatmullRomCurve3([
            new Vector3(Math.cos(ang) * 0.43, 0.52, Math.sin(ang) * 0.43),
            new Vector3(Math.cos(ang) * 0.56, 0.36, Math.sin(ang) * 0.56),
          ]);
          group.add(
            new Mesh(createVariableTube(barbCurve, 8, 6, (t) => 0.028 * (1 - t * 0.85)), accentMaterial),
          );
        }
      }

      const ring = createBevelCollar(0.92, 0.37, 0.036, accentMaterial);
      group.add(ring);
      return { group, length };
    }

    case 'teardrop-finial': {
      const length = 1.6;
      const body = new Mesh(
        createProfileLathe(length, [
          [0, 0.01],
          [0.08, 0.14],
          [0.28, 0.36],
          [0.5, 0.38],
          [0.72, 0.22],
          [0.86, 0.28],
          [0.95, R_PH * 1.04],
          [1, R_PH],
        ]),
        shellMaterial,
      );
      group.add(body);
      group.add(createBevelCollar(length * 0.78, 0.27, 0.03, accentMaterial));
      return { group, length };
    }

    case 'dragon-claw': {
      const length = 1.5;
      // Glowing hearthstone orb inside the claws
      const orb = new Mesh(new SphereGeometry(0.28, 28, 20), coreMaterial);
      orb.position.y = 0.48;
      group.add(orb);

      const collar = new Mesh(
        createProfileLathe(0.62, [
          [0, 0.22],
          [0.4, 0.39],
          [0.75, 0.31],
          [1, R_PH],
        ]),
        shellMaterial,
      );
      collar.position.y = 0.88;
      group.add(collar);

      // 4 articulated curved dragon talons with knuckle ridges & sharp claw hooks
      for (let i = 0; i < 4; i++) {
        const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const curve = new CatmullRomCurve3([
          new Vector3(Math.cos(ang) * 0.35, 0.94, Math.sin(ang) * 0.35),
          new Vector3(Math.cos(ang) * 0.46, 0.64, Math.sin(ang) * 0.46),
          new Vector3(Math.cos(ang) * 0.36, 0.26, Math.sin(ang) * 0.36),
          new Vector3(Math.cos(ang) * 0.16, 0.03, Math.sin(ang) * 0.16),
        ]);
        const claw = new Mesh(
          createVariableTube(curve, 24, 10, (t) => {
            const knuckle = Math.sin(t * Math.PI * 3.2) * 0.016 * (1 - t * 0.6);
            return Math.max(0.008, 0.085 * (1 - Math.pow(t, 1.3) * 0.9) + knuckle);
          }),
          shellMaterial,
        );
        group.add(claw);
      }
      group.add(createBevelCollar(0.92, 0.36, 0.028, accentMaterial));
      return { group, length };
    }

    case 'crescent-moon': {
      const length = 1.5;
      const stem = new Mesh(
        createProfileLathe(0.45, [
          [0, 0.2],
          [0.35, 0.26],
          [0.7, 0.38],
          [1, R_PH],
        ]),
        shellMaterial,
      );
      stem.position.y = 1.05;
      group.add(stem);
      group.add(createBevelCollar(1.08, 0.29, 0.026, accentMaterial));

      // True open crescent moon anchored cleanly at its top-center outer curve to stem (no blocking central post)
      const moonCurve = new CatmullRomCurve3([
        new Vector3(-0.32, 0.14, 0),
        new Vector3(-0.48, 0.46, 0),
        new Vector3(-0.4, 0.88, 0),
        new Vector3(0, 1.09, 0),
        new Vector3(0.4, 0.88, 0),
        new Vector3(0.48, 0.46, 0),
        new Vector3(0.32, 0.14, 0),
      ]);
      const moon = new Mesh(
        createVariableTube(moonCurve, 44, 16, (t) => {
          // Sharp horns at t=0 and t=1, thick lunar belly across the upper arch
          const horn = Math.sin(t * Math.PI);
          return 0.014 + Math.pow(horn, 0.72) * 0.145;
        }),
        shellMaterial,
      );
      group.add(moon);

      // Suspended glowing lunar star freely centered in the open crescent hollow
      const star = new Mesh(new OctahedronGeometry(0.14, 0), coreMaterial);
      star.position.y = 0.56;
      star.userData.coreAnim = 'spin';
      group.add(star);
      return { group, length };
    }

    case 'obsidian-pyramid': {
      const length = 1.35;
      // Crisp 4-sided pyramid with zero twist, oriented cleanly at 45° corners
      const pyramid = new Mesh(
        createFacetedShaft(0.92, 4, 8, (t) => 0.015 + t * 0.45, 0),
        shellMaterial,
      );
      pyramid.rotation.y = Math.PI / 4;
      group.add(pyramid);

      // Matching 4-sided faceted shoulder transitioning up into circular R_PH collar
      const facCollar = new Mesh(
        createFacetedShaft(0.24, 4, 4, (t) => 0.465 * (1 - t) + 0.36 * t, 0),
        shellMaterial,
      );
      facCollar.position.y = 0.92;
      facCollar.rotation.y = Math.PI / 4;
      group.add(facCollar);

      const mateCap = new Mesh(
        createProfileLathe(0.22, [
          [0, 0.33],
          [0.5, 0.36],
          [1, R_PH],
        ]),
        shellMaterial,
      );
      mateCap.position.y = 1.13;
      group.add(mateCap);

      const sqRing = createBevelCollar(0.92, 0.45, 0.03, accentMaterial, 8, 4);
      sqRing.rotation.y = Math.PI / 4;
      group.add(sqRing);
      return { group, length };
    }

    case 'acorn-cap': {
      const length = 1.32;
      // Smooth acorn nut with classic pointed apical umbo at y = 0
      const nut = new Mesh(
        createProfileLathe(0.9, [
          [0, 0.008],
          [0.06, 0.055],
          [0.2, 0.22],
          [0.48, 0.35],
          [0.78, 0.35],
          [1, 0.28],
        ]),
        shellMaterial,
      );
      group.add(nut);

      const cap = new Mesh(
        createProfileLathe(0.62, [
          [0, 0.39],
          [0.35, 0.435],
          [0.72, 0.36],
          [1, R_PH],
        ]),
        shellMaterial,
      );
      cap.position.y = 0.7;
      group.add(cap);

      // Two staggered rows of imbricated dome cupule scales wrapping the cap
      const rows = [
        { y: 0.79, r: 0.415, count: 12, offset: 0 },
        { y: 0.95, r: 0.425, count: 12, offset: Math.PI / 12 },
      ];
      for (const row of rows) {
        for (let i = 0; i < row.count; i++) {
          const a = (i / row.count) * Math.PI * 2 + row.offset;
          const scaleBump = new Mesh(new SphereGeometry(0.058, 10, 8), accentMaterial);
          scaleBump.scale.set(1, 0.85, 0.72);
          scaleBump.position.set(Math.cos(a) * row.r, row.y, Math.sin(a) * row.r);
          scaleBump.rotation.y = -a + Math.PI / 2;
          group.add(scaleBump);
        }
      }
      group.add(createBevelCollar(1.12, 0.37, 0.024, accentMaterial));
      return { group, length };
    }

    case 'runic-signet': {
      const length = 1.28;
      const drum = new Mesh(
        createFacetedShaft(0.92, 8, 6, (t) => (t < 0.12 ? 0.34 + t * 0.65 : 0.415)),
        shellMaterial,
      );
      group.add(drum);

      // Crisp multi-stroke glowing runes inlaid across all 8 octagonal faces
      const faceDist = 0.415 * Math.cos(Math.PI / 8);
      for (let i = 0; i < 8; i++) {
        const faceAng = ((i + 0.5) / 8) * Math.PI * 2;
        const runeMeshes = createRuneGlyphMeshes(i, faceDist, 0.48, faceAng, 0.24, 0, accentMaterial);
        for (const m of runeMeshes) group.add(m);
      }

      // Signet seal crest recessed/embossed on the bottom stamp face (y = 0.01)
      const sealRing = createBevelCollar(0.01, 0.23, 0.022, accentMaterial, 8, 24);
      group.add(sealRing);
      const sealGem = new Mesh(new OctahedronGeometry(0.085, 0), coreMaterial);
      sealGem.scale.set(1, 0.35, 1);
      sealGem.position.y = 0.01;
      group.add(sealGem);

      const shoulder = new Mesh(
        createProfileLathe(0.36, [
          [0, 0.39],
          [0.5, 0.36],
          [1, R_PH],
        ]),
        shellMaterial,
      );
      shoulder.position.y = 0.92;
      group.add(shoulder);
      return { group, length };
    }

    case 'serpent-coil': {
      const length = 1.55;
      const corePost = new Mesh(
        createProfileLathe(length, [
          [0, 0.12],
          [0.4, 0.23],
          [0.75, 0.32],
          [1, R_PH],
        ]),
        shellMaterial,
      );
      group.add(corePost);

      const pts: Vector3[] = [];
      const steps = 46;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const ang = t * Math.PI * 4.5;
        const rad = 0.2 + Math.sin(t * Math.PI * 0.9) * 0.21;
        pts.push(new Vector3(Math.cos(ang) * rad, 0.22 + t * 1.18, Math.sin(ang) * rad));
      }
      const snakeCurve = new CatmullRomCurve3(pts);
      const snake = new Mesh(
        createVariableTube(snakeCurve, 60, 12, (t) => 0.072 * (1 - t * 0.55) + Math.sin(t * Math.PI) * 0.02),
        shellMaterial,
      );
      group.add(snake);

      // Sculpted serpent head with twin glowing eyes at the lower coil origin (t = 0)
      const headPos = snakeCurve.getPointAt(0);
      const headForward = snakeCurve.getTangentAt(0).negate(); // point out/forward from coil start
      const outward = new Vector3(headPos.x, 0, headPos.z).normalize();
      group.add(createSerpentHead(headPos, headForward, outward, 1.3, shellMaterial, coreMaterial));

      group.add(createBevelCollar(length - 0.12, R_PH + 0.01, 0.025, accentMaterial));
      return { group, length };
    }

    case 'caged-lantern': {
      const length = 1.65;
      const baseTip = new Mesh(new ConeGeometry(0.26, 0.35, 16), shellMaterial);
      baseTip.rotation.x = Math.PI;
      baseTip.position.y = 0.175;
      group.add(baseTip);

      // Glowing core orb suspended inside the filigree cage
      const orb = new Mesh(new SphereGeometry(0.22, 24, 20), coreMaterial);
      orb.position.y = 0.8;
      orb.userData.coreAnim = 'pulse';
      group.add(orb);

      // Lower & upper framing bezel rings
      group.add(createBevelCollar(0.32, 0.24, 0.032, accentMaterial));
      group.add(createBevelCollar(1.36, R_PH * 0.98, 0.03, accentMaterial));

      // 6 bowed cage bars
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const barCurve = new CatmullRomCurve3([
          new Vector3(Math.cos(a) * 0.22, 0.28, Math.sin(a) * 0.22),
          new Vector3(Math.cos(a) * 0.44, 0.8, Math.sin(a) * 0.44),
          new Vector3(Math.cos(a) * R_PH * 0.96, 1.38, Math.sin(a) * R_PH * 0.96),
        ]);
        const bar = new Mesh(createVariableTube(barCurve, 20, 10, () => 0.048), shellMaterial);
        group.add(bar);
      }

      const topCollar = new Mesh(
        createProfileLathe(0.3, [
          [0, R_PH * 1.04],
          [0.5, R_PH * 1.08],
          [1, R_PH],
        ]),
        shellMaterial,
      );
      topCollar.position.y = 1.35;
      group.add(topCollar);

      const halo = new Mesh(new TorusGeometry(0.32, 0.025, 10, 28), accentMaterial);
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 0.8;
      group.add(halo);
      return { group, length };
    }

    case 'stag-antler': {
      const length = 1.55;
      const collar = new Mesh(
        createProfileLathe(0.63, [
          [0, 0.2],
          [0.38, 0.37],
          [0.72, 0.32],
          [1, R_PH],
        ]),
        shellMaterial,
      );
      collar.position.y = 0.92;
      group.add(collar);
      group.add(createBevelCollar(1.06, 0.36, 0.03, accentMaterial));

      // Glowing heart-amber jewel cradled between the antler beams
      const gem = new Mesh(new SphereGeometry(0.2, 20, 16), coreMaterial);
      gem.position.y = 0.68;
      gem.userData.coreAnim = 'pulse';
      group.add(gem);

      // Symmetrical branching stag antler beams (±X) with 3 pointed tines each
      for (const sign of [-1, 1]) {
        const beamCurve = new CatmullRomCurve3([
          new Vector3(sign * 0.2, 0.98, 0),
          new Vector3(sign * 0.48, 0.72, 0.04),
          new Vector3(sign * 0.58, 0.36, -0.02),
          new Vector3(sign * 0.42, 0.06, 0.06),
        ]);
        group.add(
          new Mesh(
            createVariableTube(beamCurve, 26, 10, (t) => 0.072 * (1 - t * 0.82)),
            shellMaterial,
          ),
        );

        // Brow tine curving forward/inward
        const browCurve = new CatmullRomCurve3([
          new Vector3(sign * 0.44, 0.74, 0.03),
          new Vector3(sign * 0.64, 0.76, 0.16),
          new Vector3(sign * 0.72, 0.62, 0.24),
        ]);
        group.add(
          new Mesh(createVariableTube(browCurve, 14, 8, (t) => 0.045 * (1 - t * 0.85)), shellMaterial),
        );

        // Mid bez tine sweeping outward
        const bezCurve = new CatmullRomCurve3([
          new Vector3(sign * 0.56, 0.46, 0),
          new Vector3(sign * 0.74, 0.32, -0.1),
          new Vector3(sign * 0.78, 0.14, -0.14),
        ]);
        group.add(
          new Mesh(createVariableTube(bezCurve, 14, 8, (t) => 0.042 * (1 - t * 0.86)), shellMaterial),
        );
      }
      return { group, length };
    }

    case 'mushroom-cap':
    default: {
      if (variantId !== 'mushroom-cap') {
        const custom =
          buildAnimalPommel(variantId, ctx) ??
          buildFloraPommel(variantId, ctx) ??
          buildInsectPommel(variantId, ctx) ??
          buildRelicPommel(variantId, ctx);
        if (custom) {
          custom.group.name = `pommel_${variantId}`;
          return custom;
        }
      }
      const length = 1.45;
      // Turned mushroom stipe/stem entering the cap from above (y = 0.86..1.45)
      const stipe = new Mesh(
        createProfileLathe(0.62, [
          [0, 0.21],
          [0.4, 0.25],
          [0.75, 0.36],
          [1, R_PH],
        ]),
        shellMaterial,
      );
      stipe.position.y = 0.83;
      group.add(stipe);
      group.add(createBevelCollar(0.95, 0.28, 0.025, accentMaterial));

      // Fluted toadstool dome cap (wide rim at y = 0.68, rounded apex at y = 0.14)
      const cap = new Mesh(
        createProfileLathe(
          0.74,
          [
            [0, 0.012],
            [0.08, 0.16],
            [0.24, 0.34],
            [0.52, 0.48],
            [0.74, 0.52],
            [0.86, 0.48],
            [0.95, 0.32],
            [1, 0.2],
          ],
          40,
        ),
        shellMaterial,
      );
      cap.position.y = 0.14;
      group.add(cap);

      // 16 delicate radial gill blades under the upper cap rim
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const gillCurve = new CatmullRomCurve3([
          new Vector3(Math.cos(a) * 0.21, 0.86, Math.sin(a) * 0.21),
          new Vector3(Math.cos(a) * 0.36, 0.83, Math.sin(a) * 0.36),
          new Vector3(Math.cos(a) * 0.47, 0.74, Math.sin(a) * 0.47),
        ]);
        group.add(
          new Mesh(createBladeTube(gillCurve, 8, () => 0.012, () => 0.028), accentMaterial),
        );
      }

      // 8 raised toadstool spots around the dome
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + (i % 2) * 0.2;
        const ySpot = i % 2 === 0 ? 0.38 : 0.54;
        const rSpot = i % 2 === 0 ? 0.37 : 0.47;
        const spot = new Mesh(new SphereGeometry(i % 2 === 0 ? 0.062 : 0.05, 10, 8), accentMaterial);
        spot.scale.set(1, 0.55, 1);
        spot.position.set(Math.cos(a) * rSpot, ySpot, Math.sin(a) * rSpot);
        group.add(spot);
      }

      // 6 tiny glowing fae spore pearls tucked under the gill rim
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
        const spore = new Mesh(new SphereGeometry(0.042, 10, 8), coreMaterial);
        spore.position.set(Math.cos(a) * 0.35, 0.86, Math.sin(a) * 0.35);
        group.add(spore);
      }
      return { group, length };
    }
  }
}
