'use client';

import React from 'react';
import { X, Eraser } from 'lucide-react';
import type { BoardCell } from '@/lib/scrabble/types';
import { LETTER_SCORES } from '@/lib/scrabble/constants';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

interface CellEditorModalProps {
  row: number;
  col: number;
  cell: BoardCell;
  onUpdate: (next: BoardCell) => void;
  onClose: () => void;
}

export function CellEditorModal({
  row,
  col,
  cell,
  onUpdate,
  onClose,
}: CellEditorModalProps) {
  const coord = `${String.fromCharCode(65 + col)}${row + 1}`;
  const isUnassignedBlank = cell.isBlank && !cell.letter;

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/60 p-3 sm:items-center"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-4 text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold">Edit Square {coord}</h3>
            {isUnassignedBlank && (
              <p className="text-xs text-amber-400">
                Blank tile detected — tap the letter it represents
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Blank tile toggle */}
        <div className="mb-3 flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2">
          <div>
            <div className="text-xs font-medium text-slate-200">Blank Tile (0 pts)</div>
            <div className="text-[11px] text-slate-400">
              Toggle if this tile on the board is a blank
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              onUpdate({
                letter: cell.letter,
                isBlank: !cell.isBlank,
              })
            }
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              cell.isBlank
                ? 'bg-amber-400 text-slate-950'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            {cell.isBlank ? 'Blank: ON' : 'Blank: OFF'}
          </button>
        </div>

        {/* Letter Grid */}
        <div className="grid grid-cols-7 gap-1.5">
          {ALPHABET.map((letter) => {
            const active = cell.letter === letter;
            return (
              <button
                key={letter}
                type="button"
                onClick={() => {
                  onUpdate({ letter, isBlank: cell.isBlank });
                  onClose();
                }}
                className={`relative flex h-10 items-center justify-center rounded-lg text-sm font-bold transition active:scale-95 ${
                  active
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-amber-50 text-slate-900 hover:bg-amber-100'
                }`}
              >
                {letter}
                <span className="absolute bottom-0.5 right-1 text-[8px] opacity-70">
                  {cell.isBlank ? 0 : LETTER_SCORES[letter]}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => {
              onUpdate({ letter: null, isBlank: false });
              onClose();
            }}
            className="col-span-2 flex h-10 items-center justify-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/15 text-xs font-semibold text-rose-300 hover:bg-rose-500/25"
          >
            <Eraser className="h-3.5 w-3.5" />
            Clear
          </button>
        </div>
      </div>
    </div>
  );
}
