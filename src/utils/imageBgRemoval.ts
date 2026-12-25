export type BgRemovalMode = 'signature' | 'stamp';

export interface BgRemovalResult {
  dataUrl: string;
  removedPercent: number;
}

interface SampledBgColor {
  r: number;
  g: number;
  b: number;
  lum: number;
  redLead: number;
  spread: number;
  hasOpaqueBorder: boolean;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!src.startsWith('data:') && !src.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Không thể đọc dữ liệu ảnh.'));
    img.src = src;
  });
}

function median(values: number[]): number {
  if (values.length === 0) return 255;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor(sorted.length * p)));
  return sorted[idx];
}

function colorDistance(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number
): number {
  // Weighted RGB distance closer to human perception
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(2 * dr * dr + 4 * dg * dg + 3 * db * db) / 3;
}

/**
 * Sample background color along the image perimeter (4 borders + corners).
 * Uses median RGB to ignore stray ink marks or small shadows at edges.
 */
function sampleBorderColor(
  data: Uint8ClampedArray,
  width: number,
  height: number
): SampledBgColor {
  const rs: number[] = [];
  const gs: number[] = [];
  const bs: number[] = [];
  let opaqueBorderCount = 0;
  let totalBorderCount = 0;

  const bandX = Math.max(1, Math.min(8, Math.floor(width * 0.03)));
  const bandY = Math.max(1, Math.min(8, Math.floor(height * 0.03)));
  const stepX = Math.max(1, Math.floor(width / 80));
  const stepY = Math.max(1, Math.floor(height / 80));

  const pushPixel = (x: number, y: number) => {
    totalBorderCount += 1;
    const idx = (y * width + x) * 4;
    const a = data[idx + 3];
    if (a < 180) return;
    opaqueBorderCount += 1;
    rs.push(data[idx]);
    gs.push(data[idx + 1]);
    bs.push(data[idx + 2]);
  };

  for (let x = 0; x < width; x += stepX) {
    pushPixel(x, Math.min(height - 1, bandY - 1));
    pushPixel(x, Math.max(0, height - bandY));
  }
  for (let y = 0; y < height; y += stepY) {
    pushPixel(Math.min(width - 1, bandX - 1), y);
    pushPixel(Math.max(0, width - bandX), y);
  }

  // Fallback to pure white if border is mostly already transparent
  if (rs.length < 12) {
    return {
      r: 255,
      g: 255,
      b: 255,
      lum: 255,
      redLead: 0,
      spread: 0,
      hasOpaqueBorder: false,
    };
  }

  const r = median(rs);
  const g = median(gs);
  const b = median(bs);
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  const redLead = r - Math.max(g, b);

  // Measure natural lighting gradient / shadow variation along the paper border
  const dists = rs.map((pr, i) => colorDistance(pr, gs[i], bs[i], r, g, b));
  const spread = Math.min(45, percentile(dists, 0.78));

  return {
    r,
    g,
    b,
    lum,
    redLead,
    spread,
    hasOpaqueBorder: opaqueBorderCount / Math.max(1, totalBorderCount) > 0.25,
  };
}

/**
 * Downscale uploaded image so canvas processing and localStorage stay fast & crisp.
 */
export async function normalizeUploadedImage(
  dataUrl: string,
  maxWidth = 900
): Promise<string> {
  const img = await loadImage(dataUrl);
  const scale = img.width > maxWidth ? maxWidth / img.width : 1;
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return dataUrl;
  ctx.drawImage(img, 0, 0, width, height);
  return canvas.toDataURL('image/png');
}

/**
 * Remove paper/solid background from signature or stamp photos.
 * Automatically samples the real paper color from image borders so warm lighting,
 * shadows, and off-white backgrounds are cleanly removed while keeping ink crisp.
 *
 * @param strength 10 (nhẹ) → 95 (mạnh), default 55
 */
