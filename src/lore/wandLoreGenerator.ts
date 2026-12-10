import { MATERIAL_BY_ID } from '../data/materialsCatalog';
import { getCoreVariant, PART_BY_ID } from '../data/partsCatalog';
import {
  createDefaultMorphs,
  normalizeMorphs,
  PART_LENGTH_MORPH_AMP,
} from '../geometry/morphBuilder';
import {
  normalizeGlowBrightness,
  normalizeMaterialBrightness,
} from '../materials/materialFactory';
import type { OuterPartCategory, PartCategory, WandConfig, WandLoreReport } from '../types/wand';

const MORPH_SLOTS: Array<[PartCategory, string]> = [
  ['pommel', 'length'],
  ['pommel', 'scale'],
  ['pommel', 'flare'],
  ['handle', 'length'],
  ['handle', 'girth'],
  ['handle', 'sculpt'],
  ['joint', 'length'],
  ['joint', 'spread'],
  ['joint', 'width'],
  ['tip', 'length'],
  ['tip', 'taper'],
  ['tip', 'curve'],
  ['core', 'spread'],
  ['core', 'intensity'],
];

const OUTER_PARTS: OuterPartCategory[] = ['pommel', 'handle', 'joint', 'tip'];

function encodeMorphValue(val: number): string {
  const clamped = Math.max(-1, Math.min(1, Number.isFinite(val) ? val : 0));
  const idx = Math.max(0, Math.min(20, Math.round((clamped + 1) * 10)));
  return idx.toString(36).toUpperCase();
}

function decodeMorphChar(ch: string): number {
  const idx = parseInt(ch, 36);
  if (!Number.isFinite(idx) || idx < 0 || idx > 20) return 0;
  return Number(((idx - 10) / 10).toFixed(2));
}

function encodeGlowBrightness(val?: number): string {
  const clamped = normalizeGlowBrightness(val);
  const idx = Math.max(0, Math.min(20, Math.round(clamped * 10)));
  return idx.toString(36).toUpperCase();
}

function decodeGlowBrightnessChar(ch: string): number {
  const idx = parseInt(ch, 36);
  if (!Number.isFinite(idx) || idx < 0 || idx > 20) return 1;
  return Number((idx / 10).toFixed(2));
}

function encodeGlowMask(config: WandConfig): string {
  let mask = 0;
  OUTER_PARTS.forEach((cat, idx) => {
    if (config[cat].glowEnabled !== false) {
      mask |= 1 << idx;
    }
  });
  return mask.toString(16).toUpperCase();
}

function encodeGlowColorHex(glowColor?: string | null): string {
  if (typeof glowColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(glowColor)) {
    return glowColor.slice(1).toUpperCase();
  }
  return '';
}

export function encodeWandCode(config: WandConfig): string {
  const p = PART_BY_ID[config.pommel.variantId]?.code ?? 'P01';
  const pm = MATERIAL_BY_ID[config.pommel.materialId]?.code ?? 'M09';
  const h = PART_BY_ID[config.handle.variantId]?.code ?? 'H01';
  const hm = MATERIAL_BY_ID[config.handle.materialId]?.code ?? 'M03';
  const j = PART_BY_ID[config.joint.variantId]?.code ?? 'J06';
  const jm = MATERIAL_BY_ID[config.joint.materialId]?.code ?? 'M09';
  const t = PART_BY_ID[config.tip.variantId]?.code ?? 'T02';
  const tm = MATERIAL_BY_ID[config.tip.materialId]?.code ?? 'M03';
  const c = PART_BY_ID[config.core.variantId]?.code ?? 'C01';
  const cm = MATERIAL_BY_ID[config.core.materialId]?.code ?? 'M20';

  const morphChars = MORPH_SLOTS.map(([cat, id]) =>
    encodeMorphValue(config[cat]?.morphs?.[id] ?? 0),
  ).join('');

  const maskHex = encodeGlowMask(config);
  const matBrightChars = OUTER_PARTS.map((cat) =>
    encodeMorphValue(normalizeMaterialBrightness(config[cat].materialBrightness)),
  ).join('');
  const coreBrightChar = encodeGlowBrightness(config.core.glowBrightness);
  const colorHex = encodeGlowColorHex(config.core.glowColor);
  const glowSegment = `${maskHex}${matBrightChars}${coreBrightChar}${colorHex}`;

  if (glowSegment === 'FAAAAA') {
    if (morphChars === 'AAAAAAAAAAAAAA') {
      return `AW1-${p}${pm}-${h}${hm}-${j}${jm}-${t}${tm}-${c}${cm}`;
    }
    return `AW2-${p}${pm}-${h}${hm}-${j}${jm}-${t}${tm}-${c}${cm}-M${morphChars}`;
  }

  return `AW3-${p}${pm}-${h}${hm}-${j}${jm}-${t}${tm}-${c}${cm}-M${morphChars}-G${glowSegment}`;
}

