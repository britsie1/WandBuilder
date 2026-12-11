import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { OBJExporter } from 'three/addons/exporters/OBJExporter.js';
import { BufferGeometry, Group, Mesh } from 'three/webgpu';
import type { SceneManager } from '../engine/SceneManager';
import { decodeWandCode, encodeWandCode } from '../lore/wandLoreGenerator';
import type { WandConfig } from '../types/wand';
import {
  buildFullWandStlBytes,
  buildPrintAssembly,
  buildSectionStlZipBytes,
  buildWand3mfBytes,
  computePrintPreview,
  DEFAULT_PRINT_OPTIONS,
  type PrintAssembly,
  type PrintExportOptions,
  type PrintPreviewSummary,
} from './printExporter';

export {
  DEFAULT_PRINT_OPTIONS,
  type PrintExportOptions,
  type PrintPreviewSummary,
};

export function slugifyTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

export function triggerFileDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function exportWandPng(sceneManager: SceneManager, title: string): Promise<boolean> {
  const blob = await sceneManager.capturePngBlob();
  if (!blob) return false;
  triggerFileDownload(blob, `${slugifyTitle(title)}.png`);
  return true;
}

export async function exportWandGlb(sceneManager: SceneManager, title: string): Promise<void> {
  const wasXRay = sceneManager.isXRayEnabled();
  if (wasXRay) {
    sceneManager.assembler.applyXRay(0);
  }
  try {
    sceneManager.assembler.wandBodyGroup.updateMatrixWorld(true);
    const exporter = new GLTFExporter();
    const result = await exporter.parseAsync(sceneManager.assembler.wandBodyGroup, {
      binary: true,
    });
    const blob =
      result instanceof ArrayBuffer
        ? new Blob([result], { type: 'model/gltf-binary' })
        : new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
    triggerFileDownload(blob, `${slugifyTitle(title)}.glb`);
  } finally {
    if (wasXRay) {
      sceneManager.assembler.applyXRay(1);
    }
  }
}

function createBakedMorphClone(source: Group): { clone: Group; dispose: () => void } {
  const clone = source.clone(true);
  const tempGeoms: BufferGeometry[] = [];

  clone.traverse((node) => {
    const mesh = node as Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const origGeom = mesh.geometry;
    const influences = mesh.morphTargetInfluences;
    const posTargets = origGeom.morphAttributes?.position;

    if (!influences || !posTargets || posTargets.length === 0) return;

    const baked = origGeom.clone();
    tempGeoms.push(baked);
    const posAttr = baked.getAttribute('position');
    const isRelative = Boolean(baked.morphTargetsRelative);

    for (let i = 0; i < posAttr.count; i++) {
      let x = posAttr.getX(i);
      let y = posAttr.getY(i);
      let z = posAttr.getZ(i);

      if (!isRelative) {
        let sumW = 0;
        for (let k = 0; k < posTargets.length; k++) sumW += influences[k] ?? 0;
        const baseW = 1 - sumW;
        x *= baseW;
        y *= baseW;
        z *= baseW;
      }

      for (let k = 0; k < posTargets.length; k++) {
        const w = influences[k] ?? 0;
        if (w === 0) continue;
        const targetAttr = posTargets[k];
        x += targetAttr.getX(i) * w;
        y += targetAttr.getY(i) * w;
        z += targetAttr.getZ(i) * w;
      }

      posAttr.setXYZ(i, x, y, z);
    }
    posAttr.needsUpdate = true;
    const morphAttrs = baked.morphAttributes as Partial<BufferGeometry['morphAttributes']>;
    delete morphAttrs.position;
    delete morphAttrs.normal;
    delete morphAttrs.color;
    baked.computeVertexNormals();
    mesh.geometry = baked;
    mesh.morphTargetInfluences = undefined;
    mesh.morphTargetDictionary = undefined;
  });

  clone.updateMatrixWorld(true);
  return {
    clone,
    dispose: () => {
      for (const g of tempGeoms) g.dispose();
    },
  };
}

export function exportWandObj(sceneManager: SceneManager, title: string): void {
  const { clone, dispose } = createBakedMorphClone(sceneManager.assembler.wandBodyGroup);
  try {
    const exporter = new OBJExporter();
    const objText = exporter.parse(clone);
    const blob = new Blob([objText], { type: 'text/plain;charset=utf-8' });
    triggerFileDownload(blob, `${slugifyTitle(title)}.obj`);
  } finally {
    dispose();
  }
}

export function getWandPrintPreview(
  sceneManager: SceneManager,
  config: WandConfig,
  options: PrintExportOptions = DEFAULT_PRINT_OPTIONS,
): PrintPreviewSummary {
  return computePrintPreview(sceneManager.assembler, config, options);
}

export function exportWand3mf(
  sceneManager: SceneManager,
  config: WandConfig,
  title: string,
  options: PrintExportOptions = DEFAULT_PRINT_OPTIONS,
): PrintAssembly {
  const assembly = buildPrintAssembly(sceneManager.assembler, config, options);
  const bytes = buildWand3mfBytes(assembly, title);
  const slug = slugifyTitle(title) || 'arcane-wand';
  triggerFileDownload(new Blob([bytes.slice()], { type: 'model/3mf' }), `${slug}.3mf`);
  return assembly;
}

export function exportWandStlSections(
  sceneManager: SceneManager,
  config: WandConfig,
  title: string,
  options: PrintExportOptions = DEFAULT_PRINT_OPTIONS,
): PrintAssembly {
  const assembly = buildPrintAssembly(sceneManager.assembler, config, options);
  const slug = slugifyTitle(title) || 'arcane-wand';
  const bytes = buildSectionStlZipBytes(assembly, title, slug);
  triggerFileDownload(
    new Blob([bytes.slice()], { type: 'application/zip' }),
    `${slug}-stl-sections.zip`,
  );
  return assembly;
}

export function exportWandStlFull(
  sceneManager: SceneManager,
  config: WandConfig,
  title: string,
  options: PrintExportOptions = DEFAULT_PRINT_OPTIONS,
): PrintAssembly {
  const assembly = buildPrintAssembly(sceneManager.assembler, config, options);
  const slug = slugifyTitle(title) || 'arcane-wand';
  const bytes = buildFullWandStlBytes(assembly, title);
  triggerFileDownload(new Blob([bytes.slice()], { type: 'model/stl' }), `${slug}.stl`);
  return assembly;
}

export function buildShareUrl(config: WandConfig): string {
  const code = encodeWandCode(config);
  const url = new URL(window.location.href);
  url.hash = `wand=${code}`;
  return url.toString();
}

export function readWandFromUrlHash(): WandConfig | null {
  const hash = window.location.hash;
  if (!hash) return null;
  const match = hash.match(/wand=([^&]+)/i);
  if (!match) return null;
  return decodeWandCode(decodeURIComponent(match[1]));
}

export function syncWandToUrlHash(config: WandConfig): void {
  const code = encodeWandCode(config);
  const url = new URL(window.location.href);
  url.hash = `wand=${code}`;
  window.history.replaceState(null, '', url.toString());
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    textarea.remove();
    return ok;
  } catch {
    return false;
  }
}
