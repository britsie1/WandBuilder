import { MATERIAL_BY_ID, MATERIALS_CATALOG } from '../data/materialsCatalog';
import { getCoreVariant, PARTS_BY_CATEGORY } from '../data/partsCatalog';
import type { RendererBackendName } from '../engine/SceneManager';
import {
  DEFAULT_PRINT_OPTIONS,
  type PrintExportOptions,
  type PrintPreviewSummary,
  type PrintScalePreset,
} from '../export/printExporter';
import {
  createDefaultMorphs,
  MORPH_SPECS_BY_CATEGORY,
  normalizeMorphs,
} from '../geometry/morphBuilder';
import { decodeWandCode, encodeWandCode } from '../lore/wandLoreGenerator';
import {
  normalizeGlowBrightness,
  normalizeMaterialBrightness,
  resolveCoreColors,
} from '../materials/materialFactory';
import type {
  CameraFocusTarget,
  HandleGroup,
  JointGroup,
  MaterialCategory,
  OuterPartCategory,
  PartCategory,
  PartMorphValues,
  PommelGroup,
  TipGroup,
  WandConfig,
  WandLoreReport,
} from '../types/wand';

export interface WorkshopUICallbacks {
  onConfigChange: (config: WandConfig) => void;
  onMorphChange: (config: WandConfig) => void;
  onAppearanceChange: (config: WandConfig) => void;
  onToggleXRay: (enabled: boolean) => void;
  onFocusCamera: (target: CameraFocusTarget) => void;
  onToggleAutoOrbit: (enabled: boolean) => void;
  onExportPng: () => Promise<void>;
  onExportGlb: () => Promise<void>;
  onExportObj: () => void;
  getPrintPreview: (options: PrintExportOptions) => PrintPreviewSummary;
  onExport3mf: (options: PrintExportOptions) => number;
  onExportStlSections: (options: PrintExportOptions) => number;
  onExportStlFull: (options: PrintExportOptions) => void;
  onCopyShareUrl: () => Promise<void>;
  onCopyWandCode: () => Promise<void>;
}

const PART_TABS: Array<{ id: PartCategory; label: string }> = [
  { id: 'pommel', label: 'Pommel' },
  { id: 'handle', label: 'Handle' },
  { id: 'joint', label: 'Joint' },
  { id: 'tip', label: 'Tip' },
  { id: 'core', label: 'Core' },
];

const MAT_FILTERS: Array<{ id: MaterialCategory | 'all'; label: string }> = [
  { id: 'all', label: 'All (24)' },
  { id: 'wood', label: 'Woods' },
  { id: 'metal', label: 'Metals' },
  { id: 'stone', label: 'Stone' },
  { id: 'arcane', label: 'Arcane' },
];

const POMMEL_FILTERS: Array<{ id: PommelGroup | 'all'; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'classic', label: 'Classic' },
  { id: 'animals', label: 'Animals' },
  { id: 'flora', label: 'Flora' },
  { id: 'insects', label: 'Insects' },
  { id: 'relics', label: 'Relics' },
];

const HANDLE_FILTERS: Array<{ id: HandleGroup | 'all'; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'classic', label: 'Classic' },
  { id: 'crafted', label: 'Crafted' },
  { id: 'organic', label: 'Organic' },
  { id: 'arcane', label: 'Arcane' },
  { id: 'artifice', label: 'Artifice' },
];

const JOINT_FILTERS: Array<{ id: JointGroup | 'all'; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'classic', label: 'Classic' },
  { id: 'guards', label: 'Guards' },
  { id: 'nature', label: 'Nature' },
  { id: 'arcane', label: 'Arcane' },
  { id: 'artifice', label: 'Artifice' },
];

const TIP_FILTERS: Array<{ id: TipGroup | 'all'; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'classic', label: 'Classic' },
  { id: 'blades', label: 'Blades' },
  { id: 'nature', label: 'Nature' },
  { id: 'arcane', label: 'Arcane' },
  { id: 'artifice', label: 'Artifice' },
];

const CAMERA_TARGETS: Array<{ id: CameraFocusTarget; label: string }> = [
  { id: 'full', label: 'Full' },
  { id: 'pommel', label: 'Pommel' },
  { id: 'handle', label: 'Handle' },
  { id: 'joint', label: 'Joint' },
  { id: 'tip', label: 'Tip' },
];

const CORE_GLOW_PRESETS: Array<{ label: string; hex: string }> = [
  { label: 'Phoenix Ember', hex: '#ff7b29' },
  { label: 'Dragon Crimson', hex: '#ff2b2b' },
  { label: 'Unicorn Silver', hex: '#b6ebff' },
  { label: 'Starlight Gold', hex: '#ffdf78' },
  { label: 'Storm Sapphire', hex: '#4fb8ff' },
  { label: 'Basilisk Emerald', hex: '#38e878' },
  { label: 'Thestral Violet', hex: '#946bff' },
  { label: 'Dryad Rose', hex: '#ff8da1' },
];

export class WorkshopUI {
  private root: HTMLElement;
  private callbacks: WorkshopUICallbacks;
  private config: WandConfig;

  private activePart: PartCategory = 'handle';
  private activePommelFilter: PommelGroup | 'all' = 'all';
  private activeHandleFilter: HandleGroup | 'all' = 'all';
  private activeJointFilter: JointGroup | 'all' = 'all';
  private activeTipFilter: TipGroup | 'all' = 'all';
  private activeMatFilter: MaterialCategory | 'all' = 'all';
  private xrayEnabled = false;
  private autoOrbitEnabled = true;
  private activeFocus: CameraFocusTarget = 'full';
  private loreCollapsed = false;

  // Key DOM refs
  private backendPill!: HTMLElement;
  private backendLabel!: HTMLElement;
  private xrayBtn!: HTMLButtonElement;
  private autoOrbitBtn!: HTMLButtonElement;
  private grimoirePanel!: HTMLElement;
  private grimoireTitle!: HTMLElement;
  private specLength!: HTMLElement;
  private specFlex!: HTMLElement;
  private specBalance!: HTMLElement;
  private specAffinity!: HTMLElement;
  private loreCopy!: HTMLElement;