export function decodeWandCode(raw: string): WandConfig | null {
  const cleaned = raw.trim().toUpperCase();
  const match = cleaned.match(
    /^AW([123])-(P\d{2})(M\d{2})-(H\d{2})(M\d{2})-(J\d{2})(M\d{2})-(T\d{2})(M\d{2})-(C\d{2})(M\d{2})(?:-M([0-9A-K]{14}))?(?:-G([0-9A-F])([0-9A-K]{4})([0-9A-K])([0-9A-F]{6})?)?$/,
  );
  if (!match) return null;

  const [
    ,
    version,
    pCode,
    pmCode,
    hCode,
    hmCode,
    jCode,
    jmCode,
    tCode,
    tmCode,
    cCode,
    cmCode,
    morphStr,
    glowMaskHex,
    matBrightStr,
    coreBrightChar,
    glowColorHex,
  ] = match;
  if (version === '2' && !morphStr) return null;
  if (version === '3' && (!morphStr || !glowMaskHex)) return null;

  const findPart = (code: string, category: string) =>
    Object.values(PART_BY_ID).find((v) => v.code === code && v.category === category);
  const findMat = (code: string) => Object.values(MATERIAL_BY_ID).find((m) => m.code === code);

  const p = findPart(pCode, 'pommel');
  const h = findPart(hCode, 'handle');
  const j = findPart(jCode, 'joint');
  const t = findPart(tCode, 'tip');
  const c = findPart(cCode, 'core');

  const pm = findMat(pmCode);
  const hm = findMat(hmCode);
  const jm = findMat(jmCode);
  const tm = findMat(tmCode);
  const cm = findMat(cmCode);

  if (!p || !h || !j || !t || !c || !pm || !hm || !jm || !tm || !cm) {
    return null;
  }

  const morphsByCat: Record<PartCategory, Record<string, number>> = {
    pommel: createDefaultMorphs('pommel'),
    handle: createDefaultMorphs('handle'),
    joint: createDefaultMorphs('joint'),
    tip: createDefaultMorphs('tip'),
    core: createDefaultMorphs('core'),
  };

  if (morphStr) {
    MORPH_SLOTS.forEach(([cat, id], idx) => {
      morphsByCat[cat][id] = decodeMorphChar(morphStr[idx]);
    });
  }

  const glowMask = glowMaskHex ? parseInt(glowMaskHex, 16) : 0xf;
  const matBrightness = matBrightStr
    ? [0, 1, 2, 3].map((idx) => decodeMorphChar(matBrightStr[idx]))
    : [0, 0, 0, 0];
  const glowBrightness = coreBrightChar ? decodeGlowBrightnessChar(coreBrightChar) : 1;
  const glowColor = glowColorHex ? `#${glowColorHex.toLowerCase()}` : null;

  return {
    pommel: {
      variantId: p.id,
      materialId: pm.id,
      morphs: morphsByCat.pommel,
      glowEnabled: Boolean(glowMask & 1),
      materialBrightness: matBrightness[0],
    },
    handle: {
      variantId: h.id,
      materialId: hm.id,
      morphs: morphsByCat.handle,
      glowEnabled: Boolean(glowMask & 2),
      materialBrightness: matBrightness[1],
    },
    joint: {
      variantId: j.id,
      materialId: jm.id,
      morphs: morphsByCat.joint,
      glowEnabled: Boolean(glowMask & 4),
      materialBrightness: matBrightness[2],
    },
    tip: {
      variantId: t.id,
      materialId: tm.id,
      morphs: morphsByCat.tip,
      glowEnabled: Boolean(glowMask & 8),
      materialBrightness: matBrightness[3],
    },
    core: {
      variantId: c.id,
      materialId: cm.id,
      morphs: morphsByCat.core,
      glowColor,
      glowBrightness,
    },
  };
}

function formatQuarterInches(inches: number): string {
  const quarters = Math.round(inches * 4);
  const whole = Math.floor(quarters / 4);
  const rem = quarters % 4;
  if (rem === 0) return `${whole}"`;
  if (rem === 1) return `${whole}¼"`;
  if (rem === 2) return `${whole}½"`;
  return `${whole}¾"`;
}