export async function removeBackgroundImage(
  dataUrl: string,
  mode: BgRemovalMode,
  strength = 55
): Promise<BgRemovalResult> {
  const clampedStrength = Math.max(10, Math.min(95, strength));
  const img = await loadImage(dataUrl);
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return { dataUrl, removedPercent: 0 };
  }

  ctx.drawImage(img, 0, 0);
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imageData.data;

  const bg = sampleBorderColor(data, canvas.width, canvas.height);
  const totalPixels = canvas.width * canvas.height;
  let clearedWeight = 0;

  if (mode === 'signature') {
    // Radius scales smoothly with strength AND accommodates natural border shadows
    const hardRadius = 18 + clampedStrength * 0.85 + bg.spread * 0.65;
    const feather = 22 + clampedStrength * 0.18;
    const softRadius = hardRadius + feather;

    // Brightness floor below sampled paper luminance that still counts as shadowed paper
    const lumRatioFloor = Math.max(0.45, 0.92 - clampedStrength * 0.0046);
    const maxAllowedChromaDiff = 18 + clampedStrength * 0.35;

    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const a = data[i + 3];
      if (a === 0) continue;

      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const dist = colorDistance(r, g, b, bg.r, bg.g, bg.b);

      // Measure saturation difference from background paper to protect blue/red pen ink
      const pxChroma = Math.max(r, g, b) - Math.min(r, g, b);
      const bgChroma = Math.max(bg.r, bg.g, bg.b) - Math.min(bg.r, bg.g, bg.b);
      const chromaExcess = pxChroma - bgChroma;

      // Also catch bright neutral pixels even if background had shadow gradient
      const isBrightNeutral =
        lum >= Math.max(155, bg.lum - 24 - clampedStrength * 0.65) &&
        chromaExcess < maxAllowedChromaDiff;

      const isCloseToBg =
        dist <= hardRadius &&
        lum >= bg.lum * lumRatioFloor &&
        chromaExcess < maxAllowedChromaDiff;

      if (isCloseToBg || isBrightNeutral) {
        data[i + 3] = 0;
        clearedWeight += a / 255;
      } else if (dist < softRadius && chromaExcess < maxAllowedChromaDiff + 18) {
        // Smooth edge feathering between background and pen stroke
        const t = (dist - hardRadius) / feather;
        const nextAlpha = Math.round(a * Math.max(0, Math.min(1, t)));
        clearedWeight += (a - nextAlpha) / 255;
        data[i + 3] = nextAlpha;
      } else {
        // Slightly deepen remaining signature ink for crisp printing on A4
        data[i] = Math.max(0, Math.round(r * 0.88));
        data[i + 1] = Math.max(0, Math.round(g * 0.88));
        data[i + 2] = Math.max(0, Math.round(b * 0.88));
      }
    }
  } else {
    // Stamp mode: protect red/crimson (and also strongly saturated blue/purple) stamp ink
    // relative to the sampled paper color so yellow/warm paper vanishes cleanly.
    const hardRadius = 20 + clampedStrength * 0.9 + bg.spread * 0.7;
    const feather = 20 + clampedStrength * 0.2;
    const softRadius = hardRadius + feather;

    // Relative redness threshold drops slightly at lower strength? No: higher strength removes
    // slightly tinted paper too, so threshold increases gently with strength.
    const redInkMin = 12 + clampedStrength * 0.24; // ~25 at strength 55
    const colorInkMin = 24 + clampedStrength * 0.34; // ~43 at strength 55
    const baseRedLead = Math.max(0, bg.redLead);

    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const a = data[i + 3];
      if (a === 0) continue;

      const dist = colorDistance(r, g, b, bg.r, bg.g, bg.b);
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;

      // Relative redness over sampled paper (protects crimson/pinkish stamps even on cream paper)
      const pxRedLead = r - Math.max(g, b);
      const relRed = pxRedLead - baseRedLead;

      // Relative saturation excess (also protects blue official stamps if uploaded)
      const pxChroma = Math.max(r, g, b) - Math.min(r, g, b);
      const bgChroma = Math.max(bg.r, bg.g, bg.b) - Math.min(bg.r, bg.g, bg.b);
      const chromaExcess = pxChroma - bgChroma;

      // True stamp ink: distinctly redder than paper, strongly colored, or very dark ink text
      const isStrongStampInk =
        relRed > redInkMin ||
        chromaExcess > colorInkMin ||
        (lum < bg.lum * 0.52 && dist > hardRadius * 0.8);

      if (!isStrongStampInk && (dist <= hardRadius || (lum >= bg.lum - 18 && relRed < redInkMin * 0.75))) {
        data[i + 3] = 0;
        clearedWeight += a / 255;
      } else if (!isStrongStampInk && dist < softRadius) {
        const distFactor = (dist - hardRadius) / feather;
        const redFactor = relRed > redInkMin * 0.35 ? (relRed / redInkMin) : 0;
        const keepFactor = Math.max(distFactor, Math.min(1, redFactor * 0.85));
        const nextAlpha = Math.round(a * Math.max(0, Math.min(1, keepFactor)));
        clearedWeight += (a - nextAlpha) / 255;
        data[i + 3] = nextAlpha;
      } else if (relRed > 10) {
        // Slightly boost official red stamp clarity without distorting color
        data[i] = Math.min(255, Math.round(r * 1.05));
        data[i + 1] = Math.max(0, Math.round(g * 0.84));
        data[i + 2] = Math.max(0, Math.round(b * 0.84));
      }
    }
  }

  ctx.putImageData(imageData, 0, 0);
  const removedPercent =
    totalPixels > 0 ? Math.min(100, Math.round((clearedWeight / totalPixels) * 100)) : 0;

  return {
    dataUrl: canvas.toDataURL('image/png'),
    removedPercent,
  };
}
