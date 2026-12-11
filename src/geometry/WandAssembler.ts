import { Group, Mesh, MeshPhysicalMaterial, Vector3 } from 'three/webgpu';
import { MATERIAL_BY_ID } from '../data/materialsCatalog';
import { getCoreVariant } from '../data/partsCatalog';
import {
  applyBrightnessToShellMaterial,
  applyXRayToShellMaterial,
  createCoreMaterial,
  createRuneAccentMaterial,
  getPartShellMaterial,
  normalizeGlowBrightness,
  resolveCoreColors,
  updateCoreMaterial,
  updateRuneAccentMaterial,
} from '../materials/materialFactory';
import type { OuterPartCategory, PartCategory, WandConfig } from '../types/wand';
import { buildCore } from './cores';
import { type BuiltPart, type MaterialRole, optimizePartGroup } from './geometryUtils';
import { buildHandle } from './handles';
import { buildJoint } from './joints';
import {
  applyPartMorphs,
  computeTipCurveOffset,
  normalizeMorphs,
  PART_LENGTH_MORPH_AMP,
  preparePartForMorphs,
} from './morphBuilder';
import { buildPommel } from './pommels';
import { buildTip } from './tips';

export interface AssembledWand {
  rootGroup: Group;
  wandBodyGroup: Group;
  totalLength: number;
  pommelCenterLocal: Vector3;
  handleCenterLocal: Vector3;
  jointCenterLocal: Vector3;
  tipCenterLocal: Vector3;
  tipApexLocal: Vector3;
  shellMaterials: Set<MeshPhysicalMaterial>;
  coreMaterials: Set<MeshPhysicalMaterial>;
  accentMaterials: Set<MeshPhysicalMaterial>;
  animatedObjects: Group | Mesh[];
  coreColorHex: string;
}

export class WandAssembler {
  public readonly rootGroup = new Group();
  public readonly wandBodyGroup = new Group();
  private currentShellMaterials = new Set<MeshPhysicalMaterial>();
  private currentCoreMaterials = new Set<MeshPhysicalMaterial>();
  private currentAccentMaterials = new Set<MeshPhysicalMaterial>();
  private coreColorHex = '#ff7b29';
  private xrayLevel = 0;

  private centerGroup = new Group();
  private coreContainer: Group | null = null;
  private coreMaterial: MeshPhysicalMaterial | null = null;
  private accentMaterial: MeshPhysicalMaterial | null = null;
  private partGroups: Record<PartCategory, Group | null> = {
    pommel: null,
    handle: null,
    joint: null,
    tip: null,
    core: null,
  };
  private appliedVariants: Record<PartCategory, string | null> = {
    pommel: null,
    handle: null,
    joint: null,
    tip: null,
    core: null,
  };
  private appliedMaterials: Record<PartCategory, string | null> = {
    pommel: null,
    handle: null,
    joint: null,
    tip: null,
    core: null,
  };
  private appliedGlowEnabled: Record<OuterPartCategory, boolean> = {
    pommel: true,
    handle: true,
    joint: true,
    tip: true,
  };
  private appliedCoreSpan: { startY: number; tipStartY: number; tipLength: number } | null = null;
  private baseLengths: Record<PartCategory, number> = {
    pommel: 1.35,
    handle: 4.2,
    joint: 1.3,
    tip: 7.4,
    core: 10,
  };
  private baseTipLocalPos = new Vector3(0, 7.4, 0);

  // Local positions relative to rootGroup (after centering + tilt)
  public pommelCenterLocal = new Vector3();
  public handleCenterLocal = new Vector3();
  public jointCenterLocal = new Vector3();
  public tipCenterLocal = new Vector3();
  public tipApexLocal = new Vector3();
  public totalLength = 14;

  constructor() {
    this.rootGroup.name = 'ArcaneWandRoot';
    this.wandBodyGroup.name = 'WandAssembly';
    this.centerGroup.name = 'CenteredWand';
    // Tilt wand heroically: nearly horizontal with tip angled up toward upper-right
    this.wandBodyGroup.rotation.z = -Math.PI / 2 + 0.26;
    this.wandBodyGroup.add(this.centerGroup);
    this.rootGroup.add(this.wandBodyGroup);
  }

