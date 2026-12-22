'use client';

import { createWorker, PSM, type Worker as TesseractWorker } from 'tesseract.js';
import { BOARD_SIZE } from '../scrabble/constants';
import type { Board, RackTile } from '../scrabble/types';
import { warpPerspective, type QuadCorners } from './homography';
import { analyzeTileCell, isCellBonus } from './tileClassifier';

let sharedWorkerPromise: Promise<TesseractWorker> | null = null;

async function getOcrWorker(): Promise<TesseractWorker> {
  if (!sharedWorkerPromise) {
    sharedWorkerPromise = (async () => {
      const worker = await createWorker('eng');
      await worker.setParameters({
        tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
        tessedit_pageseg_mode: PSM.SINGLE_CHAR,
      });
      return worker;
    })();
  }
  return sharedWorkerPromise;
}

function normalizeRecognizedChar(rawText: string): string | null {
  const cleaned = rawText.trim().toUpperCase().replace(/[^A-Z01]/g, '');
  if (!cleaned) return null;
  const ch = cleaned[0];
  if (ch === '0') return 'O';
  if (ch === '1') return 'I';
  if (ch >= 'A' && ch <= 'Z') return ch;
  return null;
}

export interface BoardScanProgress {
  done: number;
  total: number;
  stage: 'warping' | 'classifying' | 'ocr';
}

export interface BoardScanResult {
  board: Board;
  tilesDetected: number;
  blanksDetected: number;
}

export async function scanBoardFromImage(
  srcImageData: ImageData,
  quadCorners: QuadCorners,
  onProgress?: (progress: BoardScanProgress) => void
): Promise<BoardScanResult> {
  onProgress?.({ done: 0, total: 1, stage: 'warping' });

  const rectifiedSize = 900; // 60x60 per cell
  const cellSize = rectifiedSize / BOARD_SIZE;
  const warped = warpPerspective(srcImageData, quadCorners, rectifiedSize, rectifiedSize);

  const board: Board = Array.from({ length: BOARD_SIZE }, () =>
    Array.from({ length: BOARD_SIZE }, () => ({ letter: null, isBlank: false }))
  );

  const ocrQueue: { row: number; col: number; canvas: HTMLCanvasElement }[] = [];
  let blanksDetected = 0;

  onProgress?.({ done: 0, total: BOARD_SIZE * BOARD_SIZE, stage: 'classifying' });

  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const analyzed = analyzeTileCell(
        warped,
        c * cellSize,
        r * cellSize,
        cellSize,
        cellSize,
        isCellBonus(r, c)
      );

      if (analyzed.classification === 'BLANK_TILE') {
        board[r][c] = { letter: null, isBlank: true };
        blanksDetected++;
      } else if (analyzed.classification === 'LETTER_TILE' && analyzed.ocrCanvas) {
        ocrQueue.push({ row: r, col: c, canvas: analyzed.ocrCanvas });
      }
    }
  }

  if (ocrQueue.length > 0) {
    const worker = await getOcrWorker();
    for (let i = 0; i < ocrQueue.length; i++) {
      const item = ocrQueue[i];
      onProgress?.({ done: i, total: ocrQueue.length, stage: 'ocr' });
      const { data } = await worker.recognize(item.canvas);
      const letter = normalizeRecognizedChar(data.text);
      if (letter) {
        board[item.row][item.col] = { letter, isBlank: false };
      } else {
        // OCR couldn't read a valid letter; leave as unassigned blank or empty?
        // Mark as empty so user can tap if needed, or if high confidence tile leave blank
        board[item.row][item.col] = { letter: null, isBlank: false };
      }
    }
    onProgress?.({ done: ocrQueue.length, total: ocrQueue.length, stage: 'ocr' });
  }

  return {
    board,
    tilesDetected: ocrQueue.length + blanksDetected,
    blanksDetected,
  };
}

export async function scanRackFromImage(
  srcImageData: ImageData,
  quadCorners: QuadCorners,
  onProgress?: (progress: BoardScanProgress) => void
): Promise<RackTile[]> {
  onProgress?.({ done: 0, total: 7, stage: 'warping' });

  const slotCount = 7;
  const dstW = 700;
  const dstH = 100;
  const slotW = dstW / slotCount;
  const warped = warpPerspective(srcImageData, quadCorners, dstW, dstH);

  const worker = await getOcrWorker();
  const tiles: RackTile[] = [];

  for (let i = 0; i < slotCount; i++) {
    onProgress?.({ done: i, total: slotCount, stage: 'ocr' });
    const analyzed = analyzeTileCell(warped, i * slotW, 0, slotW, dstH, false);

    if (analyzed.classification === 'BLANK_TILE') {
      tiles.push({ id: `rack-${Date.now()}-${i}`, letter: '?' });
    } else if (analyzed.classification === 'LETTER_TILE' && analyzed.ocrCanvas) {
      const { data } = await worker.recognize(analyzed.ocrCanvas);
      const letter = normalizeRecognizedChar(data.text);
      if (letter) {
        tiles.push({ id: `rack-${Date.now()}-${i}`, letter });
      }
    }
  }

  onProgress?.({ done: slotCount, total: slotCount, stage: 'ocr' });
  return tiles;
}
