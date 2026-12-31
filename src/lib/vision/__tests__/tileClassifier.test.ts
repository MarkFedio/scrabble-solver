import { describe, it, expect } from 'vitest';
import { BOARD_SIZE, BONUS_GRID } from '../../scrabble/constants';
import { analyzeBoardCells } from '../tileClassifier';

function makeSyntheticBoard(
  overrides: { row: number; col: number; r: number; g: number; b: number }[] = []
): ImageData {
  const size = 900;
  const cellSize = size / BOARD_SIZE;
  const data = new Uint8ClampedArray(size * size * 4);

  function fillCell(row: number, col: number, r: number, g: number, b: number) {
    const x0 = Math.floor(col * cellSize);
    const y0 = Math.floor(row * cellSize);
    const x1 = Math.floor((col + 1) * cellSize);
    const y1 = Math.floor((row + 1) * cellSize);
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const i = (y * size + x) * 4;
        data[i] = r;
        data[i + 1] = g;
        data[i + 2] = b;
        data[i + 3] = 255;
      }
    }
  }

  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const bonus = BONUS_GRID[r][c];
      if (bonus === 'TW') fillCell(r, c, 210, 40, 55);
      else if (bonus === 'DW' || bonus === 'CENTER') fillCell(r, c, 235, 160, 170);
      else if (bonus === 'TL') fillCell(r, c, 20, 110, 195);
      else if (bonus === 'DL') fillCell(r, c, 150, 210, 240);
      else fillCell(r, c, 190, 182, 160); // Classic warm beige empty square
    }
  }

  for (const ov of overrides) {
    fillCell(ov.row, ov.col, ov.r, ov.g, ov.b);
  }

  return { width: size, height: size, data, colorSpace: 'srgb' } as ImageData;
}

describe('Board-Relative Tile Classifier', () => {
  it('classifies an entire empty beige Scrabble board as EMPTY (zero false blanks)', () => {
    const img = makeSyntheticBoard();
    const cells = analyzeBoardCells(img);

    let nonEmpty = 0;
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        if (cells[r][c].classification !== 'EMPTY') nonEmpty++;
      }
    }
    expect(nonEmpty).toBe(0);
  });

  it('detects a brighter ivory blank tile placed on a NONE square or DW square', () => {
    const img = makeSyntheticBoard([
      { row: 7, col: 7, r: 245, g: 238, b: 215 }, // Blank on CENTER (DW)
      { row: 7, col: 8, r: 245, g: 238, b: 215 }, // Blank on NONE
    ]);
    const cells = analyzeBoardCells(img);

    expect(cells[7][7].classification).toBe('BLANK_TILE');
    expect(cells[7][8].classification).toBe('BLANK_TILE');
    expect(cells[0][1].classification).toBe('EMPTY');
  });
});