  private syncOuterPartMaterials(
    group: Group,
    shellMat: MeshPhysicalMaterial,
    accentMat: MeshPhysicalMaterial,
    coreMat: MeshPhysicalMaterial,
    glowEnabled: boolean,
  ): void {
    group.traverse((obj) => {
      const mesh = obj as Mesh;
      if (!mesh.isMesh) return;
      const role = mesh.userData.materialRole as MaterialRole | undefined;
      if (role === 'shell') {
        mesh.material = shellMat;
      } else if (role === 'accent') {
        mesh.material = glowEnabled ? accentMat : shellMat;
      } else if (role === 'core') {
        mesh.material = glowEnabled ? coreMat : shellMat;
      }
    });
  }

  public rebuild(config: WandConfig): void {
    const coreVariant = getCoreVariant(config.core.variantId);
    const resolvedColors = resolveCoreColors(coreVariant, config.core.glowColor);
    const glowBrightness = normalizeGlowBrightness(config.core.glowBrightness);
    this.coreColorHex = resolvedColors.primaryHex;

    const pMat = getPartShellMaterial(
      'pommel',
      MATERIAL_BY_ID[config.pommel.materialId],
      config.pommel.materialBrightness ?? 0,
    );
    const hMat = getPartShellMaterial(
      'handle',
      MATERIAL_BY_ID[config.handle.materialId],
      config.handle.materialBrightness ?? 0,
    );
    const jMat = getPartShellMaterial(
      'joint',
      MATERIAL_BY_ID[config.joint.materialId],
      config.joint.materialBrightness ?? 0,
    );
    const tMat = getPartShellMaterial(
      'tip',
      MATERIAL_BY_ID[config.tip.materialId],
      config.tip.materialBrightness ?? 0,
    );

    if (!this.coreMaterial) {
      this.coreMaterial = createCoreMaterial(coreVariant, config.core.glowColor, glowBrightness);
    } else {
      updateCoreMaterial(this.coreMaterial, coreVariant, config.core.glowColor, glowBrightness);
    }
    if (!this.accentMaterial) {
      this.accentMaterial = createRuneAccentMaterial(
        coreVariant,
        config.core.glowColor,
        glowBrightness,
      );
    } else {
      updateRuneAccentMaterial(
        this.accentMaterial,
        coreVariant,
        config.core.glowColor,
        glowBrightness,
      );
    }

    const coreMat = this.coreMaterial;
    const accentMat = this.accentMaterial;

    this.currentShellMaterials = new Set([pMat, hMat, jMat, tMat]);
    this.currentCoreMaterials = new Set([coreMat]);
    this.currentAccentMaterials = new Set([accentMat]);

    const outerCats: Array<{
      cat: OuterPartCategory;
      mat: MeshPhysicalMaterial;
      build: (variantId: string) => BuiltPart;
    }> = [
      {
        cat: 'pommel',
        mat: pMat,
        build: (id) => buildPommel(id, { shellMaterial: pMat, accentMaterial: accentMat, coreMaterial: coreMat }),
      },
      {
        cat: 'handle',
        mat: hMat,
        build: (id) => buildHandle(id, { shellMaterial: hMat, accentMaterial: accentMat, coreMaterial: coreMat }),
      },
      {
        cat: 'joint',
        mat: jMat,
        build: (id) => buildJoint(id, { shellMaterial: jMat, accentMaterial: accentMat, coreMaterial: coreMat }),
      },
      {
        cat: 'tip',
        mat: tMat,
        build: (id) => buildTip(id, { shellMaterial: tMat, accentMaterial: accentMat, coreMaterial: coreMat }),
      },
    ];

    for (const { cat, mat, build } of outerCats) {
      const nextVariantId = config[cat].variantId;
      const nextMaterialId = config[cat].materialId;
      const nextGlowEnabled = config[cat].glowEnabled !== false;
      const existingGroup = this.partGroups[cat];

      if (!existingGroup || this.appliedVariants[cat] !== nextVariantId) {
        if (existingGroup) {
          this.disposeGroupObject(existingGroup);
        }
        const built = build(nextVariantId);
        const roles = new Map<MeshPhysicalMaterial, MaterialRole>([
          [mat, 'shell'],
          [accentMat, 'accent'],
          [coreMat, 'core'],
        ]);
        optimizePartGroup(built.group, roles);
        preparePartForMorphs(built.group, built.length, cat);
        this.syncOuterPartMaterials(built.group, mat, accentMat, coreMat, nextGlowEnabled);
        this.centerGroup.add(built.group);

        this.partGroups[cat] = built.group;
        this.baseLengths[cat] = built.length;
        this.appliedVariants[cat] = nextVariantId;
        this.appliedMaterials[cat] = nextMaterialId;
        this.appliedGlowEnabled[cat] = nextGlowEnabled;
        if (cat === 'tip') {
          this.baseTipLocalPos = (built.tipLocalPos ?? new Vector3(0, built.length, 0)).clone();
        }
      } else if (
        this.appliedMaterials[cat] !== nextMaterialId ||
        this.appliedGlowEnabled[cat] !== nextGlowEnabled
      ) {
        this.syncOuterPartMaterials(existingGroup, mat, accentMat, coreMat, nextGlowEnabled);
        this.appliedMaterials[cat] = nextMaterialId;
        this.appliedGlowEnabled[cat] = nextGlowEnabled;
      }
    }

    // 5. Internal 3D Core spanning from inside pommel upper bore up into shaft
    const coreStartY = this.baseLengths.pommel * 0.65;
    const tipStartY = this.baseLengths.pommel + this.baseLengths.handle + this.baseLengths.joint;
    const coreEndY = tipStartY + this.baseLengths.tip * 0.86;
    const baseCoreLen = Math.max(2, coreEndY - coreStartY);

    const spanChanged =
      !this.appliedCoreSpan ||
      Math.abs(this.appliedCoreSpan.startY - coreStartY) > 1e-4 ||
      Math.abs(this.appliedCoreSpan.tipStartY - tipStartY) > 1e-4 ||
      Math.abs(this.appliedCoreSpan.tipLength - this.baseLengths.tip) > 1e-4;

    if (!this.partGroups.core || this.appliedVariants.core !== config.core.variantId || spanChanged) {
      if (this.partGroups.core) {
        this.disposeGroupObject(this.partGroups.core);
      }
      const coreGroup = buildCore(config.core.variantId, coreStartY, coreEndY, {
        shellMaterial: hMat,
        accentMaterial: accentMat,
        coreMaterial: coreMat,
      });
      const coreContainer = (coreGroup.children[0] as Group | undefined) ?? null;
      if (coreContainer) {
        const roles = new Map<MeshPhysicalMaterial, MaterialRole>([
          [hMat, 'shell'],
          [accentMat, 'accent'],
          [coreMat, 'core'],
        ]);
        optimizePartGroup(coreContainer, roles);
        preparePartForMorphs(coreContainer, baseCoreLen, 'core', {
          coreStartY,
          tipStartY,
          tipLength: this.baseLengths.tip,
        });
      }
      this.centerGroup.add(coreGroup);
      this.partGroups.core = coreGroup;
      this.coreContainer = coreContainer;
      this.baseLengths.core = baseCoreLen;
      this.appliedVariants.core = config.core.variantId;
      this.appliedCoreSpan = { startY: coreStartY, tipStartY, tipLength: this.baseLengths.tip };
    }
    this.appliedMaterials.core = config.core.materialId;

    // Apply morph target influences, positions, and centers
    this.applyMorphs(config);

    // Re-apply active X-Ray level immediately if enabled
    this.applyXRay(this.xrayLevel);
  }

