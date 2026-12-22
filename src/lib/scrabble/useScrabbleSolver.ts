'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Board, RackTile, ScrabbleMove, UnassignedBlankLocation } from './types';
import type { WorkerRequest, WorkerResponse } from '@/workers/scrabbleSolver.worker';

export interface SolverState {
  ready: boolean;
  wordCount: number;
  solving: boolean;
  moves: ScrabbleMove[];
  unassignedBlanks: UnassignedBlankLocation[];
  elapsedMs: number | null;
  error: string | null;
}

export function useScrabbleSolver() {
  const workerRef = useRef<Worker | null>(null);
  const requestIdRef = useRef(0);

  const [state, setState] = useState<SolverState>({
    ready: false,
    wordCount: 0,
    solving: false,
    moves: [],
    unassignedBlanks: [],
    elapsedMs: null,
    error: null,
  });

  useEffect(() => {
    const worker = new Worker(
      new URL('../../workers/scrabbleSolver.worker.ts', import.meta.url),
      { type: 'module' }
    );
    workerRef.current = worker;

    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const msg = event.data;
      if (msg.type === 'READY') {
        setState((prev) => ({
          ...prev,
          ready: true,
          wordCount: msg.wordCount,
          error: null,
        }));
      } else if (msg.type === 'RESULT') {
        if (msg.requestId !== requestIdRef.current) return;
        setState((prev) => ({
          ...prev,
          solving: false,
          moves: msg.moves,
          unassignedBlanks: msg.unassignedBlanks,
          elapsedMs: msg.elapsedMs,
          error: null,
        }));
      } else if (msg.type === 'ERROR') {
        if (msg.requestId !== undefined && msg.requestId !== requestIdRef.current) return;
        setState((prev) => ({
          ...prev,
          solving: false,
          error: msg.message,
        }));
      }
    };

    const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
    const initMsg: WorkerRequest = {
      type: 'INIT',
      dictionaryUrl: `${basePath}/dictionaries/twl06.txt`,
    };
    worker.postMessage(initMsg);

    return () => {
      worker.terminate();
      workerRef.current = null;
    };
  }, []);

  const solve = useCallback((board: Board, rack: RackTile[], maxResults = 30) => {
    const worker = workerRef.current;
    if (!worker) return;
    const reqId = ++requestIdRef.current;
    setState((prev) => ({ ...prev, solving: true, error: null }));
    const msg: WorkerRequest = {
      type: 'SOLVE',
      requestId: reqId,
      board,
      rack,
      maxResults,
    };
    worker.postMessage(msg);
  }, []);

  const clearMoves = useCallback(() => {
    setState((prev) => ({
      ...prev,
      moves: [],
      unassignedBlanks: [],
      elapsedMs: null,
    }));
  }, []);

  return {
    ...state,
    solve,
    clearMoves,
  };
}
