import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import pdfWorkerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import type { PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { TextItem } from 'pdfjs-dist/types/src/display/api';
import { ReflowBlock, TocItem } from '../types';
import { buildReflowBlocks, RawTextSpan, ReflowOptions } from './reflow';
import { detectContentBounds } from './crop';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export async function loadPdfDocument(data: ArrayBuffer): Promise<PDFDocumentProxy> {
  // Clone buffer because pdf.js may transfer it to the worker
  const copy = new Uint8Array(data.slice(0));
  const loadingTask = pdfjsLib.getDocument({
    data: copy,
    useSystemFonts: true,
  });
  return loadingTask.promise;
}

export async function extractBookMetadata(
  data: ArrayBuffer,
  fileName: string,
): Promise<{
  title: string;
  totalPages: number;
  coverDataUrl: string | null;
}> {
  const doc = await loadPdfDocument(data);
  try {
    const meta = await doc.getMetadata().catch(() => null);
    const infoTitle =
      meta && typeof meta.info === 'object' && meta.info !== null && 'Title' in meta.info
        ? String((meta.info as Record<string, unknown>).Title ?? '').trim()
        : '';

    const fallbackTitle = fileName.replace(/\.pdf$/i, '').trim() || '未命名文档';
    const title = infoTitle && infoTitle.length >= 2 && infoTitle.toLowerCase() !== 'untitled'
      ? infoTitle
      : fallbackTitle;

    let coverDataUrl: string | null = null;
    try {
      const firstPage = await doc.getPage(1);
      const baseViewport = firstPage.getViewport({ scale: 1 });
      const targetWidth = 240;
      const scale = targetWidth / baseViewport.width;
      const viewport = firstPage.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await firstPage.render({ canvas, canvasContext: ctx, viewport }).promise;
        coverDataUrl = canvas.toDataURL('image/jpeg', 0.78);
      }
    } catch {
      coverDataUrl = null;
    }

    return {
      title,
      totalPages: doc.numPages,
      coverDataUrl,
    };
  } finally {
    await doc.destroy();
  }
}

export async function extractOutline(doc: PDFDocumentProxy): Promise<TocItem[]> {
  const outline = await doc.getOutline().catch(() => null);
  if (!outline || outline.length === 0) return [];

  const result: TocItem[] = [];

  async function resolveDestPage(dest: unknown): Promise<number | null> {
    try {
      let resolvedDest = dest;
      if (typeof dest === 'string') {
        resolvedDest = await doc.getDestination(dest);
      }
      if (Array.isArray(resolvedDest) && resolvedDest[0]) {
        const ref = resolvedDest[0];
        const pageIndex = await doc.getPageIndex(ref);
        return pageIndex + 1;
      }
      return null;
    } catch {
      return null;
    }
  }

  async function walk(items: typeof outline, level: number) {
    if (!items) return;
    for (const item of items) {
      const page = await resolveDestPage(item.dest);
      if (page !== null && item.title.trim()) {
        result.push({
          title: item.title.trim(),
          page,
          level,
        });
      }
      if (item.items && item.items.length > 0 && level < 3) {
        await walk(item.items, level + 1);
      }
    }
  }

  await walk(outline, 0);
  return result;
}

export async function extractPageReflow(
  doc: PDFDocumentProxy,
  pageNumber: number,
  options: ReflowOptions = {},
): Promise<ReflowBlock[]> {
  const page = await doc.getPage(pageNumber);
  const viewport = page.getViewport({ scale: 1 });
  const textContent = await page.getTextContent();

  const spans: RawTextSpan[] = [];
  for (const item of textContent.items) {
    if (!('str' in item)) continue;
    const textItem = item as TextItem;
    if (!textItem.str || !textItem.str.trim()) continue;
    const tx = textItem.transform;
    const fontHeight = Math.hypot(tx[2], tx[3]) || Math.abs(tx[0]) || textItem.height || 12;
    spans.push({
      str: textItem.str,
      x: tx[4],
      y: tx[5],
      width: textItem.width || fontHeight * textItem.str.length * 0.6,
      height: fontHeight,
    });
  }

  return buildReflowBlocks(
    spans,
    viewport.width,
    viewport.height,
    pageNumber,
    options,
  );
}

export async function renderPageToCanvas(
  doc: PDFDocumentProxy,
  pageNumber: number,
  canvas: HTMLCanvasElement,
  targetCssWidth: number,
  autoCrop: boolean,
): Promise<{ width: number; height: number }> {
  const page = await doc.getPage(pageNumber);
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  const baseViewport = page.getViewport({ scale: 1 });

  // Render at high enough resolution so cropped area stays razor sharp
  const renderScale = (targetCssWidth / baseViewport.width) * dpr * (autoCrop ? 1.25 : 1);
  const viewport = page.getViewport({ scale: Math.max(renderScale, 1.2) });

  const offscreen = document.createElement('canvas');
  offscreen.width = Math.round(viewport.width);
  offscreen.height = Math.round(viewport.height);
  const offCtx = offscreen.getContext('2d', { willReadFrequently: autoCrop });
  if (!offCtx) {
    throw new Error('无法创建渲染画布');
  }

  offCtx.fillStyle = '#ffffff';
  offCtx.fillRect(0, 0, offscreen.width, offscreen.height);
  await page.render({ canvas: offscreen, canvasContext: offCtx, viewport }).promise;

  let sx = 0;
  let sy = 0;
  let sw = offscreen.width;
  let sh = offscreen.height;

  if (autoCrop) {
    const imgData = offCtx.getImageData(0, 0, offscreen.width, offscreen.height);
    const rect = detectContentBounds(imgData.data, offscreen.width, offscreen.height);
    sx = rect.sx;
    sy = rect.sy;
    sw = rect.sw;
    sh = rect.sh;
  }

  const displayHeight = Math.round((sh / sw) * targetCssWidth);
  canvas.width = Math.round(targetCssWidth * dpr);
  canvas.height = Math.round(displayHeight * dpr);
  canvas.style.width = `${targetCssWidth}px`;
  canvas.style.height = `${displayHeight}px`;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('无法绘制页面');
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(offscreen, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);

  return { width: targetCssWidth, height: displayHeight };
}