  public applyAppearance(config: WandConfig): void {
    const coreVariant = getCoreVariant(config.core.variantId);
    const resolvedColors = resolveCoreColors(coreVariant, config.core.glowColor);
    const glowBrightness = normalizeGlowBrightness(config.core.glowBrightness);
    this.coreColorHex = resolvedColors.primaryHex;

    if (this.coreMaterial) {
      updateCoreMaterial(this.coreMaterial, coreVariant, config.core.glowColor, glowBrightness);
    }
    if (this.accentMaterial) {
      updateRuneAccentMaterial(
        this.accentMaterial,
        coreVariant,
        config.core.glowColor,
        glowBrightness,
      );
    }

    const shellMats: Record<OuterPartCategory, MeshPhysicalMaterial> = {
      pommel: getPartShellMaterial(
        'pommel',
        MATERIAL_BY_ID[config.pommel.materialId],
        config.pommel.materialBrightness ?? 0,
      ),
      handle: getPartShellMaterial(
        'handle',
        MATERIAL_BY_ID[config.handle.materialId],
        config.handle.materialBrightness ?? 0,
      ),
      joint: getPartShellMaterial(
        'joint',
        MATERIAL_BY_ID[config.joint.materialId],
        config.joint.materialBrightness ?? 0,
      ),
      tip: getPartShellMaterial(
        'tip',
        MATERIAL_BY_ID[config.tip.materialId],
        config.tip.materialBrightness ?? 0,
      ),
    };

    for (const cat of ['pommel', 'handle', 'joint', 'tip'] as const) {
      const matDef = MATERIAL_BY_ID[config[cat].materialId];
      const mat = shellMats[cat];
      applyBrightnessToShellMaterial(mat, matDef, config[cat].materialBrightness ?? 0);

      const nextGlowEnabled = config[cat].glowEnabled !== false;
      const group = this.partGroups[cat];
      if (
        group &&
        this.coreMaterial &&
        this.accentMaterial &&
        (this.appliedMaterials[cat] !== config[cat].materialId ||
          this.appliedGlowEnabled[cat] !== nextGlowEnabled)
      ) {
        this.syncOuterPartMaterials(
          group,
          mat,
          this.accentMaterial,
          this.coreMaterial,
          nextGlowEnabled,
        );
        this.appliedMaterials[cat] = config[cat].materialId;
        this.appliedGlowEnabled[cat] = nextGlowEnabled;
      }
    }

    this.currentShellMaterials = new Set(Object.values(shellMats));
    this.applyXRay(this.xrayLevel);
  }

