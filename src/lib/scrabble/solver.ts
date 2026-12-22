import { BOARD_SIZE, BONUS_GRID, LETTER_SCORES } from './constants';
import { ScrabbleTrie } from './trie';
import type {
  Board,
  PlacedTile,
  RackTile,
  ScrabbleMove,
  UnassignedBlankLocation,
} from './types';

const ALL_LETTERS_MASK = (1 << 26) - 1;
const CHAR_A = 65;

export interface SolveOptions {
  maxResults?: number;
}

export interface SolveResult {
  moves: ScrabbleMove[];
  unassignedBlanks: UnassignedBlankLocation[];
  elapsedMs: number;
}

export function findUnassignedBlanks(board: Board): UnassignedBlankLocation[] {
  const missing: UnassignedBlankLocation[] = [];
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const cell = board[r][c];
      if (cell.isBlank && !cell.letter) {
        missing.push({ row: r, col: c });
      }
    }
  }
  return missing;
}

function transposeBoard(board: Board): Board {
  const transposed: Board = Array.from({ length: BOARD_SIZE }, () =>
    Array.from({ length: BOARD_SIZE }, () => ({ letter: null, isBlank: false }))
  );
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      transposed[c][r] = board[r][c];
    }
  }
  return transposed;
}

function getLetterMultiplier(row: number, col: number): number {
  const bonus = BONUS_GRID[row][col];
  if (bonus === 'DL') return 2;
  if (bonus === 'TL') return 3;
  return 1;
}

function getWordMultiplier(row: number, col: number): number {
  const bonus = BONUS_GRID[row][col];
  if (bonus === 'DW' || bonus === 'CENTER') return 2;
  if (bonus === 'TW') return 3;
  return 1;
}

interface CrossCheckData {
  masks: Int32Array[];
  scores: Int32Array[];
  hasVerticalNeighbor: boolean[][];
  crossWords: Map<number, string>[][];
}

function computeCrossChecks(board: Board, trie: ScrabbleTrie): CrossCheckData {
  const masks = Array.from({ length: BOARD_SIZE }, () => new Int32Array(BOARD_SIZE));
  const scores = Array.from({ length: BOARD_SIZE }, () => new Int32Array(BOARD_SIZE));
  const hasVerticalNeighbor = Array.from({ length: BOARD_SIZE }, () =>
    new Array<boolean>(BOARD_SIZE).fill(false)
  );
  const crossWords = Array.from({ length: BOARD_SIZE }, () =>
    Array.from({ length: BOARD_SIZE }, () => new Map<number, string>())
  );

  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (board[r][c].letter !== null) continue;

      let up = '';
      let upScore = 0;
      for (let rr = r - 1; rr >= 0 && board[rr][c].letter !== null; rr--) {
        const cell = board[rr][c];
        up = cell.letter + up;
        upScore += cell.isBlank ? 0 : (LETTER_SCORES[cell.letter!] ?? 0);
      }

      let down = '';
      let downScore = 0;
      for (let rr = r + 1; rr < BOARD_SIZE && board[rr][c].letter !== null; rr++) {
        const cell = board[rr][c];
        down += cell.letter;
        downScore += cell.isBlank ? 0 : (LETTER_SCORES[cell.letter!] ?? 0);
      }

      if (up.length === 0 && down.length === 0) {
        masks[r][c] = ALL_LETTERS_MASK;
        hasVerticalNeighbor[r][c] = false;
        scores[r][c] = 0;
      } else {
        hasVerticalNeighbor[r][c] = true;
        scores[r][c] = upScore + downScore;
        let mask = 0;
        for (let i = 0; i < 26; i++) {
          const ch = String.fromCharCode(CHAR_A + i);
          const candidate = up + ch + down;
          if (trie.hasWord(candidate)) {
            mask |= 1 << i;
            crossWords[r][c].set(i, candidate);
          }
        }
        masks[r][c] = mask;
      }
    }
  }

  return { masks, scores, hasVerticalNeighbor, crossWords };
}

function computeAnchors(board: Board): boolean[][] {
  const anchors = Array.from({ length: BOARD_SIZE }, () =>
    new Array<boolean>(BOARD_SIZE).fill(false)
  );

  let hasAnyTile = false;
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (board[r][c].letter !== null) {
        hasAnyTile = true;
        break;
      }
    }
    if (hasAnyTile) break;
  }

  if (!hasAnyTile) {
    anchors[7][7] = true;
    return anchors;
  }

  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (board[r][c].letter !== null) continue;
      const adjacent =
        (r > 0 && board[r - 1][c].letter !== null) ||
        (r < BOARD_SIZE - 1 && board[r + 1][c].letter !== null) ||
        (c > 0 && board[r][c - 1].letter !== null) ||
        (c < BOARD_SIZE - 1 && board[r][c + 1].letter !== null);
      if (adjacent) {
        anchors[r][c] = true;
      }
    }
  }

  return anchors;
}

