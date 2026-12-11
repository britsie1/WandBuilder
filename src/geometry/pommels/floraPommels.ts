import {
  BufferGeometry,
  CatmullRomCurve3,
  Float32BufferAttribute,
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
  createProfileLathe,
  createSculptedLeafOrPetal,
  createVariableTube,
  type PartBuildContext,
} from '../geometryUtils';
import { addEllipsoid, addMatingCollar } from './pommelHelpers';

export function buildFloraPommel(variantId: string, ctx: PartBuildContext): BuiltPart | null {
  const { shellMaterial, accentMaterial, coreMaterial } = ctx;

  switch (variantId) {
    case 'rose-bloom': {
      const length = 1.45;
      const group = new Group();
      addMatingCollar(group, length, 0.48, 0.2, shellMaterial, accentMaterial, 0.35, 1.04);

      // Receptacle base gripping the petals
      const calyx = new Mesh(
        createProfileLathe(0.38, [
          [0, 0.24],
          [0.45, 0.28],
          [0.85, 0.22],
          [1, 0.2],
        ]),
        shellMaterial,
      );
      calyx.position.y = 0.68;
      group.add(calyx);

      // 5 pointed sepal leaves clasping the outer petals
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const cs = Math.cos(a);
        const sn = Math.sin(a);
        const sepalCurve = new CatmullRomCurve3([
          new Vector3(cs * 0.2, 0.9, sn * 0.2),
          new Vector3(cs * 0.36, 0.72, sn * 0.36),
          new Vector3(cs * 0.45, 0.56, sn * 0.45),
        ]);
        group.add(
          new Mesh(
            createSculptedLeafOrPetal(
              sepalCurve,
              10,
              (t) => 0.085 * Math.sin((1 - t * 0.7) * Math.PI * 0.8),
              () => 0.02,
              8,
            ),
            accentMaterial,
          ),
        );
      }

      // 3 concentric staggered spiral tiers of cupped rose petals
      const tiers = [
        { count: 7, rBase: 0.22, rMid: 0.45, rTip: 0.49, yStart: 0.78, yEnd: 0.22, width: 0.2, offset: 0.0 },
        { count: 6, rBase: 0.16, rMid: 0.34, rTip: 0.31, yStart: 0.74, yEnd: 0.12, width: 0.16, offset: 0.45 },
        { count: 5, rBase: 0.09, rMid: 0.21, rTip: 0.14, yStart: 0.66, yEnd: 0.04, width: 0.12, offset: 0.9 },
      ];
      for (const tier of tiers) {
        for (let i = 0; i < tier.count; i++) {
          const a = (i / tier.count) * Math.PI * 2 + tier.offset;
          const aTwist = a + 0.28;
          const petalCurve = new CatmullRomCurve3([
            new Vector3(Math.cos(a) * tier.rBase, tier.yStart, Math.sin(a) * tier.rBase),
            new Vector3(Math.cos(a + 0.12) * tier.rMid, (tier.yStart + tier.yEnd) * 0.5, Math.sin(a + 0.12) * tier.rMid),
            new Vector3(Math.cos(aTwist) * tier.rTip, tier.yEnd, Math.sin(aTwist) * tier.rTip),
          ]);
          group.add(
            new Mesh(
              createSculptedLeafOrPetal(
                petalCurve,
                12,
                (t) => tier.width * Math.sin(Math.pow(t, 0.6) * Math.PI * 0.88 + 0.2),
                (t) => 0.022 * (1 - t * 0.45),
                10,
              ),
              shellMaterial,
            ),
          );
        }
      }

      // Inner tight rosebud spiral core
      addEllipsoid(group, 0.11, 0.22, 0.11, 0, 0.36, 0, accentMaterial);
      return { group, length };
    }

    case 'lotus-blossom': {
      const length = 1.45;
      const group = new Group();
      addMatingCollar(group, length, 0.44, 0.22, shellMaterial, accentMaterial, 0.3);

      const receptacle = new Mesh(
        createProfileLathe(0.34, [
          [0, 0.26],
          [0.5, 0.29],
          [1, 0.22],
        ]),
        shellMaterial,
      );
      receptacle.position.y = 0.72;
      group.add(receptacle);

      // Glowing lotus seed-pod heart nested in center
      const heart = new Mesh(new OctahedronGeometry(0.16, 1), coreMaterial);
      heart.scale.set(1, 1.35, 1);
      heart.position.y = 0.44;
      heart.userData.coreAnim = 'pulse';
      group.add(heart);

      // Outer tier: 8 wide open lotus petals
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const petalCurve = new CatmullRomCurve3([
          new Vector3(Math.cos(a) * 0.2, 0.82, Math.sin(a) * 0.2),
          new Vector3(Math.cos(a) * 0.48, 0.56, Math.sin(a) * 0.48),
          new Vector3(Math.cos(a) * 0.52, 0.22, Math.sin(a) * 0.52),
        ]);
        group.add(
          new Mesh(
            createSculptedLeafOrPetal(
              petalCurve,
              14,
              (t) => 0.155 * Math.sin(t * Math.PI * 0.92 + 0.15),
              (t) => 0.025 * (1 - t * 0.5),
              10,
            ),
            shellMaterial,
          ),
        );
      }

      // Inner tier: 8 upright cupped lotus petals framing the core pod
      for (let i = 0; i < 8; i++) {
        const a = ((i + 0.5) / 8) * Math.PI * 2;
        const petalCurve = new CatmullRomCurve3([
          new Vector3(Math.cos(a) * 0.14, 0.78, Math.sin(a) * 0.14),
          new Vector3(Math.cos(a) * 0.34, 0.46, Math.sin(a) * 0.34),
          new Vector3(Math.cos(a) * 0.28, 0.08, Math.sin(a) * 0.28),
        ]);
        group.add(
          new Mesh(
            createSculptedLeafOrPetal(
              petalCurve,
              14,
              (t) => 0.12 * Math.sin(t * Math.PI * 0.92 + 0.15),
              (t) => 0.022 * (1 - t * 0.5),
              10,
            ),
            i % 2 === 0 ? accentMaterial : shellMaterial,
          ),
        );
      }

      return { group, length };
    }

    case 'sunflower-crest': {
      const length = 1.5;
      const group = new Group();
      addMatingCollar(group, length, 0.42, 0.24, shellMaterial, accentMaterial, 0.25);

      const centerY = 0.62;
      // Stem bridge into back calyx
      const bridge = new Mesh(
        createProfileLathe(0.32, [
          [0, 0.2],
          [0.5, 0.22],
          [1, 0.24],
        ]),
        shellMaterial,
      );
      bridge.position.y = 0.84;
      group.add(bridge);

      // Sculpted domed calyx back + textured seed disc facing +Z
      addEllipsoid(group, 0.28, 0.28, 0.14, 0, centerY, -0.05, shellMaterial, 0, 0, 0, 20, 14);
      addEllipsoid(group, 0.24, 0.24, 0.09, 0, centerY, 0.06, accentMaterial, 0, 0, 0, 20, 12);

      // Golden-angle phyllotaxis seed dimples on +Z disc face
      const goldenAngle = Math.PI * (3 - Math.sqrt(5));
      for (let i = 0; i < 24; i++) {
        const r = 0.032 * Math.sqrt(i + 0.5);
        const theta = i * goldenAngle;
        const seed = new Mesh(new SphereGeometry(0.025, 8, 6), shellMaterial);
        seed.scale.set(1, 1, 0.55);
        seed.position.set(Math.cos(theta) * r, centerY + Math.sin(theta) * r, 0.135);
        group.add(seed);
      }

      // Two staggered rings of 14 smooth sculpted petals in the XY plane
      const rings = [
        { count: 14, rIn: 0.20, rOut: 0.56, zIn: 0.02, zOut: 0.04, offset: 0 },
        { count: 14, rIn: 0.19, rOut: 0.49, zIn: -0.015, zOut: 0.005, offset: Math.PI / 14 },
      ];
      for (const ring of rings) {
        for (let i = 0; i < ring.count; i++) {
          const a = (i / ring.count) * Math.PI * 2 + ring.offset;
          const cs = Math.cos(a);
          const sn = Math.sin(a);
          const petalCurve = new CatmullRomCurve3([
            new Vector3(cs * ring.rIn, centerY + sn * ring.rIn, ring.zIn),
            new Vector3(cs * ((ring.rIn + ring.rOut) * 0.52), centerY + sn * ((ring.rIn + ring.rOut) * 0.52), ring.zOut + 0.025),
            new Vector3(cs * ring.rOut, centerY + sn * ring.rOut, ring.zOut),
          ]);
          group.add(
            new Mesh(
              createSculptedLeafOrPetal(
                petalCurve,
                10,
                (t) => 0.064 * Math.sin(t * Math.PI * 0.9 + 0.18),
                (t) => 0.018 * (1 - t * 0.55),
                10,
              ),
              shellMaterial,
            ),
          );
        }
      }

      return { group, length };
    }

    case 'lily-chalice': {
      const length = 1.55;
      const group = new Group();
      addMatingCollar(group, length, 0.46, 0.18, shellMaterial, accentMaterial, 0.3);

      // Sleek flared floral base
      const base = new Mesh(
        createProfileLathe(0.32, [
          [0, 0.18],
          [0.5, 0.14],
          [1, 0.18],
        ]),
        shellMaterial,
      );
      base.position.y = 0.82;
      group.add(base);

      // 6 long graceful flared lily trumpet petals (smooth monotonic arc, no kink)
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const cs = Math.cos(a);
        const sn = Math.sin(a);
        const petalCurve = new CatmullRomCurve3([
          new Vector3(cs * 0.12, 0.92, sn * 0.12),
          new Vector3(cs * 0.20, 0.65, sn * 0.20),
          new Vector3(cs * 0.33, 0.40, sn * 0.33),
          new Vector3(cs * 0.47, 0.23, sn * 0.47),
          new Vector3(cs * 0.55, 0.16, sn * 0.55),
        ]);
        group.add(
          new Mesh(
            createSculptedLeafOrPetal(
              petalCurve,
              20,
              (t) => 0.135 * Math.sin(Math.pow(t, 0.65) * Math.PI * 0.92 + 0.12),
              (t) => 0.022 * (1 - t * 0.45),
              10,
            ),
            shellMaterial,
          ),
        );
      }

      // 6 slender curved stamen filaments with glowing pollen anthers
      for (let i = 0; i < 6; i++) {
        const a = ((i + 0.5) / 6) * Math.PI * 2;
        const cs = Math.cos(a);
        const sn = Math.sin(a);
        const stamenCurve = new CatmullRomCurve3([
          new Vector3(0, 0.84, 0),
          new Vector3(cs * 0.12, 0.46, sn * 0.12),
          new Vector3(cs * 0.22, 0.12, sn * 0.22),
        ]);
        group.add(
          new Mesh(createVariableTube(stamenCurve, 10, 6, (t) => 0.016 * (1 - t * 0.35)), accentMaterial),
        );
        addEllipsoid(group, 0.032, 0.055, 0.032, cs * 0.23, 0.11, sn * 0.23, coreMaterial, 0, -a, 0.35, 8, 8);
      }

      // Central pistil tip
      const pistil = new Mesh(createVariableTube(new CatmullRomCurve3([new Vector3(0, 0.84, 0), new Vector3(0, 0.06, 0)]), 8, 8, (t) => 0.025 + t * 0.012), accentMaterial);
      group.add(pistil);

      return { group, length };
    }

    case 'thistle-crown': {
      const length = 1.5;
      const group = new Group();
      addMatingCollar(group, length, 0.4, 0.2, shellMaterial, accentMaterial, 0.3);

      // Plump thistle involucre bulb
      const bulb = new Mesh(
        createProfileLathe(0.68, [
          [0, 0.2],
          [0.25, 0.37],
          [0.55, 0.41],
          [0.85, 0.32],
          [1, 0.2],
        ]),
        shellMaterial,
      );
      bulb.position.y = 0.45;
      group.add(bulb);

      // 3 staggered rows of pointed overlapping bract scales on the bulb
      const bractRows = [
        { y: 0.62, r: 0.39, count: 10, offset: 0 },
        { y: 0.78, r: 0.41, count: 10, offset: Math.PI / 10 },
        { y: 0.94, r: 0.37, count: 10, offset: 0 },
      ];
      for (const row of bractRows) {
        for (let i = 0; i < row.count; i++) {
          const a = (i / row.count) * Math.PI * 2 + row.offset;
          const cs = Math.cos(a);
          const sn = Math.sin(a);
          const spikeCurve = new CatmullRomCurve3([
            new Vector3(cs * (row.r - 0.03), row.y + 0.06, sn * (row.r - 0.03)),
            new Vector3(cs * (row.r + 0.07), row.y - 0.04, sn * (row.r + 0.07)),
          ]);
          group.add(
            new Mesh(createBladeTube(spikeCurve, 6, (t) => 0.045 * (1 - t * 0.85), (t) => 0.02 * (1 - t * 0.8)), accentMaterial),
          );
        }
      }

      // Dramatic radial crown burst of 18 spiny thistle florets at the top (-Y)
      const floretRings = [
        { count: 12, rOut: 0.38, yTip: 0.06 },
        { count: 6, rOut: 0.19, yTip: 0.02 },
      ];
      for (const ring of floretRings) {
        for (let i = 0; i < ring.count; i++) {
          const a = (i / ring.count) * Math.PI * 2 + (ring.count === 6 ? 0.3 : 0);
          const cs = Math.cos(a);
          const sn = Math.sin(a);
          const floretCurve = new CatmullRomCurve3([
            new Vector3(cs * 0.12, 0.48, sn * 0.12),
            new Vector3(cs * (ring.rOut * 0.65), 0.26, sn * (ring.rOut * 0.65)),
            new Vector3(cs * ring.rOut, ring.yTip, sn * ring.rOut),
          ]);
          group.add(
            new Mesh(
              createBladeTube(
                floretCurve,
                10,
                (t) => 0.034 * (1 - t * 0.88),
                (t) => 0.026 * (1 - t * 0.88),
              ),
              i % 2 === 0 ? accentMaterial : shellMaterial,
            ),
          );
        }
      }

      return { group, length };
    }

    case 'pinecone-finial': {
      const length = 1.45;
      const group = new Group();
      addMatingCollar(group, length, 0.38, 0.25, shellMaterial, accentMaterial, 0.28);

      // Smooth ovoid inner cone spindle matching scale radii
      const pineconeRadiusAt = (t: number) => 0.03 + Math.sin(Math.pow(t, 0.72) * Math.PI * 0.84) * 0.29;
      const spindle = new Mesh(
        createProfileLathe(1.06, [
          [0, 0.015],
          [0.12, pineconeRadiusAt(0.12)],
          [0.35, pineconeRadiusAt(0.35)],
          [0.65, pineconeRadiusAt(0.65)],
          [0.88, pineconeRadiusAt(0.88)],
          [1, 0.24],
        ]),
        shellMaterial,
      );
      spindle.position.y = 0.04;
      group.add(spindle);

      // Golden-angle spiral of 64 tightly shingled conifer plate scales hugging the cone body
      const goldenAngle = Math.PI * (3 - Math.sqrt(5));
      const scaleCount = 64;
      for (let i = 0; i < scaleCount; i++) {
        const t = (i + 1.5) / (scaleCount + 2); // 0 near tip, 1 near base collar
        const yBase = 0.07 + t * 0.98;
        const rBase = pineconeRadiusAt(t);
        const ang = i * goldenAngle;
        const cs = Math.cos(ang);
        const sn = Math.sin(ang);

        const scaleCurve = new CatmullRomCurve3([
          new Vector3(cs * Math.max(0.01, rBase - 0.025), yBase + 0.085, sn * Math.max(0.01, rBase - 0.025)),
          new Vector3(cs * (rBase + 0.018), yBase - 0.005, sn * (rBase + 0.018)),
          new Vector3(cs * (rBase + 0.030), yBase - 0.085, sn * (rBase + 0.030)),
        ]);
        group.add(
          new Mesh(
            createSculptedLeafOrPetal(
              scaleCurve,
              6,
              (u) => 0.132 * Math.sin(u * Math.PI * 0.85 + 0.25) * (0.55 + t * 0.55),
              (u) => 0.022 * (1 - u * 0.45),
              8,
            ),
            shellMaterial,
          ),
        );
      }

      return { group, length };
    }

    case 'bellflower-drop':
    default: {
      if (variantId !== 'bellflower-drop') return null;
      const length = 1.5;
      const group = new Group();
      addMatingCollar(group, length, 0.46, 0.19, shellMaterial, accentMaterial, 0.32);

      // Sepal star collar gripping top of bell
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const sepalCurve = new CatmullRomCurve3([
          new Vector3(Math.cos(a) * 0.16, 1.06, Math.sin(a) * 0.16),
          new Vector3(Math.cos(a) * 0.32, 0.92, Math.sin(a) * 0.32),
        ]);
        group.add(
          new Mesh(createBladeTube(sepalCurve, 8, (t) => 0.055 * (1 - t * 0.85), (t) => 0.024 * (1 - t * 0.8)), accentMaterial),
        );
      }

      // Thick-walled 5-lobed campanula bell skirt (closed solid double wall + rounded petal lip)
      const bellLen = 0.84;
      const wallT = 0.055;
      const radialSegs = 50;
      const rOuterAt = (t: number, theta: number) => {
        const flare = 0.48 * Math.pow(1 - t, 0.72) + 0.17 * t;
        const flute = 1 + 0.14 * Math.cos(theta * 5) * (1 - t * 0.85);
        return flare * flute;
      };

      // Profile steps from inner crown -> down inner wall -> around lip -> up outer wall -> top crown
      type WallSample = { t: number; offset: number; yExtra: number };
      const wallSteps: WallSample[] = [
        { t: 0.82, offset: -0.99, yExtra: 0 }, // inner crown center-ish
        { t: 0.75, offset: -wallT, yExtra: 0 },
        { t: 0.55, offset: -wallT, yExtra: 0 },
        { t: 0.35, offset: -wallT, yExtra: 0 },
        { t: 0.15, offset: -wallT, yExtra: 0 },
        { t: 0.02, offset: -wallT, yExtra: 0 },
        { t: 0.0, offset: -wallT * 0.75, yExtra: -0.022 },
        { t: 0.0, offset: -wallT * 0.25, yExtra: -0.025 },
        { t: 0.02, offset: 0, yExtra: 0 },
        { t: 0.15, offset: 0, yExtra: 0 },
        { t: 0.35, offset: 0, yExtra: 0 },
        { t: 0.55, offset: 0, yExtra: 0 },
        { t: 0.78, offset: 0, yExtra: 0 },
        { t: 1.0, offset: 0, yExtra: 0 },
      ];

      const positions: number[] = [];
      const uvs: number[] = [];
      const indices: number[] = [];
      const cols = radialSegs + 1;
      const rows = wallSteps.length - 1;

      for (let is = 0; is <= rows; is++) {
        const st = wallSteps[is];
        const y = st.t * bellLen + st.yExtra;
        for (let ix = 0; ix <= radialSegs; ix++) {
          const u = ix / radialSegs;
          const theta = u * Math.PI * 2;
          const ro = rOuterAt(st.t, theta);
          const r = st.offset < -0.5 ? 0.04 : Math.max(0.05, ro + st.offset);
          positions.push(Math.cos(theta) * r, y, Math.sin(theta) * r);
          uvs.push(u, is / rows);
        }
      }

      for (let is = 0; is < rows; is++) {
        for (let ix = 0; ix < radialSegs; ix++) {
          const a = is * cols + ix;
          const b = (is + 1) * cols + ix;
          const c = (is + 1) * cols + (ix + 1);
          const d = is * cols + (ix + 1);
          indices.push(a, b, d);
          indices.push(b, c, d);
        }
      }

      const innerCenterIdx = positions.length / 3;
      positions.push(0, wallSteps[0].t * bellLen + wallSteps[0].yExtra, 0);
      uvs.push(0.5, 0);
      for (let ix = 0; ix < radialSegs; ix++) {
        indices.push(innerCenterIdx, ix, ix + 1);
      }

      const topCenterIdx = positions.length / 3;
      const topStart = rows * cols;
      positions.push(0, wallSteps[rows].t * bellLen + wallSteps[rows].yExtra, 0);
      uvs.push(0.5, 1);
      for (let ix = 0; ix < radialSegs; ix++) {
        indices.push(topCenterIdx, topStart + ix + 1, topStart + ix);
      }

      const bellGeom = new BufferGeometry();
      bellGeom.setAttribute('position', new Float32BufferAttribute(positions, 3));
      bellGeom.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
      bellGeom.setIndex(indices);
      bellGeom.computeVertexNormals();

      const bellMesh = new Mesh(bellGeom, shellMaterial);
      bellMesh.position.y = 0.2;
      group.add(bellMesh);

      // Glowing stamen clapper suspended inside the bell mouth
      const clapperStem = new Mesh(
        createVariableTube(
          new CatmullRomCurve3([new Vector3(0, 0.96, 0), new Vector3(0, 0.16, 0)]),
          10,
          8,
          () => 0.025,
        ),
        accentMaterial,
      );
      group.add(clapperStem);

      const clapperDrop = new Mesh(new SphereGeometry(0.11, 16, 12), coreMaterial);
      clapperDrop.scale.set(1, 1.25, 1);
      clapperDrop.position.y = 0.14;
      clapperDrop.userData.coreAnim = 'pulse';
      group.add(clapperDrop);

      group.add(createBevelCollar(1.04, 0.2, 0.024, accentMaterial));
      return { group, length };
    }
  }
}
