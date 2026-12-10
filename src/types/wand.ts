export type PartCategory = 'pommel' | 'handle' | 'joint' | 'tip' | 'core';

export type OuterPartCategory = 'pommel' | 'handle' | 'joint' | 'tip';

export type PommelGroup = 'classic' | 'animals' | 'flora' | 'insects' | 'relics';

export type HandleGroup = 'classic' | 'crafted' | 'organic' | 'arcane' | 'artifice';

export type JointGroup = 'classic' | 'guards' | 'nature' | 'arcane' | 'artifice';

export type TipGroup = 'classic' | 'blades' | 'nature' | 'arcane' | 'artifice';

export type MaterialCategory = 'wood' | 'metal' | 'stone' | 'arcane';

export type ParticleStyle =
  | 'embers'
  | 'sparks'
  | 'motes'
  | 'stars'
  | 'lightning'
  | 'wisps'
  | 'petals'
  | 'smoke'
  | 'bubbles'
  | 'shards';

export interface PartVariant {
  id: string;
  code: string;
  name: string;
  shortLabel: string;
  category: PartCategory;
  subCategory?: PommelGroup | HandleGroup | JointGroup | TipGroup;
  lengthInches: number;
  weightGrams: number;
  flexibilityDelta: number;
  silhouetteTag: string;
  magicTags: string[];
  craftPhrase: string;
  iconSvg: string;
}

export interface CoreVariant extends PartVariant {
  category: 'core';
  primaryColor: string;
  secondaryColor: string;
  emissiveIntensity: number;
  pulseSpeed: number;
  particleStyle: ParticleStyle;
  originPhrase: string;
  temperamentPhrase: string;
  affinityTitle: string;
}

export type ProceduralTextureType =
  | 'wood'
  | 'wood-burl'
  | 'wood-birch'
  | 'metal-brushed'
  | 'metal-damascus'
  | 'metal-oxidized'
  | 'metal-meteorite'
  | 'stone-bone'
  | 'stone-obsidian'
  | 'stone-marble'
  | 'stone-lapis'
  | 'arcane-crystal'
  | 'arcane-opal'
  | 'arcane-ember'
  | 'arcane-void';

export interface MaterialDef {
  id: string;
  code: string;
  name: string;
  category: MaterialCategory;
  swatchGradient: string;
  baseColor: string;
  secondaryColor: string;
  roughness: number;
  metalness: number;
  clearcoat: number;
  clearcoatRoughness: number;
  transmission: number;
  ior: number;
  iridescence: number;
  emissiveColor: string;
  emissiveIntensity: number;
  proceduralType: ProceduralTextureType;
  patternScale: number;
  bumpScale: number;
  flexibilityDelta: number;
  loreAdj: string;
  loreCraftNote: string;
  magicAffinity: string;
}

export type PartMorphValues = Record<string, number>;

export interface MorphSliderSpec {
  id: string;
  label: string;
  minLabel: string;
  maxLabel: string;
}

export interface PartSelection {
  variantId: string;
  materialId: string;
  morphs: PartMorphValues;
  glowEnabled?: boolean;
  materialBrightness?: number;
}

export interface CoreSelection extends PartSelection {
  glowColor?: string | null;
  glowBrightness?: number;
}

export interface WandConfig {
  pommel: PartSelection;
  handle: PartSelection;
  joint: PartSelection;
  tip: PartSelection;
  core: CoreSelection;
}

export type CameraFocusTarget = 'full' | 'pommel' | 'handle' | 'joint' | 'tip';

export interface WandLoreReport {
  title: string;
  lengthDisplay: string;
  flexibilityDisplay: string;
  balanceDisplay: string;
  affinityDisplay: string;
  paragraphs: [string, string];
  code: string;
}
