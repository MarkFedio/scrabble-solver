export type BonusType = 'NONE' | 'DL' | 'TL' | 'DW' | 'TW' | 'CENTER';

export interface BoardCell {
  letter: string | null; // Uppercase A-Z, or null if empty (or unassigned blank)
  isBlank: boolean; // True if this tile is a blank (0 points)
}

export type Board = BoardCell[][]; // 15x15

export interface RackTile {
  id: string;
  letter: string; // Uppercase A-Z or '?' for blank
}

export interface PlacedTile {
  row: number;
  col: number;
  letter: string;
  isBlank: boolean;
}

export interface ScrabbleMove {
  word: string;
  row: number;
  col: number;
  direction: 'H' | 'V';
  score: number;
  tilesPlaced: PlacedTile[];
  crossWords: string[];
}

export interface UnassignedBlankLocation {
  row: number;
  col: number;
}
