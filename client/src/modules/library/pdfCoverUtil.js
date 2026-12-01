/**
 * Offscreen PDF first-page cover thumbnail & metadata helper using pdfjs-dist.
 * Runs once on upload (or one-time backfill) so covers are stored on the server
 * and never recomputed on every render.
 */

let workerConfigured = false;

async function loadPdfJs() {
  const pdfjsLib = await import('pdfjs-dist');
  if (!workerConfigured && pdfjsLib.GlobalWorkerOptions) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
      'pdfjs-dist/build/pdf.worker.min.mjs',
      import.meta.url
    ).toString();
    workerConfigured = true;
  }
  return pdfjsLib;
}

export async function renderPdfCoverFromBuffer(arrayBuffer) {
  let pdfDoc = null;
  try {
    const pdfjsLib = await loadPdfJs();
    const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
    pdfDoc = await loadingTask.promise;

    const meta = await pdfDoc.getMetadata().catch(() => null);
    const author =
      String(meta?.info?.Author || meta?.metadata?.get?.('dc:creator') || '').trim();
    const title =
      String(meta?.info?.Title || meta?.metadata?.get?.('dc:title') || '').trim();

    const page = await pdfDoc.getPage(1);
    const baseVp = page.getViewport({ scale: 1 });
    const targetWidth = 420;
    const scale = Math.min(2.0, targetWidth / Math.max(1, baseVp.width));
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const ctx = canvas.getContext('2d');

    await page.render({ canvasContext: ctx, viewport }).promise;

    const coverBlob = await new Promise((resolve) =>
      canvas.toBlob((blob) => resolve(blob || null), 'image/jpeg', 0.85)
    );

    return {
      coverBlob,
      author,
      title,
      numPages: pdfDoc.numPages || 1,
    };
  } catch {
    return { coverBlob: null, author: '', title: '', numPages: 0 };
  } finally {
    try {
      await pdfDoc?.destroy?.();
    } catch {}
  }
}

export async function extractPdfUploadExtras(file) {
  if (!file) return { coverBlob: null, author: '', title: '', numPages: 0 };
  try {
    const buf = await file.arrayBuffer();
    return await renderPdfCoverFromBuffer(buf);
  } catch {
    return { coverBlob: null, author: '', title: '', numPages: 0 };
  }
}
