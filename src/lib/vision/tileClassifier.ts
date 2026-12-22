import { BONUS_GRID } from '../scrabble/constants';

export type CellClassification = 'EMPTY' | 'BLANK_TILE' | 'LETTER_TILE';

export interface AnalyzedCell {
  classification: CellClassification;
  ocrCanvas: HTMLCanvasElement | null;
}

function getLuminance(r: number, g: number, b: number): number {
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

/**
 * Computes Otsu threshold for an array of grayscale values (0..255).
 */
function otsuThreshold(gray: Uint8Array): number {
  const hist = new Int32Array(256);
  for (let i = 0; i < gray.length; i++) {
    hist[gray[i]]++;
  }

  const total = gray.length;
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];

  let sumB = 0;
  let wB = 0;
  let maxVar = 0;
  let threshold = 128;

  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;

    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const betweenVar = wB * wF * (mB - mF) * (mB - mF);
    if (betweenVar > maxVar) {
      maxVar = betweenVar;
      threshold = t;
    }
  }

  return threshold;
}

/**
 * Analyzes a single square cell from a rectified board (or a single rack tile slot).
 * `isBonusSquare`: true if this board cell is TW/DW/TL/DL/CENTER.
 */
export function analyzeTileCell(
  boardImage: ImageData,
  cellX: number,
  cellY: number,
  cellW: number,
  cellH: number,
  isBonusSquare: boolean
): AnalyzedCell {
  const srcW = boardImage.width;
  const srcData = boardImage.data;

  // Inspect inner 64% of cell to avoid grid borders
  const x0 = Math.floor(cellX + cellW * 0.16);
  const y0 = Math.floor(cellY + cellH * 0.14);
  const w = Math.max(8, Math.floor(cellW * 0.64));
  const h = Math.max(8, Math.floor(cellH * 0.64));

  const gray = new Uint8Array(w * h);
  let sumLum = 0;
  let sumR = 0;
  let sumB = 0;
  let saturatedCount = 0;
  let minLum = 255;
  let maxLum = 0;

  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      const idx = ((y0 + dy) * srcW + (x0 + dx)) * 4;
      const r = srcData[idx];
      const g = srcData[idx + 1];
      const b = srcData[idx + 2];
      const lum = getLuminance(r, g, b);

      gray[dy * w + dx] = Math.round(lum);
      sumLum += lum;
      sumR += r;
      sumB += b;
      if (lum < minLum) minLum = lum;
      if (lum > maxLum) maxLum = lum;

      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      if (maxC - minC > 42 && (b > r + 10 || r > g + 35)) {
        // Strong blue/cyan or red/pink bonus square color
        saturatedCount++;
      }
    }
  }

  const pixelCount = w * h;
  const avgLum = sumLum / pixelCount;
  const avgR = sumR / pixelCount;
  const avgB = sumB / pixelCount;
  const satRatio = saturatedCount / pixelCount;
  const contrast = maxLum - minLum;

  // Heuristic 1: Colored bonus square with no tile covering it
  if (isBonusSquare && (satRatio > 0.25 || avgB > avgR + 18)) {
    return { classification: 'EMPTY', ocrCanvas: null };
  }

  // Heuristic 2: Very dark cell (e.g. empty dark board or shadow)
  if (avgLum < 75 && contrast < 45) {
    return { classification: 'EMPTY', ocrCanvas: null };
  }

  // Compute Otsu threshold to separate dark ink from tile background
  const thresh = otsuThreshold(gray);
  let darkCount = 0;
  let bgSum = 0;
  let bgCount = 0;
  let fgSum = 0;
  let fgCount = 0;

  for (let i = 0; i < pixelCount; i++) {
    if (gray[i] < thresh) {
      darkCount++;
      fgSum += gray[i];
      fgCount++;
    } else {
      bgSum += gray[i];
      bgCount++;
    }
  }

  const fgMean = fgCount > 0 ? fgSum / fgCount : avgLum;
  const bgMean = bgCount > 0 ? bgSum / bgCount : avgLum;
  const inkSeparation = bgMean - fgMean;
  const darkRatio = darkCount / pixelCount;

  // Heuristic 3: If there is a clear dark glyph (inkSeparation > 35 and darkRatio between 3% and 55%)
  if (inkSeparation > 35 && darkRatio >= 0.03 && darkRatio <= 0.55) {
    // Build binarized, white-padded canvas for Tesseract OCR
    const pad = 12;
    const canvas = document.createElement('canvas');
    canvas.width = w + pad * 2;
    canvas.height = h + pad * 2;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const outImg = ctx.createImageData(w, h);
    for (let i = 0; i < pixelCount; i++) {
      const val = gray[i] < thresh ? 0 : 255;
      outImg.data[i * 4] = val;
      outImg.data[i * 4 + 1] = val;
      outImg.data[i * 4 + 2] = val;
      outImg.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(outImg, pad, pad);

    return { classification: 'LETTER_TILE', ocrCanvas: canvas };
  }

  // Heuristic 4: No dark glyph, but looks like a bright/warm wooden/ivory tile (blank tile!)
  // An empty non-bonus square typically has lower luminance or matches board background,
  // whereas a blank tile is bright & warm (avgLum > 145, avgR >= avgB - 5, low inkSeparation).
  if (avgLum > 140 && avgR >= avgB - 8 && satRatio < 0.15) {
    return { classification: 'BLANK_TILE', ocrCanvas: null };
  }

  return { classification: 'EMPTY', ocrCanvas: null };
}

export function isCellBonus(row: number, col: number): boolean {
  return BONUS_GRID[row]?.[col] !== 'NONE';
}