  public applyMorphs(config: WandConfig): void {
    const morphMaps: Record<PartCategory, Record<string, number>> = {
      pommel: normalizeMorphs('pommel', config.pommel.morphs),
      handle: normalizeMorphs('handle', config.handle.morphs),
      joint: normalizeMorphs('joint', config.joint.morphs),
      tip: normalizeMorphs('tip', config.tip.morphs),
      core: normalizeMorphs('core', config.core.morphs),
    };

    const tipCurveVal = morphMaps.tip.curve ?? 0;

    for (const cat of ['pommel', 'handle', 'joint', 'tip'] as const) {
      const partGroup = this.partGroups[cat];
      if (!partGroup) continue;
      applyPartMorphs(partGroup, cat, morphMaps[cat], tipCurveVal, this.baseLengths);
    }
    if (this.coreContainer) {
      applyPartMorphs(this.coreContainer, 'core', morphMaps.core, tipCurveVal, this.baseLengths);
    }

    const pLen = this.baseLengths.pommel * (1 + PART_LENGTH_MORPH_AMP.pommel * (morphMaps.pommel.length ?? 0));
    const hLen = this.baseLengths.handle * (1 + PART_LENGTH_MORPH_AMP.handle * (morphMaps.handle.length ?? 0));
    const jLen = this.baseLengths.joint * (1 + PART_LENGTH_MORPH_AMP.joint * (morphMaps.joint.length ?? 0));
    const tLen = this.baseLengths.tip * (1 + PART_LENGTH_MORPH_AMP.tip * (morphMaps.tip.length ?? 0));

    const handleStart = pLen;
    const jointStart = handleStart + hLen;
    const tipStart = jointStart + jLen;
    const totalLen = tipStart + tLen;
    this.totalLength = totalLen;

    if (this.partGroups.pommel) this.partGroups.pommel.position.y = 0;
    if (this.partGroups.handle) this.partGroups.handle.position.y = handleStart;
    if (this.partGroups.joint) this.partGroups.joint.position.y = jointStart;
    if (this.partGroups.tip) this.partGroups.tip.position.y = tipStart;

    if (this.coreContainer) {
      const newCoreStartY = pLen * 0.65;
      const newCoreEndY = tipStart + tLen * 0.86;
      const newCoreLen = Math.max(1.2, newCoreEndY - newCoreStartY);
      this.coreContainer.position.y = newCoreStartY;
      this.coreContainer.scale.set(1, newCoreLen / Math.max(0.001, this.baseLengths.core), 1);

      const isCurved = Math.abs(tipCurveVal) > 0.005;
      this.coreContainer.userData.curvedLock = isCurved;
      if (isCurved) {
        this.coreContainer.rotation.y = 0;
      }
    }

    const offsetY = -totalLen * 0.5;
    this.centerGroup.position.y = offsetY;

    const toRootLocal = (yAlongWand: number, x = 0, z = 0) => {
      const v = new Vector3(x, yAlongWand + offsetY, z);
      v.applyEuler(this.wandBodyGroup.rotation);
      return v;
    };

    const midTipOff = computeTipCurveOffset(0.65);
    const apexT = Math.max(0, Math.min(1, this.baseTipLocalPos.y / Math.max(0.001, this.baseLengths.tip)));
    const apexOff = computeTipCurveOffset(apexT);
    const tipLenScale = 1 + PART_LENGTH_MORPH_AMP.tip * (morphMaps.tip.length ?? 0);

    this.pommelCenterLocal = toRootLocal(pLen * 0.5);
    this.handleCenterLocal = toRootLocal(handleStart + hLen * 0.5);
    this.jointCenterLocal = toRootLocal(jointStart + jLen * 0.5);
    this.tipCenterLocal = toRootLocal(
      tipStart + tLen * 0.65,
      midTipOff.x * tipCurveVal,
      midTipOff.z * tipCurveVal,
    );
    this.tipApexLocal = toRootLocal(
      tipStart + this.baseTipLocalPos.y * tipLenScale,
      this.baseTipLocalPos.x + apexOff.x * tipCurveVal,
      this.baseTipLocalPos.z + apexOff.z * tipCurveVal,
    );
  }