function generateHorizontalMoves(
  board: Board,
  rackCounts: Int32Array,
  trie: ScrabbleTrie,
  direction: 'H' | 'V',
  results: ScrabbleMove[]
): void {
  const { masks, scores: crossScores, hasVerticalNeighbor, crossWords } = computeCrossChecks(
    board,
    trie
  );
  const anchors = computeAnchors(board);

  function scoreMove(
    word: string,
    row: number,
    startCol: number,
    placedTiles: PlacedTile[]
  ): { score: number; formedCrossWords: string[] } {
    const placedMap = new Map<number, PlacedTile>();
    for (const pt of placedTiles) {
      placedMap.set(pt.col, pt);
    }

    let mainWordSum = 0;
    let mainWordMult = 1;
    let crossTotal = 0;
    const formedCrossWords: string[] = [];

    for (let i = 0; i < word.length; i++) {
      const col = startCol + i;
      const placed = placedMap.get(col);
      if (placed) {
        const base = placed.isBlank ? 0 : (LETTER_SCORES[placed.letter] ?? 0);
        const lMult = getLetterMultiplier(row, col);
        const wMult = getWordMultiplier(row, col);

        mainWordSum += base * lMult;
        mainWordMult *= wMult;

        if (hasVerticalNeighbor[row][col]) {
          crossTotal += (crossScores[row][col] + base * lMult) * wMult;
          const cw = crossWords[row][col].get(placed.letter.charCodeAt(0) - CHAR_A);
          if (cw) formedCrossWords.push(cw);
        }
      } else {
        const cell = board[row][col];
        const base = cell.isBlank ? 0 : (LETTER_SCORES[cell.letter!] ?? 0);
        mainWordSum += base;
      }
    }

    let total = mainWordSum * mainWordMult + crossTotal;
    if (placedTiles.length === 7) {
      total += 50; // Bingo bonus
    }

    return { score: total, formedCrossWords };
  }

  function recordMove(
    word: string,
    row: number,
    startCol: number,
    placedTiles: PlacedTile[]
  ): void {
    if (word.length < 2 || placedTiles.length === 0) return;
    const { score, formedCrossWords } = scoreMove(word, row, startCol, placedTiles);

    if (direction === 'H') {
      results.push({
        word,
        row,
        col: startCol,
        direction: 'H',
        score,
        tilesPlaced: placedTiles.map((t) => ({ ...t })),
        crossWords: formedCrossWords,
      });
    } else {
      results.push({
        word,
        row: startCol,
        col: row,
        direction: 'V',
        score,
        tilesPlaced: placedTiles.map((t) => ({
          row: t.col,
          col: t.row,
          letter: t.letter,
          isBlank: t.isBlank,
        })),
        crossWords: formedCrossWords,
      });
    }
  }

  function extendRight(
    word: string,
    trieNode: number,
    row: number,
    col: number,
    startCol: number,
    passedAnchor: boolean,
    placedTiles: PlacedTile[]
  ): void {
    if (col === BOARD_SIZE || board[row][col].letter === null) {
      if (passedAnchor && placedTiles.length > 0 && trie.isTerminal(trieNode)) {
        recordMove(word, row, startCol, placedTiles);
      }
      if (col === BOARD_SIZE) return;

      const allowedMask = masks[row][col];
      if (allowedMask === 0) return;

      // Try real letters in rack
      for (let i = 0; i < 26; i++) {
        if (rackCounts[i] <= 0) continue;
        if ((allowedMask & (1 << i)) === 0) continue;
        const child = trie.getChild(trieNode, i);
        if (child === 0) continue;

        const ch = String.fromCharCode(CHAR_A + i);
        rackCounts[i]--;
        placedTiles.push({ row, col, letter: ch, isBlank: false });
        extendRight(word + ch, child, row, col + 1, startCol, true, placedTiles);
        placedTiles.pop();
        rackCounts[i]++;
      }

      // Try blank tile ('?') at index 26
      if (rackCounts[26] > 0) {
        rackCounts[26]--;
        for (let i = 0; i < 26; i++) {
          if ((allowedMask & (1 << i)) === 0) continue;
          const child = trie.getChild(trieNode, i);
          if (child === 0) continue;

          const ch = String.fromCharCode(CHAR_A + i);
          placedTiles.push({ row, col, letter: ch, isBlank: true });
          extendRight(word + ch, child, row, col + 1, startCol, true, placedTiles);
          placedTiles.pop();
        }
        rackCounts[26]++;
      }
    } else {
      const existingLetter = board[row][col].letter!;
      const child = trie.getChild(trieNode, existingLetter.charCodeAt(0) - CHAR_A);
      if (child !== 0) {
        extendRight(
          word + existingLetter,
          child,
          row,
          col + 1,
          startCol,
          true,
          placedTiles
        );
      }
    }
  }

  function leftPart(
    partialWord: string,
    trieNode: number,
    row: number,
    anchorCol: number,
    limit: number,
    leftTiles: { letter: string; isBlank: boolean }[]
  ): void {
    // Extend right from anchorCol; leftTiles occupy [anchorCol - leftTiles.length .. anchorCol - 1]
    const startCol = anchorCol - leftTiles.length;
    const placedTiles: PlacedTile[] = leftTiles.map((t, idx) => ({
      row,
      col: startCol + idx,
      letter: t.letter,
      isBlank: t.isBlank,
    }));

    extendRight(partialWord, trieNode, row, anchorCol, startCol, false, placedTiles);

    if (limit <= 0) return;

    for (let i = 0; i < 26; i++) {
      if (rackCounts[i] <= 0) continue;
      const child = trie.getChild(trieNode, i);
      if (child === 0) continue;

      const ch = String.fromCharCode(CHAR_A + i);
      rackCounts[i]--;
      leftTiles.push({ letter: ch, isBlank: false });
      leftPart(partialWord + ch, child, row, anchorCol, limit - 1, leftTiles);
      leftTiles.pop();
      rackCounts[i]++;
    }

    if (rackCounts[26] > 0) {
      rackCounts[26]--;
      for (let i = 0; i < 26; i++) {
        const child = trie.getChild(trieNode, i);
        if (child === 0) continue;

        const ch = String.fromCharCode(CHAR_A + i);
        leftTiles.push({ letter: ch, isBlank: true });
        leftPart(partialWord + ch, child, row, anchorCol, limit - 1, leftTiles);
        leftTiles.pop();
      }
      rackCounts[26]++;
    }
  }

  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (!anchors[r][c]) continue;

      if (c > 0 && board[r][c - 1].letter !== null) {
        // Occupied prefix immediately to the left
        let startCol = c - 1;
        while (startCol > 0 && board[r][startCol - 1].letter !== null) {
          startCol--;
        }
        let prefix = '';
        for (let cc = startCol; cc < c; cc++) {
          prefix += board[r][cc].letter;
        }
        const prefixNode = trie.walk(0, prefix);
        if (prefixNode > 0) {
          extendRight(prefix, prefixNode, r, c, startCol, false, []);
        }
      } else {
        // Count empty non-anchor squares to the left
        let limit = 0;
        let cc = c - 1;
        while (cc >= 0 && board[r][cc].letter === null && !anchors[r][cc]) {
          limit++;
          cc--;
        }
        leftPart('', 0, r, c, limit, []);
      }
    }
  }
}