function computeFlexibilityLabel(score: number): string {
  if (score <= -0.55) return 'Unyielding';
  if (score <= -0.25) return 'Rigid';
  if (score <= 0.05) return 'Supple Yet Firm';
  if (score <= 0.3) return 'Springy';
  if (score <= 0.55) return 'Quite Whippy';
  return 'Pliant & Swishy';
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function pickTitlePrefix(
  handleMatName: string,
  tipMatName: string,
  pommelMatName: string,
  coreAffinity: string,
): string {
  const affinityFirst = coreAffinity.split(' ')[0];
  const candidate =
    handleMatName === tipMatName ? handleMatName.split(' ')[0] : affinityFirst;
  if (candidate.toLowerCase() === affinityFirst.toLowerCase() && handleMatName !== tipMatName) {
    return pommelMatName.split(' ')[0];
  }
  return candidate;
}

export function generateWandLore(config: WandConfig): WandLoreReport {
  const pommel = PART_BY_ID[config.pommel.variantId];
  const handle = PART_BY_ID[config.handle.variantId];
  const joint = PART_BY_ID[config.joint.variantId];
  const tip = PART_BY_ID[config.tip.variantId];
  const core = getCoreVariant(config.core.variantId);

  const pMat = MATERIAL_BY_ID[config.pommel.materialId];
  const hMat = MATERIAL_BY_ID[config.handle.materialId];
  const jMat = MATERIAL_BY_ID[config.joint.materialId];
  const tMat = MATERIAL_BY_ID[config.tip.materialId];

  const pMorph = normalizeMorphs('pommel', config.pommel.morphs);
  const hMorph = normalizeMorphs('handle', config.handle.morphs);
  const jMorph = normalizeMorphs('joint', config.joint.morphs);
  const tMorph = normalizeMorphs('tip', config.tip.morphs);

  const pLen = pommel.lengthInches * (1 + PART_LENGTH_MORPH_AMP.pommel * pMorph.length);
  const hLen = handle.lengthInches * (1 + PART_LENGTH_MORPH_AMP.handle * hMorph.length);
  const jLen = joint.lengthInches * (1 + PART_LENGTH_MORPH_AMP.joint * jMorph.length);
  const tLen = tip.lengthInches * (1 + PART_LENGTH_MORPH_AMP.tip * tMorph.length);
  const totalInches = pLen + hLen + jLen + tLen;

  const flexScore =
    pommel.flexibilityDelta * 0.4 +
    handle.flexibilityDelta * 0.8 +
    joint.flexibilityDelta * 0.4 +
    tip.flexibilityDelta * 0.8 +
    core.flexibilityDelta * 0.7 +
    hMat.flexibilityDelta * 0.9 +
    tMat.flexibilityDelta * 0.9 -
    tMorph.taper * 0.12 -
    hMorph.girth * 0.08 +
    tMorph.length * 0.08;

  const pWeight = pommel.weightGrams * (1 + pMorph.scale * 0.22 + pMorph.length * 0.14);
  const hWeight = handle.weightGrams * (1 + hMorph.girth * 0.2 + hMorph.length * 0.12);
  const jWeight = joint.weightGrams * (1 + jMorph.width * 0.18 + jMorph.length * 0.14);
  const tWeight = tip.weightGrams * (1 + tMorph.taper * 0.24 + tMorph.length * 0.14);

  const rearWeight = pWeight + hWeight * 0.65;
  const frontWeight = tWeight + jWeight * 0.5;
  const balanceRatio = rearWeight - frontWeight;
  let balanceDisplay = 'Center-Balanced';
  if (balanceRatio > 28) balanceDisplay = 'Pommel-Weighted';
  else if (balanceRatio < 10) balanceDisplay = 'Tip-Forward';

  const titlePrefix = pickTitlePrefix(hMat.name, tMat.name, pMat.name, core.affinityTitle);
  const titleNounMap: Record<string, string> = {
    'orb-containment': 'Sovereign',
    'crown-thorns': 'Thornguard',
    'teardrop-finial': 'Spire',
    'dragon-claw': 'Talon',
    'crescent-moon': 'Nocturne',
    'obsidian-pyramid': 'Monolith',
    'acorn-cap': 'Grovekeeper',
    'runic-signet': 'Oathkeeper',
    'serpent-coil': 'Ouroboros',
    'caged-lantern': 'Beacon',
    'stag-antler': 'Hartcrown',
    'mushroom-cap': 'Sporekeeper',
    'wolf-head': 'Fanglord',
    'raven-head': 'Corvus',
    'horned-owl': 'Strix',
    'dragon-head': 'Wyrmcrown',
    'lion-head': 'Leonine',
    'fox-head': 'Vulpine',
    'ram-head': 'Aries',
    'cat-familiar': 'Bastet',
    'rose-bloom': 'Briarrose',
    'lotus-blossom': 'Lotus',
    'sunflower-crest': 'Helios',
    'lily-chalice': 'Chalice',
    'thistle-crown': 'Thistle',
    'pinecone-finial': 'Conifer',
    'bellflower-drop': 'Chime',
    'scarab-beetle': 'Khepri',
    'lunar-moth': 'Lunamoth',
    'honeybee-finial': 'Apiary',
    'dragonfly-crest': 'Zephyr',
    'monarch-butterfly': 'Monarch',
    'widow-spider': 'Weaver',
    'memento-skull': 'Ossuary',
    'plumed-feather': 'Quillborne',
    'arcane-hourglass': 'Chronometer',
    'skeleton-key': 'Keybearer',
    'compass-rose': 'Wayfinder',
    'crystal-cluster': 'Prismspire',
    'nautilus-shell': 'Nautilus',
  };
  const titleNoun = titleNounMap[pommel.id] ?? 'Channeler';
  const title = `The ${titlePrefix} ${titleNoun} of ${core.affinityTitle}`;

  // Material harmony observation
  let shellHarmonyClause: string;
  if (hMat.id === tMat.id && pMat.id === jMat.id && hMat.id !== pMat.id) {
    shellHarmonyClause = `Its ${hMat.loreAdj} grip and matching ${tip.shortLabel.toLowerCase()} shaft are framed by ${pMat.loreAdj} fittings, creating a disciplined contrast between living body and forged collar.`;
  } else if (hMat.id === tMat.id && pMat.id === hMat.id && jMat.id === hMat.id) {
    shellHarmonyClause = `Turned seamlessly from a single unbroken lineage of ${hMat.loreAdj}, every joint and curve resonates in pure elemental unison.`;
  } else if (pMat.id === jMat.id) {
    shellHarmonyClause = `Matched ${pMat.loreAdj} mounts at the pommel and ferrule bind a ${hMat.loreAdj} handle to a ${tMat.loreAdj} shaft—balancing tactile warmth with ceremonial poise.`;
  } else {
    shellHarmonyClause = `A daring union of ${hMat.loreAdj} at the palm, ${jMat.loreAdj} at the ferrule, and a ${tMat.loreAdj} shaft gives this wand unmistakable alchemical tension.`;
  }

  const p1 = `Measuring ${formatQuarterInches(totalInches)} with a ${computeFlexibilityLabel(flexScore).toLowerCase()} temper, this wand anchors a ${handle.name.toLowerCase()} handle—${handle.craftPhrase}—to a ${pommel.name.toLowerCase()} pommel in ${pMat.loreAdj}, ${pommel.craftPhrase}. ${shellHarmonyClause} At its heartwood bridge, a ${joint.name.toLowerCase()} joint ${joint.craftPhrase}, feeding directly into a ${tip.name.toLowerCase()} ${tip.craftPhrase}.`;

  const glowBright = normalizeGlowBrightness(config.core.glowBrightness);
  const coreInfusionNote =
    glowBright <= 0.05
      ? 'resting in veiled dormancy'
      : glowBright >= 1.35
        ? 'blazing with heightened incandescence'
        : 'humming with steady arcane radiance';

  const p2 = `Suspended along the central bore lies a ${core.name.toLowerCase()}, ${core.originPhrase} and ${coreInfusionNote}. ${capitalize(core.temperamentPhrase)}; when paired with ${tMat.name.toLowerCase()}—${tMat.loreCraftNote}—its spellcraft favors ${core.magicTags.join(', ')}, and ${hMat.magicAffinity.toLowerCase()}. Curious, bold, and keenly ${balanceDisplay.toLowerCase()}, this instrument awaits a caster of ${tip.magicTags[0]} and ${pommel.magicTags[0]} who is unafraid to bend the workshop's oldest laws.`;

  const affinityDisplay = `${core.affinityTitle} · ${tMat.magicAffinity}`;

  return {
    title,
    lengthDisplay: formatQuarterInches(totalInches),
    flexibilityDisplay: computeFlexibilityLabel(flexScore),
    balanceDisplay,
    affinityDisplay,
    paragraphs: [p1, p2],
    code: encodeWandCode(config),
  };
}
