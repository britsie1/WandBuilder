import './styles/workshop.css';
import { DEFAULT_WAND_CONFIG } from './data/materialsCatalog';
import { SceneManager } from './engine/SceneManager';
import {
  buildShareUrl,
  copyToClipboard,
  exportWand3mf,
  exportWandGlb,
  exportWandObj,
  exportWandPng,
  exportWandStlFull,
  exportWandStlSections,
  getWandPrintPreview,
  readWandFromUrlHash,
  syncWandToUrlHash,
} from './export/wandExporter';
import { encodeWandCode, generateWandLore } from './lore/wandLoreGenerator';
import { WorkshopUI } from './ui/WorkshopUI';

function nextPaint(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
}

async function bootstrap(): Promise<void> {
  const canvasHost = document.getElementById('canvas-host');
  const uiRoot = document.getElementById('workshop-ui');
  if (!canvasHost || !uiRoot) {
    throw new Error('Workshop mount elements missing from DOM');
  }

  let currentConfig = readWandFromUrlHash() ?? structuredClone(DEFAULT_WAND_CONFIG);
  let currentLore = generateWandLore(currentConfig);
  let configApplySeq = 0;

  const sceneManager = new SceneManager(canvasHost);

  const ui = new WorkshopUI(uiRoot, currentConfig, {
    onConfigChange: async (nextConfig) => {
      currentConfig = nextConfig;
      currentLore = generateWandLore(currentConfig);
      ui.updateLore(currentLore);
      syncWandToUrlHash(currentConfig);

      const seq = ++configApplySeq;
      if (!sceneManager.willConfigTriggerSlowUpdate(nextConfig)) {
        ui.setLoading(false);
        sceneManager.applyWandConfig(nextConfig, true);
        sceneManager.markConfigWarmed(nextConfig);
        return;
      }

      ui.setLoading(true, 'Attuning Enchantment', 'Channeling material resonance…', 'attune');
      await nextPaint();
      if (seq !== configApplySeq) return;

      sceneManager.applyWandConfig(currentConfig, true);
      await sceneManager.waitForNextRenderedFrame();
      if (seq !== configApplySeq) return;

      sceneManager.markConfigWarmed(currentConfig);
      ui.setLoading(false);
    },
    onMorphChange: (nextConfig) => {
      currentConfig = nextConfig;
      currentLore = generateWandLore(currentConfig);
      sceneManager.applyWandMorphs(currentConfig);
      ui.updateLore(currentLore);
      syncWandToUrlHash(currentConfig);
    },
    onAppearanceChange: (nextConfig) => {
      currentConfig = nextConfig;
      currentLore = generateWandLore(currentConfig);
      sceneManager.applyWandAppearance(currentConfig);
      ui.updateLore(currentLore);
      syncWandToUrlHash(currentConfig);
    },
    onToggleXRay: (enabled) => {
      sceneManager.setXRay(enabled);
    },
    onFocusCamera: (target) => {
      sceneManager.focusOn(target);
    },
    onToggleAutoOrbit: (enabled) => {
      sceneManager.setAutoOrbit(enabled);
    },
    onExportPng: async () => {
      await exportWandPng(sceneManager, currentLore.title);
    },
    onExportGlb: async () => {
      await exportWandGlb(sceneManager, currentLore.title);
    },
    onExportObj: () => {
      exportWandObj(sceneManager, currentLore.title);
    },
    getPrintPreview: (options) => {
      return getWandPrintPreview(sceneManager, currentConfig, options);
    },
    onExport3mf: (options) => {
      const assembly = exportWand3mf(sceneManager, currentConfig, currentLore.title, options);
      return assembly.sections.length;
    },
    onExportStlSections: (options) => {
      const assembly = exportWandStlSections(
        sceneManager,
        currentConfig,
        currentLore.title,
        options,
      );
      return assembly.sections.length;
    },
    onExportStlFull: (options) => {
      exportWandStlFull(sceneManager, currentConfig, currentLore.title, options);
    },
    onCopyShareUrl: async () => {
      await copyToClipboard(buildShareUrl(currentConfig));
    },
    onCopyWandCode: async () => {
      await copyToClipboard(encodeWandCode(currentConfig));
    },
  });

  ui.updateLore(currentLore);
  ui.setLoading(true, 'Kindling the Atelier', 'Awakening 3D Spellcraft Forge…', 'boot');

  const backendName = await sceneManager.init(currentConfig);
  ui.setBackendBadge(backendName);
  await sceneManager.waitForNextRenderedFrame();
  sceneManager.markConfigWarmed(currentConfig);
  ui.setLoading(false);
}

bootstrap().catch((err) => {
  console.error('Arcane Wandwright initialization failed:', err);
});