  private partTabsEl!: HTMLElement;
  private variantFiltersEl!: HTMLElement;
  private variantsGridEl!: HTMLElement;
  private morphSlidersEl!: HTMLElement;
  private resetMorphsBtn!: HTMLButtonElement;
  private partGlowSectionEl!: HTMLElement;
  private partGlowStatusEl!: HTMLElement;
  private partGlowToggleBtn!: HTMLButtonElement;
  private coreGlowSectionEl!: HTMLElement;
  private resetCoreGlowBtn!: HTMLButtonElement;
  private coreGlowColorInput!: HTMLInputElement;
  private coreGlowColorReadout!: HTMLElement;
  private coreGlowPresetsEl!: HTMLElement;
  private coreGlowBrightnessInput!: HTMLInputElement;
  private coreGlowBrightnessReadout!: HTMLElement;
  private materialSectionEl!: HTMLElement;
  private matFiltersEl!: HTMLElement;
  private materialsGridEl!: HTMLElement;
  private matDetailName!: HTMLElement;
  private matDetailCat!: HTMLElement;
  private matDetailNote!: HTMLElement;
  private matBrightnessInput!: HTMLInputElement;
  private matBrightnessReadout!: HTMLElement;
  private resetMatBrightnessBtn!: HTMLButtonElement;
  private applyAllBtn!: HTMLButtonElement;
  private partHeadingMeta!: HTMLElement;
  private lastLoreKey = '';

  private cameraBarEl!: HTMLElement;
  private modalBackdrop!: HTMLElement;
  private printOptions: PrintExportOptions = { ...DEFAULT_PRINT_OPTIONS };
  private printSpecPill!: HTMLElement;
  private printPartsReadout!: HTMLElement;
  private printSeparateAccentsInput!: HTMLInputElement;
  private printIncludeCoreInput!: HTMLInputElement;
  private liveCodeInput!: HTMLInputElement;
  private summonInput!: HTMLInputElement;
  private summonFeedback!: HTMLElement;
  private toastEl!: HTMLElement;
  private toastTimeout: number | null = null;
  private forgeLoaderEl!: HTMLElement;
  private forgeLoaderTitle!: HTMLElement;
  private forgeLoaderSub!: HTMLElement;

  constructor(root: HTMLElement, initialConfig: WandConfig, callbacks: WorkshopUICallbacks) {
    this.root = root;
    this.config = structuredClone(initialConfig);
    this.callbacks = callbacks;

    this.buildShell();
    this.renderForgePanel();
    this.syncCoreTheme();
    this.bindGlobalShortcuts();
  }

