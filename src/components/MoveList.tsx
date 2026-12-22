'use client';

import React from 'react';
import { AlertTriangle, CheckCircle2, Sparkles } from 'lucide-react';
import type { ScrabbleMove, UnassignedBlankLocation } from '@/lib/scrabble/types';

interface MoveListProps {
  moves: ScrabbleMove[];
  selectedMove: ScrabbleMove | null;
  unassignedBlanks: UnassignedBlankLocation[];
  elapsedMs: number | null;
  solving: boolean;
  onSelectMove: (move: ScrabbleMove) => void;
  onApplyMove: (move: ScrabbleMove) => void;
  onJumpToCell: (row: number, col: number) => void;
}

export function MoveList({
  moves,
  selectedMove,
  unassignedBlanks,
  elapsedMs,
  solving,
  onSelectMove,
  onApplyMove,
  onJumpToCell,
}: MoveListProps) {
  if (unassignedBlanks.length > 0) {
    const first = unassignedBlanks[0];
    const coord = `${String.fromCharCode(65 + first.col)}${first.row + 1}`;
    return (
      <div className="rounded-2xl border border-amber-500/50 bg-amber-500/10 p-4 text-amber-200">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
          <div className="flex-1">
            <h3 className="text-sm font-semibold text-amber-300">
              {unassignedBlanks.length} Blank Tile{unassignedBlanks.length > 1 ? 's' : ''} Need
              Verification
            </h3>
            <p className="mt-1 text-xs text-amber-200/80">
              A blank tile on the board has no printed letter. Tap it to specify which letter
              it represents before finding moves.
            </p>
            <button
              type="button"
              onClick={() => onJumpToCell(first.row, first.col)}
              className="mt-3 rounded-xl bg-amber-400 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-300"
            >
              Assign Blank at {coord}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (solving) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 text-center text-sm text-slate-400">
        Computing optimal moves...
      </div>
    );
  }

  if (moves.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 text-center text-xs text-slate-400">
        Tap <span className="font-semibold text-emerald-400">Find Best Move</span> once your
        board and rack are ready.
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-3.5 shadow-lg">
      <div className="mb-2.5 flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <Sparkles className="h-4 w-4 text-emerald-400" />
          <h2 className="text-sm font-semibold text-white">Top Moves</h2>
        </div>
        {elapsedMs !== null && (
          <span className="text-[11px] text-slate-400">
            {moves.length} shown · {elapsedMs.toFixed(1)} ms
          </span>
        )}
      </div>

      <div className="max-h-[340px] space-y-1.5 overflow-y-auto pr-1">
        {moves.map((move, idx) => {
          const isSelected =
            selectedMove?.word === move.word &&
            selectedMove?.row === move.row &&
            selectedMove?.col === move.col &&
            selectedMove?.direction === move.direction;
          const coord = `${String.fromCharCode(65 + move.col)}${move.row + 1}`;

          return (
            <div
              key={`${move.direction}-${move.row}-${move.col}-${move.word}-${idx}`}
              onClick={() => onSelectMove(move)}
              className={`flex cursor-pointer items-center justify-between rounded-xl border px-3 py-2.5 transition ${
                isSelected
                  ? 'border-emerald-400 bg-emerald-500/15'
                  : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-slate-500">#{idx + 1}</span>
                  <span className="font-mono text-base font-bold tracking-wide text-white">
                    {move.word}
                  </span>
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-slate-300">
                    {coord} {move.direction === 'H' ? '→' : '↓'}
                  </span>
                  {move.tilesPlaced.length === 7 && (
                    <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                      BINGO +50
                    </span>
                  )}
                </div>
                {move.crossWords.length > 0 && (
                  <p className="mt-0.5 truncate text-[11px] text-slate-400">
                    Cross: {move.crossWords.join(', ')}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2.5">
                <div className="text-right">
                  <div className="text-lg font-extrabold text-emerald-400">{move.score}</div>
                  <div className="text-[10px] text-slate-500">pts</div>
                </div>
                {isSelected && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onApplyMove(move);
                    }}
                    className="flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                    title="Commit this move to the board"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Play
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
