import { BOARD_SIZE, BONUS_GRID } from '../scrabble/constants';

export type CellClassification = 'EMPTY' | 'BLANK_TILE' | 'LETTER_TILE';

export interface AnalyzedCell {
  classification: CellClassification;
  ocrCanvas: HTMLCanvasElement | null;
}

interface CellFeatures {
  row: number;
  col: number;
  isBonus: boolean;
  w: number;
  h: number;
  gray: Uint8Array;
  avgLum: number;
  avgR: number;
  avgG: number;
  avgB: number;
  satRatio: number;
  lumStd: number;
  thresh: number;
  inkSeparation: number;
  darkRatio: number;
  coreDarkRatio: number;
  fgMean: number;
  bgMean: number;
  isColoredBonus: boolean;
}

function getLuminance(r: number, g: number, b: number): number {
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

function colorDist(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number
): number {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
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

function extractCellFeatures(
  boardImage: ImageData,
  row: number,
  col: number,
  cellX: number,
  cellY: number,
  cellW: number,
  cellH: number,
  isBonus: boolean
): CellFeatures {
  const srcW = boardImage.width;
  const srcData = boardImage.data;

  // Inspect inner 56% of cell to avoid grid borders and outer edge shadows
  const x0 = Math.floor(cellX + cellW * 0.2);
  const y0 = Math.floor(cellY + cellH * 0.16);
  const w = Math.max(8, Math.floor(cellW * 0.56));
  const h = Math.max(8, Math.floor(cellH * 0.56));

  const gray = new Uint8Array(w * h);
  let sumLum = 0;
  let sumLumSq = 0;
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let saturatedCount = 0;

  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      const idx = ((y0 + dy) * srcW + (x0 + dx)) * 4;
      const r = srcData[idx];
      const g = srcData[idx + 1];
      const b = srcData[idx + 2];
      const lum = getLuminance(r, g, b);

      gray[dy * w + dx] = Math.round(lum);
      sumLum += lum;
      sumLumSq += lum * lum;
      sumR += r;
      sumG += g;
      sumB += b;

      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      if (maxC - minC > 38 && (b > r + 8 || r > g + 26)) {
        saturatedCount++;
      }
    }
  }

  const pixelCount = w * h;
  const avgLum = sumLum / pixelCount;
  const variance = Math.max(0, sumLumSq / pixelCount - avgLum * avgLum);
  const lumStd = Math.sqrt(variance);
  const avgR = sumR / pixelCount;
  const avgG = sumG / pixelCount;
  const avgB = sumB / pixelCount;
  const satRatio = saturatedCount / pixelCount;

  const thresh = otsuThreshold(gray);
  let darkCount = 0;
  let coreDarkCount = 0;
  let corePixels = 0;
  let bgSum = 0;
  let bgCount = 0;
  let fgSum = 0;
  let fgCount = 0;

  const cx0 = Math.floor(w * 0.2);
  const cx1 = Math.ceil(w * 0.8);
  const cy0 = Math.floor(h * 0.2);
  const cy1 = Math.ceil(h * 0.8);

  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      const val = gray[dy * w + dx];
      const isDark = val < thresh;
      if (isDark) {
        darkCount++;
        fgSum += val;
        fgCount++;
      } else {
        bgSum += val;
        bgCount++;
      }
      if (dx >= cx0 && dx < cx1 && dy >= cy0 && dy < cy1) {
        corePixels++;
        if (isDark) coreDarkCount++;
      }
    }
  }

  const fgMean = fgCount > 0 ? fgSum / fgCount : avgLum;
  const bgMean = bgCount > 0 ? bgSum / bgCount : avgLum;
  const inkSeparation = bgMean - fgMean;
  const darkRatio = darkCount / pixelCount;
  const coreDarkRatio = corePixels > 0 ? coreDarkCount / corePixels : 0;

  const isColoredBonus =
    isBonus && (satRatio > 0.2 || avgB > avgR + 14 || avgR > avgG + 28);

  return {
    row,
    col,
    isBonus,
    w,
    h,
    gray,
    avgLum,
    avgR,
    avgG,
    avgB,
    satRatio,
    lumStd,
    thresh,
    inkSeparation,
    darkRatio,
    coreDarkRatio,
    fgMean,
    bgMean,
    isColoredBonus,
  };
}

/**
 * Builds a clean, upscaled, white-padded binarized canvas for Tesseract OCR.
 */
function buildOcrCanvas(feat: CellFeatures): HTMLCanvasElement {
  const { w, h, gray, thresh } = feat;
  const scale = 3;
  const pad = 16;

  // First binarize into a small canvas, stripping 1px outer border noise
  const small = document.createElement('canvas');
  small.width = w;
  small.height = h;
  const sCtx = small.getContext('2d')!;
  const outImg = sCtx.createImageData(w, h);

  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      const i = dy * w + dx;
      const isBorder = dx === 0 || dy === 0 || dx === w - 1 || dy === h - 1;
      const val = !isBorder && gray[i] < thresh ? 0 : 255;
      outImg.data[i * 4] = val;
      outImg.data[i * 4 + 1] = val;
      outImg.data[i * 4 + 2] = val;
      outImg.data[i * 4 + 3] = 255;
    }
  }
  sCtx.putImageData(outImg, 0, 0);

  const canvas = document.createElement('canvas');
  canvas.width = w * scale + pad * 2;
  canvas.height = h * scale + pad * 2;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(small, pad, pad, w * scale, h * scale);
  return canvas;
}

