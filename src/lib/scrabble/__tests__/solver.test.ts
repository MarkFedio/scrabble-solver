import { describe, it, expect, beforeAll } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { createEmptyBoard } from '../constants';
import { buildTrieFromWords, ScrabbleTrie } from '../trie';
import { solveScrabble } from '../solver';
import type { RackTile } from '../types';

function makeRack(letters: string): RackTile[] {
  return letters.split('').map((letter, idx) => ({
    id: `t-${idx}`,
    letter,
  }));
}

describe('Scrabble Solver', () => {
  let fullTrie: ScrabbleTrie;

  beforeAll(() => {
    const dictPath = path.resolve(process.cwd(), 'public/dictionaries/twl06.txt');
    const raw = fs.readFileSync(dictPath, 'utf-8');
    const words = raw.split(/\r?\n/);
    fullTrie = buildTrieFromWords(words);
  });

  it('loads the full TWL06 dictionary', () => {
    expect(fullTrie.wordCount).toBeGreaterThan(170000);
    expect(fullTrie.hasWord('QUIZ')).toBe(true);
    expect(fullTrie.hasWord('QI')).toBe(true);
    expect(fullTrie.hasWord('ZZZZZZ')).toBe(false);
  });

  it('finds optimal opening move covering center square with DW', () => {
    const board = createEmptyBoard();
    const result = solveScrabble(board, makeRack('QUIZ'), fullTrie);
    expect(result.unassignedBlanks).toHaveLength(0);
    expect(result.moves.length).toBeGreaterThan(0);

    const best = result.moves[0];
    // QUIZ = 10+1+1+10 = 22 * 2 (CENTER DW) = 44
    expect(best.word).toBe('QUIZ');
    expect(best.score).toBe(44);
    expect(best.tilesPlaced.some((t) => t.row === 7 && t.col === 7)).toBe(true);
  });

  it('awards +50 bingo bonus when placing 7 tiles', () => {
    const board = createEmptyBoard();
    // RETINAS: R(1)+E(1)+T(1)+I(1)+N(1)+A(1)+S(1) = 7 * 2 (DW) + 50 = 64
    // Or if placed from col 1 to 7 or 7 to 13 -> Wait: col 3 has DL, col 7 has CENTER (DW), col 11 has DL!
    // If RETINAS starts at col 1..7: col 3 is DL (+1), col 7 is DW -> (7+1)*2 + 50 = 66!
    const result = solveScrabble(board, makeRack('RETINAS'), fullTrie);
    const best = result.moves[0];
    expect(best.tilesPlaced).toHaveLength(7);
    expect(best.score).toBeGreaterThanOrEqual(64);
  });

  it('scores blank tiles as 0 points in rack and on board', () => {
    const board = createEmptyBoard();
    // Play Q?Z -> Q(10) + ?(0, I) + Z(10) = 20? Wait: QIZ is not a word, QUA is, QI is.
    // With rack Q? -> QI (Q=10, ?=0) * 2 (CENTER DW) = 20
    const result = solveScrabble(board, makeRack('Q?'), fullTrie);
    const qi = result.moves.find((m) => m.word === 'QI');
    expect(qi).toBeDefined();
    expect(qi!.score).toBe(20);
    expect(qi!.tilesPlaced.find((t) => t.letter === 'I')?.isBlank).toBe(true);
  });

  it('blocks solving and reports unassigned blanks on the board', () => {
    const board = createEmptyBoard();
    board[7][7] = { letter: 'C', isBlank: false };
    board[7][8] = { letter: null, isBlank: true }; // Unassigned blank!
    board[7][9] = { letter: 'T', isBlank: false };

    const result = solveScrabble(board, makeRack('AEIOU'), fullTrie);
    expect(result.moves).toHaveLength(0);
    expect(result.unassignedBlanks).toEqual([{ row: 7, col: 8 }]);
  });

  it('uses assigned board blanks (0 pts) and validates cross-words', () => {
    const board = createEmptyBoard();
    // Place C-A(blank)-T horizontally at row 7, cols 7..9
    board[7][7] = { letter: 'C', isBlank: false };
    board[7][8] = { letter: 'A', isBlank: true };
    board[7][9] = { letter: 'T', isBlank: false };

    // Play 'S' at (7, 10) to make CATS: C(3) + A(0) + T(1) + S(1) = 5
    const result = solveScrabble(board, makeRack('S'), fullTrie);
    const cats = result.moves.find((m) => m.word === 'CATS' && m.direction === 'H');
    expect(cats).toBeDefined();
    expect(cats!.score).toBe(5);
  });

  it('plays perpendicular hooks and scores cross-words accurately', () => {
    const board = createEmptyBoard();
    board[7][7] = { letter: 'Q', isBlank: false };
    board[7][8] = { letter: 'I', isBlank: false };

    // Play 'AT' vertically at col 7? Wait: (6,7)='A', (7,7)='Q' -> AQ invalid.
    // Play 'ZA' horizontally at row 8, cols 6..7 -> forms ZA (H) and QZ? No, Q at (7,7), A at (8,7) -> QA (not valid)
    // Play 'XI' horizontally at row 8, cols 7..8 -> forms X at (8,7) under Q? QX invalid.
    // Play 'IS' vertically at row 7..8, col 8? Wait: (7,8) is I. So placing 'S' at (8,8) makes IS (V).
    // If rack has 'S' and 'O', placing 'SO' horizontally at row 8, cols 8..9 makes SO (H) and IS (V)!
    const result = solveScrabble(board, makeRack('SO'), fullTrie);
    const soMove = result.moves.find(
      (m) => m.word === 'SO' && m.direction === 'H' && m.row === 8 && m.col === 8
    );
    expect(soMove).toBeDefined();
    expect(soMove!.crossWords).toContain('IS');
    // (8,8) is DL: S(1)*2 = 2, O(1) = 1 -> SO = 3; IS = I(1) + S(1)*2 = 3; Total = 6
    expect(soMove!.score).toBe(6);
  });
});
