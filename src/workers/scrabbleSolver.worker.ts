import { buildTrieFromWords, ScrabbleTrie } from '../lib/scrabble/trie';
import { solveScrabble } from '../lib/scrabble/solver';
import type { Board, RackTile, ScrabbleMove, UnassignedBlankLocation } from '../lib/scrabble/types';

export type WorkerRequest =
  | { type: 'INIT'; dictionaryUrl: string }
  | { type: 'SOLVE'; requestId: number; board: Board; rack: RackTile[]; maxResults?: number };

export type WorkerResponse =
  | { type: 'READY'; wordCount: number; loadMs: number }
  | { type: 'ERROR'; message: string; requestId?: number }
  | {
      type: 'RESULT';
      requestId: number;
      moves: ScrabbleMove[];
      unassignedBlanks: UnassignedBlankLocation[];
      elapsedMs: number;
    };

let trie: ScrabbleTrie | null = null;

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;

  if (msg.type === 'INIT') {
    try {
      const start = performance.now();
      const res = await fetch(msg.dictionaryUrl);
      if (!res.ok) {
        throw new Error(`Failed to fetch dictionary (${res.status})`);
      }
      const text = await res.text();
      const words = text.split(/\r?\n/);
      trie = buildTrieFromWords(words);
      const response: WorkerResponse = {
        type: 'READY',
        wordCount: trie.wordCount,
        loadMs: performance.now() - start,
      };
      self.postMessage(response);
    } catch (err) {
      const response: WorkerResponse = {
        type: 'ERROR',
        message: err instanceof Error ? err.message : 'Failed to initialize dictionary',
      };
      self.postMessage(response);
    }
    return;
  }

  if (msg.type === 'SOLVE') {
    if (!trie) {
      const response: WorkerResponse = {
        type: 'ERROR',
        requestId: msg.requestId,
        message: 'Dictionary is still loading',
      };
      self.postMessage(response);
      return;
    }

    const result = solveScrabble(msg.board, msg.rack, trie, {
      maxResults: msg.maxResults ?? 30,
    });

    const response: WorkerResponse = {
      type: 'RESULT',
      requestId: msg.requestId,
      moves: result.moves,
      unassignedBlanks: result.unassignedBlanks,
      elapsedMs: result.elapsedMs,
    };
    self.postMessage(response);
  }
};