  private buildShell(): void {
    this.root.innerHTML = `
      <header class="top-bar">
        <div class="brand-crest interactive">
          <svg class="brand-emblem" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6">
            <path d="M4 20L18 6" stroke-linecap="round"/>
            <path d="M18 3v6M15 6h6M19.5 4.5l-3 3M16.5 4.5l3 3" stroke-linecap="round"/>
            <circle cx="8" cy="16" r="1.4" fill="currentColor"/>
          </svg>
          <div>
            <h1 class="brand-title">Arcane Wandwright</h1>
            <div class="brand-subtitle">Bespoke 3D Spellcraft Atelier</div>
          </div>
          <span class="backend-pill" id="backend-pill">
            <span class="backend-dot"></span>
            <span id="backend-label">Initializing…</span>
          </span>
        </div>

        <div class="top-actions interactive">
          <button type="button" class="arcane-btn" id="xray-btn" title="Reveal the animated 3D core inside the wand (Shortcut: X)">
            <span>✦ Arcane X-Ray</span>
            <span class="kbd-hint">X</span>
          </button>
          <button type="button" class="arcane-btn" id="randomize-btn" title="Forge a random enchanted combination (Shortcut: R)">
            <span>🎲 Randomize</span>
            <span class="kbd-hint">R</span>
          </button>
          <button type="button" class="arcane-btn is-primary" id="open-export-btn">
            <span>⤓ Export &amp; Share</span>
          </button>
        </div>
      </header>

      <aside class="grimoire-panel interactive" id="grimoire-panel">
        <div class="grimoire-header" id="grimoire-header">
          <div>
            <div class="grimoire-eyebrow">Wandwright's Grimoire</div>
            <h2 class="grimoire-title" id="grimoire-title">Loading…</h2>
          </div>
          <button type="button" class="grimoire-collapse-btn" id="grimoire-toggle" aria-label="Toggle Grimoire Lore">▾</button>
        </div>
        <div class="grimoire-body">
          <div class="spec-grid">
            <div class="spec-pill">
              <div class="spec-label">Length</div>
              <div class="spec-value" id="spec-length">—</div>
            </div>
            <div class="spec-pill">
              <div class="spec-label">Flexibility</div>
              <div class="spec-value" id="spec-flex">—</div>
            </div>
            <div class="spec-pill">
              <div class="spec-label">Balance</div>
              <div class="spec-value" id="spec-balance">—</div>
            </div>
            <div class="spec-pill">
              <div class="spec-label">Affinity</div>
              <div class="spec-value" id="spec-affinity">—</div>
            </div>
          </div>
          <div class="lore-copy" id="lore-copy"></div>
        </div>
      </aside>

      <div class="orbit-hint">Drag to orbit · Scroll to zoom · Right-drag to pan</div>
      <nav class="camera-bar interactive" id="camera-bar" aria-label="Camera Focus Controls"></nav>

      <aside class="forge-panel interactive" aria-label="Wand Forge Inspector">
        <div class="part-tabs" id="part-tabs" role="tablist"></div>
        <div class="forge-scroll">
          <section>
            <div class="section-heading">
              <h3 class="section-title" id="part-heading-title">Handle Variants</h3>
              <span class="section-meta" id="part-heading-meta">12 Designs</span>
            </div>
            <div class="variant-filters" id="variant-filters"></div>
            <div class="variants-grid" id="variants-grid"></div>
          </section>

          <section class="morph-section">
            <div class="section-heading">
              <h3 class="section-title">Sculpt &amp; Proportions</h3>
              <button type="button" class="morph-reset-btn" id="reset-morphs-btn">Reset Part</button>
            </div>
            <div class="morph-sliders" id="morph-sliders"></div>
          </section>

          <section class="part-glow-section" id="part-glow-section">
            <div class="part-glow-row">
              <div>
                <h3 class="section-title">Glowing Accents</h3>
                <div class="part-glow-status" id="part-glow-status">Core Glow</div>
              </div>
              <button
                type="button"
                class="glow-switch"
                id="part-glow-toggle"
                role="switch"
                aria-checked="true"
                aria-label="Toggle glowing accents for this part"
              >
                <span class="glow-switch-thumb"></span>
              </button>
            </div>
          </section>

          <section class="core-glow-section" id="core-glow-section">
            <div class="section-heading">
              <h3 class="section-title">Core Glow &amp; Radiance</h3>
              <button type="button" class="morph-reset-btn" id="reset-core-glow-btn">Reset Glow</button>
            </div>
            <div class="color-picker-row">
              <label class="morph-label" for="core-glow-color">Wand Glow Color</label>
              <div class="color-input-wrap">
                <span class="morph-value" id="core-glow-color-readout">#FF7B29 · Default</span>
                <input type="color" id="core-glow-color" class="arcane-color-input" value="#ff7b29" />
              </div>
            </div>
            <div class="color-presets-row" id="core-glow-presets"></div>
            <div class="morph-row">
              <div class="morph-row-head">
                <label class="morph-label" for="core-glow-brightness">Glow Brightness</label>
                <span class="morph-value" id="core-glow-brightness-readout">100%</span>
              </div>
              <input
                id="core-glow-brightness"
                type="range"
                class="morph-range"
                min="0"
                max="200"
                step="5"
                value="100"
              />
              <div class="morph-poles"><span>Off</span><span>Blazing</span></div>
            </div>
          </section>

          <section id="material-section">
            <div class="section-heading">
              <h3 class="section-title">Material &amp; Finish</h3>
              <span class="section-meta">24 Textures</span>
            </div>
            <div class="mat-filters" id="mat-filters"></div>
            <div class="materials-grid" id="materials-grid"></div>
            <div class="material-detail-box">
              <div class="material-detail-head">
                <span class="material-detail-name" id="mat-detail-name">—</span>
                <span class="material-detail-cat" id="mat-detail-cat">—</span>
              </div>
              <p class="material-detail-note" id="mat-detail-note">—</p>
              <div class="mat-brightness-box">
                <div class="morph-row-head">
                  <label class="morph-label" for="mat-brightness-range">Material Brightness</label>
                  <div class="mat-brightness-actions">
                    <span class="morph-value" id="mat-brightness-readout">0%</span>
                    <button type="button" class="morph-reset-btn" id="reset-mat-brightness-btn">Reset</button>
                  </div>
                </div>
                <input
                  id="mat-brightness-range"
                  type="range"
                  class="morph-range"
                  min="-100"
                  max="100"
                  step="5"
                  value="0"
                />
                <div class="morph-poles"><span>Darker</span><span>Brighter</span></div>
              </div>
              <button type="button" class="apply-all-btn" id="apply-all-btn">
                Apply material &amp; brightness to all 4 outer shell parts
              </button>
            </div>
          </section>
        </div>
      </aside>

      <div class="modal-backdrop is-hidden interactive" id="export-modal">
        <div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="export-modal-title">
          <div class="modal-head">
            <h2 class="modal-title" id="export-modal-title">Export &amp; Share Wand</h2>
            <button type="button" class="modal-close" id="close-export-btn" aria-label="Close">×</button>
          </div>

          <div class="export-group">
            <div class="export-section-head">
              <span class="share-label">3D Printing · Printer-Ready</span>
              <span class="print-spec-pill" id="print-spec-pill">— mm · Z-up</span>
            </div>
            <div class="print-parts-readout" id="print-parts-readout">Parts: —</div>

            <div class="print-controls-box">
              <div class="print-scale-row" role="group" aria-label="3D Print Scale">
                <button type="button" class="print-scale-btn is-active" data-print-scale="full">
                  Full Size (100%)
                </button>
                <button type="button" class="print-scale-btn" data-print-scale="bed-220">
                  220 mm Bed
                </button>
                <button type="button" class="print-scale-btn" data-print-scale="mini">
                  Mini (50%)
                </button>
              </div>
              <div class="print-toggles-row">
                <label class="print-toggle-label">
                  <input type="checkbox" id="print-separate-accents" checked />
                  <span>Separate glowing accents</span>
                </label>
                <label class="print-toggle-label">
                  <input type="checkbox" id="print-include-core" />
                  <span>Include internal core</span>
                </label>
              </div>
            </div>

            <div class="export-actions-grid">
              <button type="button" class="export-tile is-featured" id="btn-export-3mf">
                <strong>Multi-Color (.3mf)</strong>
                <small>Named parts + colors</small>
              </button>
              <button type="button" class="export-tile is-featured" id="btn-export-stl-zip">
                <strong>STL by Section (.zip)</strong>
                <small>1 STL per part · Aligned</small>
              </button>
              <button type="button" class="export-tile" id="btn-export-stl-full">
                <strong>Full Wand (.stl)</strong>
                <small>Single binary STL · mm</small>
              </button>
            </div>
          </div>

          <div class="export-group">
            <div class="export-section-head">
              <span class="share-label">Snapshot &amp; 3D Assets</span>
            </div>
            <div class="export-actions-grid">
              <button type="button" class="export-tile" id="btn-export-png">
                <strong>PNG Snapshot</strong>
                <small>High-res workshop view</small>
              </button>
              <button type="button" class="export-tile" id="btn-export-glb">
                <strong>3D Model (.glb)</strong>
                <small>PBR textures included</small>
              </button>
              <button type="button" class="export-tile" id="btn-export-obj">
                <strong>3D Mesh (.obj)</strong>
                <small>Universal geometry</small>
              </button>
            </div>
          </div>

          <div class="share-block">
            <label class="share-label" for="live-wand-code">Your Wand Code</label>
            <div class="code-row">
              <input id="live-wand-code" class="code-input" type="text" readonly />
              <button type="button" class="arcane-btn" id="btn-copy-code">Copy Code</button>
              <button type="button" class="arcane-btn is-primary" id="btn-copy-link">Copy Link</button>
            </div>
          </div>

          <div class="share-block">
            <label class="share-label" for="summon-code-input">Summon from Wand Code</label>
            <div class="code-row">
              <input
                id="summon-code-input"
                class="code-input"
                type="text"
                placeholder="AW1-P01M09-H01M03-J06M09-T02M03-C01M20"
              />
              <button type="button" class="arcane-btn" id="btn-summon-code">Summon</button>
            </div>
            <div class="summon-feedback" id="summon-feedback"></div>
          </div>
        </div>
      </div>

      <div class="forge-loader is-visible is-boot" id="forge-loader" role="status" aria-live="polite">
        <svg class="forge-sigil" viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <g class="sigil-ring-outer">
            <circle cx="32" cy="32" r="27" stroke="currentColor" stroke-width="1.3" stroke-dasharray="4 4" opacity="0.85" />
            <circle cx="32" cy="5" r="1.8" fill="currentColor" />
            <circle cx="32" cy="59" r="1.8" fill="currentColor" />
            <circle cx="5" cy="32" r="1.8" fill="currentColor" />
            <circle cx="59" cy="32" r="1.8" fill="currentColor" />
          </g>
          <g class="sigil-ring-inner">
            <polygon points="32,12 52,32 32,52 12,32" stroke="currentColor" stroke-width="1.25" opacity="0.78" />
            <polygon points="32,16 48,32 32,48 16,32" stroke="currentColor" stroke-width="1" opacity="0.55" transform="rotate(45 32 32)" />
          </g>
          <circle class="sigil-core" cx="32" cy="32" r="5" />
        </svg>
        <div class="forge-loader-copy">
          <div class="forge-loader-title" id="forge-loader-title">Kindling the Atelier</div>
          <div class="forge-loader-sub" id="forge-loader-sub">Awakening 3D Spellcraft Forge…</div>
        </div>
      </div>

      <div class="toast" id="toast" role="status" aria-live="polite"></div>
    `;

    this.backendPill = this.root.querySelector('#backend-pill')!;
    this.backendLabel = this.root.querySelector('#backend-label')!;
    this.xrayBtn = this.root.querySelector('#xray-btn')!;
    this.grimoirePanel = this.root.querySelector('#grimoire-panel')!;
    this.grimoireTitle = this.root.querySelector('#grimoire-title')!;
    this.specLength = this.root.querySelector('#spec-length')!;
    this.specFlex = this.root.querySelector('#spec-flex')!;
    this.specBalance = this.root.querySelector('#spec-balance')!;
    this.specAffinity = this.root.querySelector('#spec-affinity')!;
    this.loreCopy = this.root.querySelector('#lore-copy')!;

    this.partTabsEl = this.root.querySelector('#part-tabs')!;
    this.variantFiltersEl = this.root.querySelector('#variant-filters')!;
    this.variantsGridEl = this.root.querySelector('#variants-grid')!;
    this.morphSlidersEl = this.root.querySelector('#morph-sliders')!;
    this.resetMorphsBtn = this.root.querySelector('#reset-morphs-btn')!;
    this.partGlowSectionEl = this.root.querySelector('#part-glow-section')!;
    this.partGlowStatusEl = this.root.querySelector('#part-glow-status')!;
    this.partGlowToggleBtn = this.root.querySelector('#part-glow-toggle')!;
    this.coreGlowSectionEl = this.root.querySelector('#core-glow-section')!;
    this.resetCoreGlowBtn = this.root.querySelector('#reset-core-glow-btn')!;
    this.coreGlowColorInput = this.root.querySelector('#core-glow-color')!;
    this.coreGlowColorReadout = this.root.querySelector('#core-glow-color-readout')!;
    this.coreGlowPresetsEl = this.root.querySelector('#core-glow-presets')!;
    this.coreGlowBrightnessInput = this.root.querySelector('#core-glow-brightness')!;
    this.coreGlowBrightnessReadout = this.root.querySelector('#core-glow-brightness-readout')!;
    this.materialSectionEl = this.root.querySelector('#material-section')!;
    this.matFiltersEl = this.root.querySelector('#mat-filters')!;
    this.materialsGridEl = this.root.querySelector('#materials-grid')!;
    this.matDetailName = this.root.querySelector('#mat-detail-name')!;
    this.matDetailCat = this.root.querySelector('#mat-detail-cat')!;
    this.matDetailNote = this.root.querySelector('#mat-detail-note')!;
    this.matBrightnessInput = this.root.querySelector('#mat-brightness-range')!;
    this.matBrightnessReadout = this.root.querySelector('#mat-brightness-readout')!;
    this.resetMatBrightnessBtn = this.root.querySelector('#reset-mat-brightness-btn')!;
    this.applyAllBtn = this.root.querySelector('#apply-all-btn')!;
    this.partHeadingMeta = this.root.querySelector('#part-heading-meta')!;

    this.cameraBarEl = this.root.querySelector('#camera-bar')!;
    this.modalBackdrop = this.root.querySelector('#export-modal')!;
    this.printSpecPill = this.root.querySelector('#print-spec-pill')!;
    this.printPartsReadout = this.root.querySelector('#print-parts-readout')!;
    this.printSeparateAccentsInput = this.root.querySelector('#print-separate-accents')!;
    this.printIncludeCoreInput = this.root.querySelector('#print-include-core')!;
    this.liveCodeInput = this.root.querySelector('#live-wand-code')!;
    this.summonInput = this.root.querySelector('#summon-code-input')!;
    this.summonFeedback = this.root.querySelector('#summon-feedback')!;
    this.toastEl = this.root.querySelector('#toast')!;
    this.forgeLoaderEl = this.root.querySelector('#forge-loader')!;
    this.forgeLoaderTitle = this.root.querySelector('#forge-loader-title')!;
    this.forgeLoaderSub = this.root.querySelector('#forge-loader-sub')!;

    this.wireStaticEvents();
    this.renderCameraBar();
  }