function hasStrongGlyph(feat: CellFeatures): boolean {
  // Require clear dark ink separation, sensible ink coverage, AND ink inside the central core
  // (prevents thin grid-line shadows on cell edges from being misread as 'I').
  return (
    feat.inkSeparation > 50 &&
    feat.lumStd > 18 &&
    feat.darkRatio >= 0.04 &&
    feat.darkRatio <= 0.5 &&
    feat.coreDarkRatio >= 0.05 &&
    feat.fgMean < feat.bgMean - 50
  );
}

/**
 * Two-pass board-relative classifier for all 15x15 cells.
 * Adapts to indoor lighting and board colors by comparing each flat cell
 * against the board's own median empty non-bonus square color.
 */
export function analyzeBoardCells(boardImage: ImageData): AnalyzedCell[][] {
  const cellW = boardImage.width / BOARD_SIZE;
  const cellH = boardImage.height / BOARD_SIZE;

  const features: CellFeatures[][] = Array.from({ length: BOARD_SIZE }, (_, r) =>
    Array.from({ length: BOARD_SIZE }, (_, c) =>
      extractCellFeatures(
        boardImage,
        r,
        c,
        c * cellW,
        r * cellH,
        cellW,
        cellH,
        isCellBonus(r, c)
      )
    )
  );

  // Estimate empty non-bonus square baseline from flat (no-glyph) NONE squares
  const flatNone: CellFeatures[] = [];
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const f = features[r][c];
      if (!f.isBonus && !hasStrongGlyph(f) && f.lumStd < 20) {
        flatNone.push(f);
      }
    }
  }

  const hasBaseline = flatNone.length >= 10;
  const baseR = hasBaseline ? median(flatNone.map((f) => f.avgR)) : 140;
  const baseG = hasBaseline ? median(flatNone.map((f) => f.avgG)) : 135;
  const baseB = hasBaseline ? median(flatNone.map((f) => f.avgB)) : 120;
  const baseLum = hasBaseline ? median(flatNone.map((f) => f.avgLum)) : 135;

  const results: AnalyzedCell[][] = Array.from({ length: BOARD_SIZE }, (_, r) =>
    Array.from({ length: BOARD_SIZE }, (_, c) => {
      const f = features[r][c];

      // 1. Strongly colored empty bonus square (TW/DW/TL/DL/CENTER)
      if (f.isColoredBonus) {
        return { classification: 'EMPTY', ocrCanvas: null };
      }

      // 2. Very dark shadow / off-board area
      if (f.avgLum < 60 && f.lumStd < 18) {
        return { classification: 'EMPTY', ocrCanvas: null };
      }

      // 3. Clear printed letter glyph (tile)
      if (hasStrongGlyph(f)) {
        return { classification: 'LETTER_TILE', ocrCanvas: buildOcrCanvas(f) };
      }

      // 4. Blank tile: must NOT match the empty NONE-square color baseline.
      //    If it's on a bonus square and lost its bonus color, or if it's
      //    clearly brighter/different in color than the empty board squares,
      //    classify as an unassigned blank tile for user verification.
      const distFromBase = colorDist(f.avgR, f.avgG, f.avgB, baseR, baseG, baseB);
      const brighterThanBase = f.avgLum - baseLum;

      if (f.isBonus && f.satRatio < 0.12 && f.lumStd < 18 && f.avgLum > 110) {
        return { classification: 'BLANK_TILE', ocrCanvas: null };
      }

      if (
        hasBaseline &&
        f.lumStd < 18 &&
        f.satRatio < 0.16 &&
        (distFromBase > 28 || brighterThanBase > 24) &&
        f.avgLum > baseLum + 10
      ) {
        return { classification: 'BLANK_TILE', ocrCanvas: null };
      }

      return { classification: 'EMPTY', ocrCanvas: null };
    })
  );

  return results;
}

/**
 * Single-cell analyzer (used for rack slots).
 */
export function analyzeTileCell(
  boardImage: ImageData,
  cellX: number,
  cellY: number,
  cellW: number,
  cellH: number,
  isBonusSquare: boolean
): AnalyzedCell {
  const f = extractCellFeatures(boardImage, 0, 0, cellX, cellY, cellW, cellH, isBonusSquare);

  if (f.isColoredBonus) {
    return { classification: 'EMPTY', ocrCanvas: null };
  }
  if (f.avgLum < 60 && f.lumStd < 18) {
    return { classification: 'EMPTY', ocrCanvas: null };
  }
  if (hasStrongGlyph(f)) {
    return { classification: 'LETTER_TILE', ocrCanvas: buildOcrCanvas(f) };
  }
  if (f.avgLum > 145 && f.lumStd < 16 && f.avgR >= f.avgB - 8 && f.satRatio < 0.14) {
    return { classification: 'BLANK_TILE', ocrCanvas: null };
  }

  return { classification: 'EMPTY', ocrCanvas: null };
}

export function isCellBonus(row: number, col: number): boolean {
  return BONUS_GRID[row]?.[col] !== 'NONE';
}