export function solveScrabble(
  board: Board,
  rack: RackTile[],
  trie: ScrabbleTrie,
  options: SolveOptions = {}
): SolveResult {
  const start = performance.now();
  const unassignedBlanks = findUnassignedBlanks(board);
  if (unassignedBlanks.length > 0) {
    return {
      moves: [],
      unassignedBlanks,
      elapsedMs: performance.now() - start,
    };
  }

  const rackCounts = new Int32Array(27);
  for (const tile of rack) {
    const ch = tile.letter.trim().toUpperCase();
    if (ch === '?') {
      rackCounts[26]++;
    } else if (ch.length === 1) {
      const idx = ch.charCodeAt(0) - CHAR_A;
      if (idx >= 0 && idx < 26) {
        rackCounts[idx]++;
      }
    }
  }

  const rawMoves: ScrabbleMove[] = [];
  generateHorizontalMoves(board, rackCounts, trie, 'H', rawMoves);

  const transposed = transposeBoard(board);
  generateHorizontalMoves(transposed, rackCounts, trie, 'V', rawMoves);

  // Deduplicate moves (e.g. if both real tile and blank could form the same word at the same spot, keep higher score)
  const bestByKey = new Map<string, ScrabbleMove>();
  for (const move of rawMoves) {
    const key = `${move.direction}:${move.row}:${move.col}:${move.word}`;
    const existing = bestByKey.get(key);
    if (!existing || move.score > existing.score) {
      bestByKey.set(key, move);
    }
  }

  const sorted = Array.from(bestByKey.values()).sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.word.localeCompare(b.word);
  });

  const maxResults = options.maxResults ?? 50;
  return {
    moves: sorted.slice(0, maxResults),
    unassignedBlanks: [],
    elapsedMs: performance.now() - start,
  };
}