  private wireStaticEvents(): void {
    this.xrayBtn.addEventListener('click', () => this.toggleXRay());

    this.root.querySelector('#randomize-btn')!.addEventListener('click', () => {
      this.randomizeWand();
    });

    this.root.querySelector('#grimoire-header')!.addEventListener('click', () => {
      this.loreCollapsed = !this.loreCollapsed;
      this.grimoirePanel.classList.toggle('is-collapsed', this.loreCollapsed);
      this.root.querySelector('#grimoire-toggle')!.textContent = this.loreCollapsed ? '▸' : '▾';
    });

    this.applyAllBtn.addEventListener('click', () => {
      if (this.activePart === 'core') return;
      const matId = this.config[this.activePart].materialId;
      const brightness = normalizeMaterialBrightness(this.config[this.activePart].materialBrightness);
      this.config.pommel.materialId = matId;
      this.config.pommel.materialBrightness = brightness;
      this.config.handle.materialId = matId;
      this.config.handle.materialBrightness = brightness;
      this.config.joint.materialId = matId;
      this.config.joint.materialBrightness = brightness;
      this.config.tip.materialId = matId;
      this.config.tip.materialBrightness = brightness;
      this.emitConfigChange();
      const mat = MATERIAL_BY_ID[matId];
      this.showToast(`Applied ${mat.name} & brightness to all 4 outer shell parts`);
    });

    this.partGlowToggleBtn.addEventListener('click', () => {
      if (this.activePart === 'core') return;
      const cat = this.activePart as OuterPartCategory;
      const nextEnabled = this.config[cat].glowEnabled === false;
      this.config[cat].glowEnabled = nextEnabled;
      this.syncPartGlowControls();
      this.callbacks.onAppearanceChange(structuredClone(this.config));
      const partLabel = PART_TABS.find((t) => t.id === cat)?.label ?? 'Part';
      const matName = MATERIAL_BY_ID[this.config[cat].materialId]?.name ?? 'part material';
      this.showToast(
        nextEnabled ? `${partLabel} glow enabled` : `${partLabel} glow off — using ${matName}`,
      );
    });

    this.coreGlowColorInput.addEventListener('input', () => {
      this.config.core.glowColor = this.coreGlowColorInput.value.toLowerCase();
      this.syncCoreTheme();
      this.syncCoreGlowControls();
      this.callbacks.onAppearanceChange(structuredClone(this.config));
    });

    this.coreGlowBrightnessInput.addEventListener('input', () => {
      this.config.core.glowBrightness = Number(this.coreGlowBrightnessInput.value) / 100;
      this.syncCoreTheme();
      this.syncCoreGlowControls();
      this.callbacks.onAppearanceChange(structuredClone(this.config));
    });

    this.resetCoreGlowBtn.addEventListener('click', () => {
      this.config.core.glowColor = null;
      this.config.core.glowBrightness = 1;
      this.syncCoreTheme();
      this.syncCoreGlowControls();
      this.callbacks.onAppearanceChange(structuredClone(this.config));
      this.showToast('Reset core glow to default');
    });

    this.matBrightnessInput.addEventListener('input', () => {
      if (this.activePart === 'core') return;
      this.config[this.activePart].materialBrightness = Number(this.matBrightnessInput.value) / 100;
      this.syncMaterialBrightnessControls();
      this.callbacks.onAppearanceChange(structuredClone(this.config));
    });

    this.resetMatBrightnessBtn.addEventListener('click', () => {
      if (this.activePart === 'core') return;
      this.config[this.activePart].materialBrightness = 0;
      this.syncMaterialBrightnessControls();
      this.callbacks.onAppearanceChange(structuredClone(this.config));
      this.showToast('Reset material brightness');
    });

    this.resetMorphsBtn.addEventListener('click', () => {
      const defaults = createDefaultMorphs(this.activePart);
      this.config[this.activePart].morphs = defaults;
      this.renderMorphSliders();
      this.callbacks.onMorphChange(structuredClone(this.config));
      const partLabel = PART_TABS.find((t) => t.id === this.activePart)?.label ?? 'Part';
      this.showToast(`Reset ${partLabel.toLowerCase()} proportions`);
    });

    // Export modal controls
    this.root.querySelector('#open-export-btn')!.addEventListener('click', () => {
      this.liveCodeInput.value = encodeWandCode(this.config);
      this.summonFeedback.textContent = '';
      this.refreshPrintPreview();
      this.modalBackdrop.classList.remove('is-hidden');
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-print-scale]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = btn.dataset.printScale as PrintScalePreset | undefined;
        if (!preset) return;
        this.printOptions.scalePreset = preset;
        this.root.querySelectorAll<HTMLButtonElement>('[data-print-scale]').forEach((b) => {
          b.classList.toggle('is-active', b === btn);
        });
        this.refreshPrintPreview();
      });
    });

    this.printSeparateAccentsInput.addEventListener('change', () => {
      this.printOptions.separateAccents = this.printSeparateAccentsInput.checked;
      this.refreshPrintPreview();
    });

    this.printIncludeCoreInput.addEventListener('change', () => {
      this.printOptions.includeCore = this.printIncludeCoreInput.checked;
      this.refreshPrintPreview();
    });

    this.root.querySelector('#btn-export-3mf')!.addEventListener('click', () => {
      const count = this.callbacks.onExport3mf({ ...this.printOptions });
      this.showToast(`Exported 3MF multi-color assembly (${count} parts)`);
    });
    this.root.querySelector('#btn-export-stl-zip')!.addEventListener('click', () => {
      const count = this.callbacks.onExportStlSections({ ...this.printOptions });
      this.showToast(`Exported STL breakdown ZIP (${count} section files)`);
    });
    this.root.querySelector('#btn-export-stl-full')!.addEventListener('click', () => {
      this.callbacks.onExportStlFull({ ...this.printOptions });
      this.showToast('Exported 3D-printer-ready .stl');
    });

    const closeModal = () => this.modalBackdrop.classList.add('is-hidden');
    this.root.querySelector('#close-export-btn')!.addEventListener('click', closeModal);
    this.modalBackdrop.addEventListener('click', (e) => {
      if (e.target === this.modalBackdrop) closeModal();
    });

    this.root.querySelector('#btn-export-png')!.addEventListener('click', async () => {
      await this.callbacks.onExportPng();
      this.showToast('Saved PNG workshop snapshot');
    });
    this.root.querySelector('#btn-export-glb')!.addEventListener('click', async () => {
      await this.callbacks.onExportGlb();
      this.showToast('Exported 3D .glb model');
    });
    this.root.querySelector('#btn-export-obj')!.addEventListener('click', () => {
      this.callbacks.onExportObj();
      this.showToast('Exported 3D .obj mesh');
    });
    this.root.querySelector('#btn-copy-code')!.addEventListener('click', async () => {
      await this.callbacks.onCopyWandCode();
      this.showToast('Copied wand code to clipboard');
    });
    this.root.querySelector('#btn-copy-link')!.addEventListener('click', async () => {
      await this.callbacks.onCopyShareUrl();
      this.showToast('Copied shareable wand link');
    });
    this.root.querySelector('#btn-summon-code')!.addEventListener('click', () => {
      const parsed = decodeWandCode(this.summonInput.value);
      if (!parsed) {
        this.summonFeedback.textContent =
          'Invalid wand code format. Expected AW1, AW2, or AW3-P..-H..-J..-T..-C..';
        return;
      }
      this.config = parsed;
      this.activePommelFilter = 'all';
      this.activeHandleFilter = 'all';
      this.activeJointFilter = 'all';
      this.activeTipFilter = 'all';
      this.emitConfigChange();
      this.liveCodeInput.value = encodeWandCode(this.config);
      this.summonFeedback.textContent = '';
      closeModal();
      this.showToast('Summoned wand from code');
    });
  }

  private bindGlobalShortcuts(): void {
    window.addEventListener('keydown', (e) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        if (e.key === 'Escape') this.modalBackdrop.classList.add('is-hidden');
        return;
      }
      if (e.key === 'x' || e.key === 'X') {
        this.toggleXRay();
      } else if (e.key === 'r' || e.key === 'R') {
        this.randomizeWand();
      } else if (e.key === 'Escape') {
        this.modalBackdrop.classList.add('is-hidden');
      }
    });
  }

  private toggleXRay(): void {
    this.xrayEnabled = !this.xrayEnabled;
    this.xrayBtn.classList.toggle('is-active', this.xrayEnabled);
    this.callbacks.onToggleXRay(this.xrayEnabled);
    this.showToast(this.xrayEnabled ? 'Arcane X-Ray revealed internal core' : 'Arcane X-Ray off');
  }

  public randomizeWand(): void {
    const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
    const randMorphs = (cat: PartCategory): PartMorphValues => {
      const out: PartMorphValues = {};
      for (const spec of MORPH_SPECS_BY_CATEGORY[cat]) {
        // Tasteful [-0.65, +0.65] random sculpting in 0.05 increments
        out[spec.id] = Math.round((Math.random() * 1.3 - 0.65) * 20) / 20;
      }
      return out;
    };
    const shellMatA = pick(MATERIALS_CATALOG);
    const shellMatB = pick(MATERIALS_CATALOG);
    const coreMat = pick(MATERIALS_CATALOG);

    this.config = {
      pommel: {
        variantId: pick(PARTS_BY_CATEGORY.pommel).id,
        materialId: shellMatB.id,
        morphs: randMorphs('pommel'),
        glowEnabled: true,
        materialBrightness: 0,
      },
      handle: {
        variantId: pick(PARTS_BY_CATEGORY.handle).id,
        materialId: shellMatA.id,
        morphs: randMorphs('handle'),
        glowEnabled: true,
        materialBrightness: 0,
      },
      joint: {
        variantId: pick(PARTS_BY_CATEGORY.joint).id,
        materialId: shellMatB.id,
        morphs: randMorphs('joint'),
        glowEnabled: true,
        materialBrightness: 0,
      },
      tip: {
        variantId: pick(PARTS_BY_CATEGORY.tip).id,
        materialId: shellMatA.id,
        morphs: randMorphs('tip'),
        glowEnabled: true,
        materialBrightness: 0,
      },
      core: {
        variantId: pick(PARTS_BY_CATEGORY.core).id,
        materialId: coreMat.id,
        morphs: randMorphs('core'),
        glowColor: null,
        glowBrightness: 1,
      },
    };
    this.activePommelFilter = 'all';
    this.activeHandleFilter = 'all';
    this.activeJointFilter = 'all';
    this.activeTipFilter = 'all';
    this.emitConfigChange();
    this.showToast('Forged a random enchanted wand');
  }

  public setBackendBadge(backend: RendererBackendName): void {
    this.backendLabel.textContent = backend;
    this.backendPill.classList.toggle('is-fallback', backend !== 'WebGPU');
  }

  public updateLore(lore: WandLoreReport): void {
    this.grimoireTitle.textContent = lore.title;
    this.specLength.textContent = lore.lengthDisplay;
    this.specFlex.textContent = lore.flexibilityDisplay;
    this.specBalance.textContent = lore.balanceDisplay;
    this.specAffinity.textContent = lore.affinityDisplay;
    this.liveCodeInput.value = lore.code;

    const nextLoreKey = `${lore.title}|${lore.paragraphs.join('|')}`;
    if (nextLoreKey !== this.lastLoreKey) {
      this.lastLoreKey = nextLoreKey;
      this.loreCopy.innerHTML = '';
      for (const para of lore.paragraphs) {
        const p = document.createElement('p');
        p.textContent = para;
        this.loreCopy.appendChild(p);
      }
      this.loreCopy.classList.remove('lore-shimmer');
      void this.loreCopy.offsetWidth;
      this.loreCopy.classList.add('lore-shimmer');
    }
  }

  private syncCoreTheme(): void {
    const core = getCoreVariant(this.config.core.variantId);
    const resolved = resolveCoreColors(core, this.config.core.glowColor);
    document.documentElement.style.setProperty('--core-glow', resolved.primaryHex);

    const coreDot = this.partTabsEl?.querySelector('[data-part-dot="core"]') as HTMLElement | null;
    if (coreDot) {
      const gb = normalizeGlowBrightness(this.config.core.glowBrightness);
      coreDot.style.background = `radial-gradient(circle at 35% 35%, ${resolved.secondaryHex} 0%, ${resolved.primaryHex} 72%)`;
      coreDot.style.boxShadow =
        gb > 0.05 ? `0 0 ${Math.round(4 + gb * 5)}px ${resolved.primaryHex}` : 'none';
      coreDot.style.opacity = gb <= 0.01 ? '0.4' : '1';
    }
  }

  private refreshPrintPreview(): void {
    const summary = this.callbacks.getPrintPreview({ ...this.printOptions });
    const { x, y, z } = summary.dimensionsMm;
    this.printSpecPill.textContent = `${x} × ${y} × ${z} mm · Z-up`;
    this.printPartsReadout.textContent =
      summary.sectionLabels.length > 0
        ? `Parts (${summary.sectionLabels.length}): ${summary.sectionLabels.join(' · ')}`
        : 'Parts: None';
  }

  private emitConfigChange(): void {
    this.syncCoreTheme();
    this.renderForgePanel();
    this.callbacks.onConfigChange(structuredClone(this.config));
  }

  private renderCameraBar(): void {
    this.cameraBarEl.innerHTML = '';

    for (const cam of CAMERA_TARGETS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `cam-pill ${this.activeFocus === cam.id ? 'is-active' : ''}`;
      btn.textContent = cam.label;
      btn.addEventListener('click', () => {
        this.activeFocus = cam.id;
        this.renderCameraBar();
        this.callbacks.onFocusCamera(cam.id);
      });
      this.cameraBarEl.appendChild(btn);
    }

    const div = document.createElement('span');
    div.className = 'cam-divider';
    this.cameraBarEl.appendChild(div);

    this.autoOrbitBtn = document.createElement('button');
    this.autoOrbitBtn.type = 'button';
    this.autoOrbitBtn.className = `cam-pill ${this.autoOrbitEnabled ? 'is-active' : ''}`;
    this.autoOrbitBtn.textContent = '↻ Auto-Orbit';
    this.autoOrbitBtn.addEventListener('click', () => {
      this.autoOrbitEnabled = !this.autoOrbitEnabled;
      this.autoOrbitBtn.classList.toggle('is-active', this.autoOrbitEnabled);
      this.callbacks.onToggleAutoOrbit(this.autoOrbitEnabled);
    });
    this.cameraBarEl.appendChild(this.autoOrbitBtn);

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'cam-pill';
    resetBtn.textContent = 'Reset';
    resetBtn.addEventListener('click', () => {
      this.activeFocus = 'full';
      this.renderCameraBar();
      this.callbacks.onFocusCamera('full');
    });
    this.cameraBarEl.appendChild(resetBtn);
  }

  private renderForgePanel(): void {
    // 1. Part tabs
    this.partTabsEl.innerHTML = '';
    for (const tab of PART_TABS) {
      const sel = this.config[tab.id];
      const mat = MATERIAL_BY_ID[sel.materialId];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `part-tab ${this.activePart === tab.id ? 'is-active' : ''}`;
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', String(this.activePart === tab.id));

      const dot = document.createElement('span');
      dot.className = 'part-tab-dot';
      dot.dataset.partDot = tab.id;
      if (tab.id === 'core') {
        const core = getCoreVariant(this.config.core.variantId);
        const resolved = resolveCoreColors(core, this.config.core.glowColor);
        const gb = normalizeGlowBrightness(this.config.core.glowBrightness);
        dot.style.background = `radial-gradient(circle at 35% 35%, ${resolved.secondaryHex} 0%, ${resolved.primaryHex} 72%)`;
        dot.style.boxShadow =
          gb > 0.05 ? `0 0 ${Math.round(4 + gb * 5)}px ${resolved.primaryHex}` : 'none';
        dot.style.opacity = gb <= 0.01 ? '0.4' : '1';
      } else {
        dot.style.background = mat.swatchGradient;
      }

      const label = document.createElement('span');
      label.className = 'part-tab-name';
      label.textContent = tab.label;

      btn.append(dot, label);
      btn.addEventListener('click', () => {
        this.activePart = tab.id;
        this.variantsGridEl.scrollTop = 0;
        this.renderForgePanel();
      });
      this.partTabsEl.appendChild(btn);
    }

    // 2. Variants grid (filterable & scrollable)
    const prevScrollTop = this.variantsGridEl.scrollTop;
    const activeSelection = this.config[this.activePart];
    const variants = PARTS_BY_CATEGORY[this.activePart];
    const partLabel = PART_TABS.find((t) => t.id === this.activePart)?.label ?? 'Part';
    this.root.querySelector('#part-heading-title')!.textContent = `${partLabel} Variants`;

    this.variantFiltersEl.innerHTML = '';
    let displayedVariants = variants;
    if (this.activePart === 'pommel') {
      this.variantFiltersEl.style.display = 'flex';
      for (const f of POMMEL_FILTERS) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `mat-filter-btn ${this.activePommelFilter === f.id ? 'is-active' : ''}`;
        btn.textContent = f.id === 'all' ? `All (${variants.length})` : f.label;
        btn.addEventListener('click', () => {
          this.activePommelFilter = f.id;
          this.variantsGridEl.scrollTop = 0;
          this.renderForgePanel();
        });
        this.variantFiltersEl.appendChild(btn);
      }
      if (this.activePommelFilter !== 'all') {
        displayedVariants = variants.filter((v) => v.subCategory === this.activePommelFilter);
      }
    } else if (this.activePart === 'handle') {
      this.variantFiltersEl.style.display = 'flex';
      for (const f of HANDLE_FILTERS) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `mat-filter-btn ${this.activeHandleFilter === f.id ? 'is-active' : ''}`;
        btn.textContent = f.id === 'all' ? `All (${variants.length})` : f.label;
        btn.addEventListener('click', () => {
          this.activeHandleFilter = f.id;
          this.variantsGridEl.scrollTop = 0;
          this.renderForgePanel();
        });
        this.variantFiltersEl.appendChild(btn);
      }
      if (this.activeHandleFilter !== 'all') {
        displayedVariants = variants.filter((v) => v.subCategory === this.activeHandleFilter);
      }
    } else if (this.activePart === 'joint') {
      this.variantFiltersEl.style.display = 'flex';
      for (const f of JOINT_FILTERS) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `mat-filter-btn ${this.activeJointFilter === f.id ? 'is-active' : ''}`;
        btn.textContent = f.id === 'all' ? `All (${variants.length})` : f.label;
        btn.addEventListener('click', () => {
          this.activeJointFilter = f.id;
          this.variantsGridEl.scrollTop = 0;
          this.renderForgePanel();
        });
        this.variantFiltersEl.appendChild(btn);
      }
      if (this.activeJointFilter !== 'all') {
        displayedVariants = variants.filter((v) => v.subCategory === this.activeJointFilter);
      }
    } else if (this.activePart === 'tip') {
      this.variantFiltersEl.style.display = 'flex';
      for (const f of TIP_FILTERS) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `mat-filter-btn ${this.activeTipFilter === f.id ? 'is-active' : ''}`;
        btn.textContent = f.id === 'all' ? `All (${variants.length})` : f.label;
        btn.addEventListener('click', () => {
          this.activeTipFilter = f.id;
          this.variantsGridEl.scrollTop = 0;
          this.renderForgePanel();
        });
        this.variantFiltersEl.appendChild(btn);
      }
      if (this.activeTipFilter !== 'all') {
        displayedVariants = variants.filter((v) => v.subCategory === this.activeTipFilter);
      }
    } else {
      this.variantFiltersEl.style.display = 'none';
    }

    this.partHeadingMeta.textContent =
      displayedVariants.length === variants.length
        ? `${variants.length} Designs`
        : `${displayedVariants.length} of ${variants.length}`;

    this.variantsGridEl.innerHTML = '';
    for (const variant of displayedVariants) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `variant-card ${activeSelection.variantId === variant.id ? 'is-selected' : ''}`;
      card.innerHTML = `
        <svg class="variant-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
          ${variant.iconSvg}
        </svg>
        <span class="variant-name">${variant.name}</span>
      `;
      card.addEventListener('click', () => {
        this.config[this.activePart].variantId = variant.id;
        if (this.activePart === 'core') {
          this.config.core.glowColor = null;
        }
        this.emitConfigChange();
      });
      this.variantsGridEl.appendChild(card);
    }
    this.variantsGridEl.scrollTop = prevScrollTop;

    // 2.5 Sculpt & Proportions morph sliders
    this.renderMorphSliders();

    // 2.6 Part Glow toggle (outer parts) OR Core Glow & Radiance (core)
    const isCoreTab = this.activePart === 'core';
    this.partGlowSectionEl.style.display = isCoreTab ? 'none' : '';
    this.coreGlowSectionEl.style.display = isCoreTab ? '' : 'none';
    this.materialSectionEl.style.display = isCoreTab ? 'none' : '';

    if (isCoreTab) {
      this.syncCoreGlowControls();
      return;
    }

    this.syncPartGlowControls();

    // 3. Material filters
    this.matFiltersEl.innerHTML = '';
    for (const f of MAT_FILTERS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `mat-filter-btn ${this.activeMatFilter === f.id ? 'is-active' : ''}`;
      btn.textContent = f.label;
      btn.addEventListener('click', () => {
        this.activeMatFilter = f.id;
        this.renderForgePanel();
      });
      this.matFiltersEl.appendChild(btn);
    }

    // 4. Material swatches
    const filteredMats =
      this.activeMatFilter === 'all'
        ? MATERIALS_CATALOG
        : MATERIALS_CATALOG.filter((m) => m.category === this.activeMatFilter);

    this.materialsGridEl.innerHTML = '';
    for (const mat of filteredMats) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `material-swatch ${activeSelection.materialId === mat.id ? 'is-selected' : ''}`;
      btn.title = `${mat.name} (${mat.magicAffinity})`;

      const orb = document.createElement('span');
      orb.className = 'swatch-orb';
      orb.style.background = mat.swatchGradient;

      const label = document.createElement('span');
      label.className = 'swatch-label';
      label.textContent = mat.name.split(' ').slice(-1)[0];

      btn.append(orb, label);
      btn.addEventListener('click', () => {
        if (this.config[this.activePart].materialId !== mat.id) {
          this.config[this.activePart].materialId = mat.id;
          this.config[this.activePart].materialBrightness = 0;
        }
        this.emitConfigChange();
      });
      this.materialsGridEl.appendChild(btn);
    }

    // 5. Active material detail box
    const currentMat = MATERIAL_BY_ID[activeSelection.materialId];
    this.matDetailName.textContent = currentMat.name;
    this.matDetailCat.textContent = `${currentMat.category} · ${currentMat.magicAffinity}`;
    this.matDetailNote.textContent =
      currentMat.loreCraftNote.charAt(0).toUpperCase() + currentMat.loreCraftNote.slice(1) + '.';
    this.syncMaterialBrightnessControls();
    this.applyAllBtn.style.display = 'block';
  }

  private syncPartGlowControls(): void {
    if (this.activePart === 'core') return;
    const sel = this.config[this.activePart];
    const enabled = sel.glowEnabled !== false;
    const matName = MATERIAL_BY_ID[sel.materialId]?.name ?? 'Part Material';
    this.partGlowToggleBtn.setAttribute('aria-checked', String(enabled));
    this.partGlowToggleBtn.classList.toggle('is-on', enabled);
    this.partGlowStatusEl.textContent = enabled
      ? 'Core Glow'
      : `Matched to ${matName}`;
  }

  private syncCoreGlowControls(): void {
    const core = getCoreVariant(this.config.core.variantId);
    const resolved = resolveCoreColors(core, this.config.core.glowColor);
    const isCustomColor =
      typeof this.config.core.glowColor === 'string' &&
      /^#[0-9a-fA-F]{6}$/.test(this.config.core.glowColor);
    const brightness = normalizeGlowBrightness(this.config.core.glowBrightness);
    const pct = Math.round(brightness * 100);

    this.coreGlowColorInput.value = resolved.primaryHex;
    this.coreGlowColorReadout.textContent = `${resolved.primaryHex.toUpperCase()} · ${isCustomColor ? 'Custom' : 'Default'}`;
    this.coreGlowColorReadout.classList.toggle('is-nonzero', isCustomColor);

    this.coreGlowBrightnessInput.value = String(pct);
    this.coreGlowBrightnessReadout.textContent = `${pct}%`;
    this.coreGlowBrightnessReadout.classList.toggle('is-nonzero', pct !== 100);

    this.resetCoreGlowBtn.disabled = !isCustomColor && pct === 100;

    this.coreGlowPresetsEl.innerHTML = '';
    for (const preset of CORE_GLOW_PRESETS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `color-preset-dot ${resolved.primaryHex.toLowerCase() === preset.hex.toLowerCase() ? 'is-selected' : ''}`;
      btn.style.background = preset.hex;
      btn.title = `${preset.label} (${preset.hex.toUpperCase()})`;
      btn.setAttribute('aria-label', preset.label);
      btn.addEventListener('click', () => {
        this.config.core.glowColor = preset.hex;
        this.syncCoreTheme();
        this.syncCoreGlowControls();
        this.callbacks.onAppearanceChange(structuredClone(this.config));
      });
      this.coreGlowPresetsEl.appendChild(btn);
    }
  }

  private syncMaterialBrightnessControls(): void {
    if (this.activePart === 'core') return;
    const val = normalizeMaterialBrightness(this.config[this.activePart].materialBrightness);
    const pct = Math.round(val * 100);
    this.matBrightnessInput.value = String(pct);
    this.matBrightnessReadout.textContent = this.formatMorphPercent(val);
    this.matBrightnessReadout.classList.toggle('is-nonzero', pct !== 0);
    this.resetMatBrightnessBtn.disabled = pct === 0;
  }

  private formatMorphPercent(val: number): string {
    const pct = Math.round(val * 100);
    if (pct > 0) return `+${pct}%`;
    return `${pct}%`;
  }

  private syncResetMorphButton(): void {
    const morphs = normalizeMorphs(this.activePart, this.config[this.activePart].morphs);
    const hasCustom = Object.values(morphs).some((v) => Math.abs(v) > 0.001);
    this.resetMorphsBtn.disabled = !hasCustom;
  }

  private renderMorphSliders(): void {
    const cat = this.activePart;
    const specs = MORPH_SPECS_BY_CATEGORY[cat];
    const currentMorphs = normalizeMorphs(cat, this.config[cat].morphs);
    this.config[cat].morphs = currentMorphs;

    this.morphSlidersEl.innerHTML = '';
    for (const spec of specs) {
      const val = currentMorphs[spec.id] ?? 0;
      const pct = Math.round(val * 100);

      const row = document.createElement('div');
      row.className = 'morph-row';

      const head = document.createElement('div');
      head.className = 'morph-row-head';

      const label = document.createElement('label');
      label.className = 'morph-label';
      label.htmlFor = `morph-${cat}-${spec.id}`;
      label.textContent = spec.label;

      const readout = document.createElement('span');
      readout.className = `morph-value ${pct !== 0 ? 'is-nonzero' : ''}`;
      readout.textContent = this.formatMorphPercent(val);

      head.append(label, readout);

      const input = document.createElement('input');
      input.id = `morph-${cat}-${spec.id}`;
      input.type = 'range';
      input.className = 'morph-range';
      input.min = '-100';
      input.max = '100';
      input.step = '5';
      input.value = String(pct);

      input.addEventListener('input', () => {
        const nextVal = Number(input.value) / 100;
        this.config[cat].morphs[spec.id] = nextVal;
        const nextPct = Math.round(nextVal * 100);
        readout.textContent = this.formatMorphPercent(nextVal);
        readout.classList.toggle('is-nonzero', nextPct !== 0);
        this.syncResetMorphButton();
        this.callbacks.onMorphChange(structuredClone(this.config));
      });

      const poles = document.createElement('div');
      poles.className = 'morph-poles';
      poles.innerHTML = `<span>${spec.minLabel}</span><span>${spec.maxLabel}</span>`;

      row.append(head, input, poles);
      this.morphSlidersEl.appendChild(row);
    }

    this.syncResetMorphButton();
  }

  public setLoading(
    active: boolean,
    title?: string,
    subtitle?: string,
    mode: 'boot' | 'attune' = 'attune',
  ): void {
    if (title !== undefined) {
      this.forgeLoaderTitle.textContent = title;
    }
    if (subtitle !== undefined) {
      this.forgeLoaderSub.textContent = subtitle;
    }
    this.forgeLoaderEl.classList.toggle('is-boot', mode === 'boot');
    this.forgeLoaderEl.classList.toggle('is-attune', mode === 'attune');
    this.forgeLoaderEl.classList.toggle('is-visible', active);
  }

  public showToast(message: string): void {
    this.toastEl.textContent = message;
    this.toastEl.classList.add('is-visible');
    if (this.toastTimeout !== null) {
      window.clearTimeout(this.toastTimeout);
    }
    this.toastTimeout = window.setTimeout(() => {
      this.toastEl.classList.remove('is-visible');
    }, 2200);
  }
}
