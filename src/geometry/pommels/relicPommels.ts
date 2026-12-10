import {
  BoxGeometry,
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
  createVariableTube,
  type PartBuildContext,
} from '../geometryUtils';
import {
  addEllipsoid,
  addMatingCollar,
  createOrientedHeadGroup,
  createSplineExtrudeMesh,
  createTaperedTube,
} from './pommelHelpers';

export function buildRelicPommel(variantId: string, ctx: PartBuildContext): BuiltPart | null {
  const { shellMaterial, accentMaterial, coreMaterial } = ctx;

  switch (variantId) {
    case 'memento-skull': {
      const length = 1.58;
      const group = new Group();
      addMatingCollar(group, length, 0.44, 0.30, shellMaterial, accentMaterial, 0.26);

      // Spine/occiput neck bridging handle collar cleanly along wand axis into skull
      const neckCurve = new CatmullRomCurve3([
        new Vector3(0, 1.20, 0),
        new Vector3(-0.01, 0.96, 0),
        new Vector3(-0.02, 0.70, 0),
      ]);
      group.add(
        new Mesh(createVariableTube(neckCurve, 12, 12, (t) => 0.30 - t * 0.03), shellMaterial),
      );

      // Skull facing outward in direction of wand (-Y), crown UP (-X), scaled up for bold presence
      const head = createOrientedHeadGroup(
        new Vector3(-0.03, 0.58, 0),
        new Vector3(0, -1, 0),
      );
      head.scale.setScalar(1.26);
      group.add(head);

      // Cranium dome & zygomatic/cheek structure
      addEllipsoid(head, 0.28, 0.28, 0.30, 0, 0.08, -0.02, shellMaterial);
      // Maxilla & upper jaw
      addEllipsoid(head, 0.19, 0.14, 0.19, 0, -0.14, 0.14, shellMaterial);
      // Chin / mandible base
      addEllipsoid(head, 0.15, 0.075, 0.14, 0, -0.27, 0.12, shellMaterial);

      // Brow ridge & cheekbones
      const browCurve = new CatmullRomCurve3([
        new Vector3(-0.22, 0.10, 0.20),
        new Vector3(-0.08, 0.14, 0.28),
        new Vector3(0, 0.10, 0.29),
        new Vector3(0.08, 0.14, 0.28),
        new Vector3(0.22, 0.10, 0.20),
      ]);
      head.add(new Mesh(createVariableTube(browCurve, 16, 8, () => 0.036), shellMaterial));

      // Orbital eye sockets (accent rims + deep core embers)
      for (const sign of [-1, 1]) {
        const zygoma = createTaperedTube(
          [
            new Vector3(sign * 0.23, 0.02, 0.18),
            new Vector3(sign * 0.25, -0.08, 0.08),
            new Vector3(sign * 0.21, -0.11, -0.04),
          ],
          10,
          7,
          0.04,
          0.03,
          shellMaterial,
        );
        head.add(zygoma);

        const socketRing = new Mesh(new TorusGeometry(0.082, 0.022, 10, 20), accentMaterial);
        socketRing.position.set(sign * 0.115, 0.035, 0.255);
        socketRing.rotation.y = sign * 0.24;
        head.add(socketRing);

        const eyeEmber = new Mesh(new SphereGeometry(0.048, 12, 10), coreMaterial);
        eyeEmber.position.set(sign * 0.11, 0.035, 0.23);
        head.add(eyeEmber);
      }

      // Sculpted nasal cavity bridge
      const noseCavity = new Mesh(new ConeGeometry(0.042, 0.09, 4), accentMaterial);
      noseCavity.rotation.y = Math.PI / 4;
      noseCavity.position.set(0, -0.055, 0.30);
      head.add(noseCavity);

      // Carved tooth row along the upper/lower jaw seam
      for (let i = -2; i <= 2; i++) {
        const ang = i * 0.24;
        const tooth = new Mesh(new BoxGeometry(0.034, 0.055, 0.036), accentMaterial);
        tooth.position.set(Math.sin(ang) * 0.14, -0.21, 0.17 + Math.cos(ang) * 0.12);
        tooth.rotation.y = ang;
        head.add(tooth);
      }

      return { group, length };
    }

    case 'plumed-feather': {
      const length = 1.65;
      const group = new Group();
      addMatingCollar(group, length, 0.4, 0.18, shellMaterial, accentMaterial, 0.26);

      // Graceful S-curved central feather rachis/quill from collar down to y = 0.04
      const quillPts = [
        new Vector3(0, 1.32, 0.02),
        new Vector3(0.02, 0.98, 0.03),
        new Vector3(-0.02, 0.62, 0.035),
        new Vector3(-0.07, 0.28, 0.025),
        new Vector3(-0.11, 0.04, 0.015),
      ];
      const quillCurve = new CatmullRomCurve3(quillPts);
      group.add(
        new Mesh(
          createVariableTube(quillCurve, 24, 10, (t) => 0.042 * (1 - t * 0.78)),
          accentMaterial,
        ),
      );

      // Sculpted plumed vane silhouette centered around the quill with subtle natural notches
      const vane = createSplineExtrudeMesh(
        [
          [-0.01, 1.24],
          [-0.20, 1.08],
          [-0.30, 0.80],
          [-0.24, 0.73],
          [-0.32, 0.63],
          [-0.30, 0.36],
          [-0.12, 0.04],
          [0.08, 0.26],
          [0.24, 0.56],
          [0.28, 0.84],
          [0.21, 0.92],
          [0.26, 1.02],
          [0.12, 1.20],
        ],
        0.044,
        0.014,
        0.014,
        shellMaterial,
        24,
      );
      vane.position.z = 0.01;
      group.add(vane);

      // Layered curved barb ribs strictly nested inside the vane surface
      for (let i = 0; i < 6; i++) {
        const t = 0.18 + i * 0.105; // y ≈ 1.08 down to y ≈ 0.42 (safely within wide vane body)
        const root = quillCurve.getPointAt(t);
        const env = Math.sin(((t - 0.1) / 0.72) * Math.PI);
        const span = 0.175 * Math.max(0.35, env);
        for (const sign of [-1, 1]) {
          const barbCurve = new CatmullRomCurve3([
            new Vector3(root.x, root.y, 0.038),
            new Vector3(root.x + sign * span * 0.55, root.y - 0.04, 0.042),
            new Vector3(root.x + sign * span, root.y - 0.09, 0.032),
          ]);
          group.add(
            new Mesh(createVariableTube(barbCurve, 8, 6, (u) => 0.015 * (1 - u * 0.75)), accentMaterial),
          );
        }
      }

      return { group, length };
    }

    case 'arcane-hourglass': {
      const length = 1.62;
      const group = new Group();

      // Bottom cap (y = 0.03..0.28)
      const bottomCap = new Mesh(
        createProfileLathe(0.25, [
          [0, 0.06],
          [0.3, 0.34],
          [0.75, 0.39],
          [1, 0.35],
        ]),
        shellMaterial,
      );
      bottomCap.position.y = 0.03;
      group.add(bottomCap);
      group.add(createBevelCollar(0.27, 0.37, 0.025, accentMaterial));

      // Top cap + mating collar (y = 1.24..1.62)
      const topCap = new Mesh(
        createProfileLathe(0.38, [
          [0, 0.35],
          [0.24, 0.39],
          [0.55, 0.32],
          [1, 0.34],
        ]),
        shellMaterial,
      );
      topCap.position.y = 1.24;
      group.add(topCap);
      group.add(createBevelCollar(1.25, 0.37, 0.025, accentMaterial));

      // 4 turned corner pillars with center beads
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const rCol = 0.34;
        const cx = Math.cos(a) * rCol;
        const cz = Math.sin(a) * rCol;
        const pillarCurve = new CatmullRomCurve3([
          new Vector3(cx, 0.26, cz),
          new Vector3(cx * 0.96, 0.76, cz * 0.96),
          new Vector3(cx, 1.26, cz),
        ]);
        group.add(
          new Mesh(
            createVariableTube(pillarCurve, 16, 8, (t) => 0.032 + Math.sin(t * Math.PI * 3) * 0.006),
            accentMaterial,
          ),
        );
        const bead = new Mesh(new SphereGeometry(0.052, 10, 8), shellMaterial);
        bead.position.set(cx * 0.96, 0.76, cz * 0.96);
        group.add(bead);
      }

      // Twin hourglass sand bulbs + central waist ring + glowing falling sand
      const waistRing = createBevelCollar(0.76, 0.14, 0.022, accentMaterial);
      group.add(waistRing);

      const lowerSand = new Mesh(new ConeGeometry(0.24, 0.34, 20), coreMaterial);
      lowerSand.position.y = 0.44;
      group.add(lowerSand);

      const upperSand = new Mesh(new ConeGeometry(0.24, 0.32, 20), coreMaterial);
      upperSand.rotation.x = Math.PI;
      upperSand.position.y = 1.06;
      group.add(upperSand);

      // Glowing sand trickle thread between bulbs
      const trickle = new Mesh(
        createVariableTube(
          new CatmullRomCurve3([new Vector3(0, 0.94, 0), new Vector3(0, 0.54, 0)]),
          8,
          6,
          () => 0.02,
        ),
        coreMaterial,
      );
      trickle.userData.coreAnim = 'pulse';
      group.add(trickle);

      return { group, length };
    }

    case 'skeleton-key': {
      const length = 1.58;
      const group = new Group();
      addMatingCollar(group, length, 0.44, 0.23, shellMaterial, accentMaterial, 0.28);

      // Ornate turned key shank overlapping and embedding solidly into the top of the trefoil bow
      const shank = new Mesh(
        createProfileLathe(0.38, [
          [0, 0.19],
          [0.35, 0.16],
          [0.7, 0.20],
          [1, 0.23],
        ]),
        shellMaterial,
      );
      shank.position.y = 0.82;
      group.add(shank);
      group.add(createBevelCollar(0.96, 0.21, 0.026, accentMaterial));

      // Gothic trefoil open bow rings in the XY plane facing +Z (hub top at y ≈ 0.92, embedded into shank)
      const hub = new Mesh(new TorusGeometry(0.26, 0.062, 12, 28), shellMaterial);
      hub.position.set(0, 0.60, 0);
      group.add(hub);

      const lobeCoords: Array<[number, number, number]> = [
        [-0.25, 0.71, 0.18],
        [0.25, 0.71, 0.18],
        [0, 0.38, 0.18],
      ];
      for (const [lx, ly, lr] of lobeCoords) {
        const lobe = new Mesh(new TorusGeometry(lr, 0.054, 12, 24), shellMaterial);
        lobe.position.set(lx, ly, 0);
        group.add(lobe);

        const innerAccent = new Mesh(new TorusGeometry(lr * 0.65, 0.022, 8, 18), accentMaterial);
        innerAccent.position.set(lx, ly, 0);
        group.add(innerAccent);
      }

      // Central cross-filigree & pointed finial at y = 0.04
      for (const sign of [-1, 1]) {
        const scroll = createTaperedTube(
          [
            new Vector3(0, 0.84, 0),
            new Vector3(sign * 0.14, 0.72, 0.02),
            new Vector3(0, 0.60, 0),
          ],
          12,
          8,
          0.026,
          0.022,
          accentMaterial,
        );
        group.add(scroll);
      }
      const finialTip = new Mesh(new ConeGeometry(0.085, 0.17, 6), accentMaterial);
      finialTip.rotation.x = Math.PI;
      finialTip.position.set(0, 0.13, 0);
      group.add(finialTip);

      return { group, length };
    }

    case 'compass-rose': {
      const length = 1.55;
      const group = new Group();
      addMatingCollar(group, length, 0.4, 0.21, shellMaterial, accentMaterial, 0.26);

      const centerY = 0.62;
      // Azimuth ring framing the compass star in XY plane
      const ring = new Mesh(new TorusGeometry(0.36, 0.036, 12, 36), accentMaterial);
      ring.position.set(0, centerY, 0);
      group.add(ring);

      // 4 long cardinal diamond rays along ±X, ±Y (top ray joins collar at y ≈ 1.18)
      const cardinalDirs: Array<[number, number, number]> = [
        [0, 1, 0.56],
        [0, -1, 0.58],
        [1, 0, 0.54],
        [-1, 0, 0.54],
      ];
      for (const [dx, dy, len] of cardinalDirs) {
        const rayCurve = new CatmullRomCurve3([
          new Vector3(0, centerY, 0),
          new Vector3(dx * len * 0.35, centerY + dy * len * 0.35, 0),
          new Vector3(dx * len, centerY + dy * len, 0),
        ]);
        group.add(
          new Mesh(
            createBladeTube(
              rayCurve,
              8,
              (t) => (t < 0.25 ? 0.12 : 0.12 * (1 - (t - 0.25) / 0.78)),
              (t) => (t < 0.25 ? 0.09 : 0.09 * (1 - (t - 0.25) / 0.78)),
            ),
            shellMaterial,
          ),
        );
      }

      // 4 shorter intercardinal rays at 45°
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const dx = Math.cos(a);
        const dy = Math.sin(a);
        const rayCurve = new CatmullRomCurve3([
          new Vector3(0, centerY, 0),
          new Vector3(dx * 0.16, centerY + dy * 0.16, 0),
          new Vector3(dx * 0.42, centerY + dy * 0.42, 0),
        ]);
        group.add(
          new Mesh(
            createBladeTube(
              rayCurve,
              8,
              (t) => 0.08 * (1 - t * 0.92),
              (t) => 0.06 * (1 - t * 0.92),
            ),
            accentMaterial,
          ),
        );
      }

      // Central glowing compass jewel
      const hubGem = new Mesh(new OctahedronGeometry(0.14, 0), coreMaterial);
      hubGem.scale.set(1, 1, 0.75);
      hubGem.position.set(0, centerY, 0);
      hubGem.userData.coreAnim = 'pulse';
      group.add(hubGem);

      return { group, length };
    }

    case 'crystal-cluster': {
      const length = 1.6;
      const group = new Group();
      addMatingCollar(group, length, 0.48, 0.36, shellMaterial, accentMaterial, 0.25);

      // Faceted rocky mineral socket base
      const matrixBase = new Mesh(
        createFacetedShaft(0.34, 7, 3, (t) => 0.35 + Math.sin(t * Math.PI) * 0.07, 0.2),
        shellMaterial,
      );
      matrixBase.position.y = 0.84;
      group.add(matrixBase);

      const addCrystalSpire = (
        basePos: Vector3,
        tipPos: Vector3,
        radius: number,
        mat: typeof shellMaterial,
      ) => {
        const dir = tipPos.clone().sub(basePos);
        const totalLen = dir.length();
        const shaftLen = totalLen * 0.74;
        const tipLen = totalLen * 0.26;

        const spireGroup = new Group();
        spireGroup.position.copy(basePos);
        spireGroup.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), dir.normalize());

        const shaft = new Mesh(
          createFacetedShaft(shaftLen, 6, 2, (t) => radius * (1 - t * 0.12), 0),
          mat,
        );
        spireGroup.add(shaft);

        const point = new Mesh(
          createFacetedShaft(tipLen, 6, 2, (t) => Math.max(0.005, radius * 0.88 * (1 - t)), 0),
          mat,
        );
        point.position.y = shaftLen;
        spireGroup.add(point);

        group.add(spireGroup);
      };

      // Dominant central quartz spire pointing down to y = 0.02
      addCrystalSpire(new Vector3(0, 1.0, 0), new Vector3(0, 0.02, 0), 0.155, shellMaterial);

      // 4 angled surrounding shell crystal spires
      const outerCrystals: Array<[number, number, number, number]> = [
        [0.0, 0.36, 0.22, 0.115],
        [Math.PI * 0.5, 0.34, 0.28, 0.105],
        [Math.PI, 0.38, 0.20, 0.115],
        [Math.PI * 1.5, 0.34, 0.30, 0.105],
      ];
      for (const [ang, spread, yTip, rad] of outerCrystals) {
        addCrystalSpire(
          new Vector3(Math.cos(ang) * 0.14, 0.96, Math.sin(ang) * 0.14),
          new Vector3(Math.cos(ang) * spread, yTip, Math.sin(ang) * spread),
          rad,
          shellMaterial,
        );
      }

      // 2 inner glowing core crystal shards
      addCrystalSpire(new Vector3(0.08, 0.94, 0.09), new Vector3(0.24, 0.42, 0.25), 0.082, coreMaterial);
      addCrystalSpire(new Vector3(-0.08, 0.94, -0.09), new Vector3(-0.22, 0.45, -0.23), 0.078, coreMaterial);

      return { group, length };
    }

    case 'nautilus-shell':
    default: {
      if (variantId !== 'nautilus-shell') return null;
      const length = 1.5;
      const group = new Group();
      addMatingCollar(group, length, 0.42, 0.27, shellMaterial, accentMaterial, 0.28);

      // Logarithmic spiral nautilus shell whose flat aperture cap enters squarely into the collar at (0, 1.16, 0)
      const center = new Vector3(0.08, 0.52, 0);
      const pts: Vector3[] = [
        new Vector3(0, 1.16, 0),
        new Vector3(-0.05, 0.96, 0),
      ];
      const steps = 60;
      const startAng = Math.PI * 0.70;
      const totalTurn = Math.PI * 3.85;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const ang = startAng + t * totalTurn;
        const spiralR = 0.38 * Math.exp(-t * 1.65);
        pts.push(new Vector3(center.x + Math.cos(ang) * spiralR, center.y + Math.sin(ang) * spiralR, 0));
      }

      const spiralCurve = new CatmullRomCurve3(pts);
      const shellMesh = new Mesh(
        createVariableTube(spiralCurve, 74, 14, (t, theta) => {
          const baseR = 0.27 * Math.exp(-t * 1.55);
          const rib = 1 + 0.075 * Math.sin(t * Math.PI * 24);
          return baseR * rib * (1 + 0.12 * Math.cos(theta * 2));
        }),
        shellMaterial,
      );
      group.add(shellMesh);

      // Accent transverse chamber sutures around the outer whorl
      for (let i = 0; i < 11; i++) {
        const t = 0.09 + i * 0.044;
        const p = spiralCurve.getPointAt(t);
        const tangent = spiralCurve.getTangentAt(t);
        const rTube = 0.272 * Math.exp(-t * 1.55);
        const suture = new Mesh(new TorusGeometry(rTube, 0.015, 8, 18), accentMaterial);
        suture.position.copy(p);
        suture.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), tangent.normalize());
        group.add(suture);
      }

      // Luminous nautilus pearl nestled in the umbilicus center
      const pearl = new Mesh(new SphereGeometry(0.115, 16, 12), coreMaterial);
      pearl.position.copy(center);
      group.add(pearl);

      return { group, length };
    }
  }
}
