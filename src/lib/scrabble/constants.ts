import type { Board, BonusType } from './types';

export const BOARD_SIZE = 15;

export const LETTER_SCORES: Record<string, number> = {
  A: 1,
  B: 3,
  C: 3,
  D: 2,
  E: 1,
  F: 4,
  G: 2,
  H: 4,
  I: 1,
  J: 8,
  K: 5,
  L: 1,
  M: 3,
  N: 1,
  O: 1,
  P: 3,
  Q: 10,
  R: 1,
  S: 1,
  T: 1,
  U: 1,
  V: 4,
  W: 4,
  X: 8,
  Y: 4,
  Z: 10,
  '?': 0,
};

const RAW_BONUS_LAYOUT: string[] = [
  'TW .  .  DL .  .  .  TW .  .  .  DL .  .  TW',
  '.  DW .  .  .  TL .  .  .  TL .  .  .  DW . ',
  '.  .  DW .  .  .  DL .  DL .  .  .  DW .  . ',
  'DL .  .  DW .  .  .  DL .  .  .  DW .  .  DL',
  '.  .  .  .  DW .  .  .  .  .  DW .  .  .  . ',
  '.  TL .  .  .  TL .  .  .  TL .  .  .  TL . ',
  '.  .  DL .  .  .  DL .  DL .  .  .  DL .  . ',
  'TW .  .  DL .  .  .  ST .  .  .  DL .  .  TW',
  '.  .  DL .  .  .  DL .  DL .  .  .  DL .  . ',
  '.  TL .  .  .  TL .  .  .  TL .  .  .  TL . ',
  '.  .  .  .  DW .  .  .  .  .  DW .  .  .  . ',
  'DL .  .  DW .  .  .  DL .  .  .  DW .  .  DL',
  '.  .  DW .  .  .  DL .  DL .  .  .  DW .  . ',
  '.  DW .  .  .  TL .  .  .  TL .  .  .  DW . ',
  'TW .  .  DL .  .  .  TW .  .  .  DL .  .  TW',
];

function parseBonusToken(token: string): BonusType {
  switch (token) {
    case 'TW':
      return 'TW';
    case 'DW':
      return 'DW';
    case 'TL':
      return 'TL';
    case 'DL':
      return 'DL';
    case 'ST':
      return 'CENTER';
    default:
      return 'NONE';
  }
}

export const BONUS_GRID: BonusType[][] = RAW_BONUS_LAYOUT.map((row) =>
  row
    .trim()
    .split(/\s+/)
    .map(parseBonusToken)
);

export function createEmptyBoard(): Board {
  return Array.from({ length: BOARD_SIZE }, () =>
    Array.from({ length: BOARD_SIZE }, () => ({
      letter: null,
      isBlank: false,
    }))
  );
}

export function cloneBoard(board: Board): Board {
  return board.map((row) => row.map((cell) => ({ ...cell })));
}
