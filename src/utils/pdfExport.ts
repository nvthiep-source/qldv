import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';

/**
 * Resolve any image source (relative path, root path, http(s) URL, or data URI)
 * into a safe inline data URL so html2canvas inside an isolated iframe never
 * breaks on GitHub Pages subpaths, about:blank baseURL, or CORS tainting.
 */
export async function resolveImageToDataUrl(
  src?: string | null,
  timeoutMs = 3500
): Promise<string> {
  if (!src) return '';
  const trimmed = src.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('data:')) return trimmed;

  let resolvedUrl = trimmed;
  try {
    resolvedUrl = new URL(trimmed, window.location.href).href;
  } catch {
    resolvedUrl = trimmed;
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(resolvedUrl, {
      mode: 'cors',
      credentials: 'same-origin',
      signal: controller.signal,
    });
    if (!response.ok) return '';
    const blob = await response.blob();
    return await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () =>
        resolve(typeof reader.result === 'string' ? reader.result : '');
      reader.onerror = () => resolve('');
      reader.readAsDataURL(blob);
    });
  } catch {
    // Fallback: let the browser try loading the resolved absolute URL directly
    return resolvedUrl;
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Wait for all images inside a document to finish decoding, guarded by a timeout
 * so a single broken or slow image can never hang PDF export forever.
 */
export async function waitForDocumentImages(
  doc: Document,
  timeoutMs = 3500
): Promise<void> {
  const imgs = Array.from(doc.images);
  if (imgs.length === 0) return;

  await Promise.all(
    imgs.map((img) => {
      if (img.complete) return Promise.resolve();
      return new Promise<void>((resolve) => {
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          window.clearTimeout(timer);
          resolve();
        };
        const timer = window.setTimeout(finish, timeoutMs);
        img.addEventListener('load', finish, { once: true });
        img.addEventListener('error', finish, { once: true });
      });
    })
  );
}

/**
 * Trigger a reliable client-side file download from a Blob across desktop
 * browsers, GitHub Pages, and mobile browsers (Chrome, Safari, Samsung Browser).
 */
export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/**
 * Save a jsPDF instance via Blob download first, with pdf.save() fallback.
 */
export function saveJsPdfDocument(pdf: jsPDF, filename: string): void {
  try {
    const blob = pdf.output('blob');
    triggerBlobDownload(blob, filename);
  } catch {
    pdf.save(filename);
  }
}

interface RenderHtmlToCanvasOptions {
  html: string;
  selector: string;
  width: number;
  minHeight: number;
  scale?: number;
  fixedHeight?: number;
}

/**
 * Render pure-CSS HTML inside an isolated offscreen iframe (opacity: 1 so
 * Chromium paints reliably, completely isolated from Tailwind v4 oklch styles)
 * and capture it via html2canvas.
 */
export async function renderHtmlToCanvas({
  html,
  selector,
  width,
  minHeight,
  scale = 2,
  fixedHeight,
}: RenderHtmlToCanvasOptions): Promise<HTMLCanvasElement> {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.left = '-10000px';
  iframe.style.top = '0';
  iframe.style.width = `${width}px`;
  iframe.style.height = `${minHeight}px`;
  iframe.style.border = '0';
  iframe.style.opacity = '1';
  iframe.style.visibility = 'visible';
  iframe.style.pointerEvents = 'none';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  try {
    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc) {
      throw new Error('Không thể khởi tạo khung xuất file PDF.');
    }

    doc.open();
    doc.write(html);
    doc.close();

    // Wait briefly for fonts & images to decode inside the iframe
    if ('fonts' in doc && doc.fonts?.ready) {
      await Promise.race([
        doc.fonts.ready.catch(() => undefined),
        new Promise<void>((resolve) => window.setTimeout(resolve, 1500)),
      ]);
    }
    await waitForDocumentImages(doc, 3500);
    await new Promise<void>((resolve) => window.setTimeout(resolve, 150));

    const target = (doc.querySelector(selector) || doc.body) as HTMLElement;
    const measuredHeight =
      fixedHeight ?? Math.max(minHeight, Math.ceil(target.scrollHeight || target.offsetHeight || minHeight));
    iframe.style.height = `${measuredHeight + 40}px`;

    // Let layout settle after height adjustment
    await new Promise<void>((resolve) => window.setTimeout(resolve, 60));

    return await html2canvas(target, {
      scale,
      useCORS: true,
      allowTaint: false,
      backgroundColor: '#ffffff',
      logging: false,
      foreignObjectRendering: false,
      windowWidth: width,
      windowHeight: measuredHeight + 40,
      width,
      height: measuredHeight,
      scrollX: 0,
      scrollY: 0,
    });
  } finally {
    if (iframe.parentNode) {
      iframe.parentNode.removeChild(iframe);
    }
  }
}
