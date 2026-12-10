import { MATERIAL_BY_ID, MATERIALS_CATALOG } from '../data/materialsCatalog';
import { getCoreVariant, PARTS_BY_CATEGORY } from '../data/partsCatalog';
import type { RendererBackendName } from '../engine/SceneManager';
import {
  createDefaultMorphs,
  MORPH_SPECS_BY_CATEGORY,
  normalizeMorphs,
} from '../geometry/morphBuilder';
import { decodeWandCode, encodeWandCode } from '../lore/wandLoreGenerator';
import type {
  CameraFocusTarget,
  HandleGroup,
  JointGroup,
  MaterialCategory,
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
  onToggleXRay: (enabled: boolean) => void;
  onFocusCamera: (target: CameraFocusTarget) => void;
  onToggleAutoOrbit: (enabled: boolean) => void;
  onExportPng: () => Promise<void>;
  onExportGlb: () => Promise<void>;
  onExportObj: () => void;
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
  private matFiltersEl!: HTMLElement;
  private materialsGridEl!: HTMLElement;
  private matDetailName!: HTMLElement;
  private matDetailCat!: HTMLElement;
  private matDetailNote!: HTMLElement;
  private applyAllBtn!: HTMLButtonElement;
  private partHeadingMeta!: HTMLElement;

  private cameraBarEl!: HTMLElement;
  private modalBackdrop!: HTMLElement;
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

          <section>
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
              <button type="button" class="apply-all-btn" id="apply-all-btn">
                Apply this material to all 4 outer shell parts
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
    this.matFiltersEl = this.root.querySelector('#mat-filters')!;
    this.materialsGridEl = this.root.querySelector('#materials-grid')!;
    this.matDetailName = this.root.querySelector('#mat-detail-name')!;
    this.matDetailCat = this.root.querySelector('#mat-detail-cat')!;
    this.matDetailNote = this.root.querySelector('#mat-detail-note')!;
    this.applyAllBtn = this.root.querySelector('#apply-all-btn')!;
    this.partHeadingMeta = this.root.querySelector('#part-heading-meta')!;

    this.cameraBarEl = this.root.querySelector('#camera-bar')!;
    this.modalBackdrop = this.root.querySelector('#export-modal')!;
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
      const matId = this.config[this.activePart].materialId;
      this.config.pommel.materialId = matId;
      this.config.handle.materialId = matId;
      this.config.joint.materialId = matId;
      this.config.tip.materialId = matId;
      this.emitConfigChange();
      const mat = MATERIAL_BY_ID[matId];
      this.showToast(`Applied ${mat.name} to all outer shell parts`);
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
      this.modalBackdrop.classList.remove('is-hidden');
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
        this.summonFeedback.textContent = 'Invalid wand code format. Expected AW1 or AW2-P..-H..-J..-T..-C..';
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
      },
      handle: {
        variantId: pick(PARTS_BY_CATEGORY.handle).id,
        materialId: shellMatA.id,
        morphs: randMorphs('handle'),
      },
      joint: {
        variantId: pick(PARTS_BY_CATEGORY.joint).id,
        materialId: shellMatB.id,
        morphs: randMorphs('joint'),
      },
      tip: {
        variantId: pick(PARTS_BY_CATEGORY.tip).id,
        materialId: shellMatA.id,
        morphs: randMorphs('tip'),
      },
      core: {
        variantId: pick(PARTS_BY_CATEGORY.core).id,
        materialId: coreMat.id,
        morphs: randMorphs('core'),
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

  private syncCoreTheme(): void {
    const core = getCoreVariant(this.config.core.variantId);
    document.documentElement.style.setProperty('--core-glow', core.primaryColor);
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
      dot.style.background = mat.swatchGradient;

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
        this.emitConfigChange();
      });
      this.variantsGridEl.appendChild(card);
    }
    this.variantsGridEl.scrollTop = prevScrollTop;

    // 2.5 Sculpt & Proportions morph sliders
    this.renderMorphSliders();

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
        this.config[this.activePart].materialId = mat.id;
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
    this.applyAllBtn.style.display = this.activePart === 'core' ? 'none' : 'block';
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