  public applyXRay(xrayFactor: number): void {
    this.xrayLevel = xrayFactor;
    for (const mat of this.currentShellMaterials) {
      applyXRayToShellMaterial(mat, xrayFactor, this.coreColorHex);
    }
    // Boost core glow slightly when X-Ray reveals it
    for (const mat of this.currentCoreMaterials) {
      const base = (mat.userData.baseEmissiveIntensity as number | undefined) ?? 1.8;
      mat.emissiveIntensity = base * (1 + xrayFactor * 0.45);
    }
  }

  public getCoreColorHex(): string {
    return this.coreColorHex;
  }

  public getPartGroup(category: PartCategory): Group | null {
    return this.partGroups[category];
  }

  public getCenterGroup(): Group {
    return this.centerGroup;
  }

  public updateAnimations(elapsed: number, dt: number): void {
    this.wandBodyGroup.traverse((obj) => {
      if (obj.userData.animate === 'astrolabe') {
        const speed = (obj.userData.speed as number | undefined) ?? 1;
        const axis = (obj.userData.axis as string | undefined) ?? 'y';
        if (axis === 'x') obj.rotation.x += dt * speed;
        else if (axis === 'z') obj.rotation.z += dt * speed;
        else if (axis === 'localY') obj.rotateY(dt * speed);
        else obj.rotation.y += dt * speed;
      } else if (obj.userData.animate === 'gear') {
        const speed = (obj.userData.speed as number | undefined) ?? 0.45;
        const axis = (obj.userData.axis as string | undefined) ?? 'y';
        if (axis === 'x') obj.rotation.x += dt * speed;
        else if (axis === 'z') obj.rotation.z += dt * speed;
        else obj.rotation.y += dt * speed;
      }
      if (obj.userData.coreAnim === 'spin') {
        obj.rotation.y += dt * 1.4;
      } else if (obj.userData.coreAnim === 'slow-spin') {
        if (!obj.userData.curvedLock) {
          obj.rotation.y += dt * 0.55;
        }
      } else if (obj.userData.coreAnim === 'pulse-spin') {
        if (!obj.userData.curvedLock) {
          obj.rotation.y += dt * 0.85;
          const s = 1 + Math.sin(elapsed * 3.5) * 0.08;
          obj.scale.set(s, 1, s);
        } else {
          obj.scale.set(1, obj.scale.y, 1);
        }
      } else if (obj.userData.coreAnim === 'pulse') {
        const s = 1 + Math.sin(elapsed * 3.2) * 0.1;
        const ms = obj.userData.morphScale as Vector3 | undefined;
        if (ms) {
          obj.scale.set(ms.x * s, ms.y * s, ms.z * s);
        } else {
          obj.scale.setScalar(s);
        }
      }
    });
  }

  private disposeGroupObject(group: Group): void {
    group.traverse((node) => {
      if ((node as Mesh).isMesh) {
        (node as Mesh).geometry?.dispose();
      }
    });
    this.centerGroup.remove(group);
  }

  public dispose(): void {
    for (const cat of ['pommel', 'handle', 'joint', 'tip', 'core'] as const) {
      const grp = this.partGroups[cat];
      if (grp) {
        this.disposeGroupObject(grp);
        this.partGroups[cat] = null;
      }
      this.appliedVariants[cat] = null;
      this.appliedMaterials[cat] = null;
      if (cat !== 'core') {
        this.appliedGlowEnabled[cat] = true;
      }
    }
    this.appliedCoreSpan = null;
    this.coreContainer = null;
    this.coreMaterial?.dispose();
    this.accentMaterial?.dispose();
    this.coreMaterial = null;
    this.accentMaterial = null;
    this.currentCoreMaterials.clear();
    this.currentAccentMaterials.clear();
    this.currentShellMaterials.clear();
  }
}
