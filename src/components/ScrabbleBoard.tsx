'use client';

import React from 'react';
import { BOARD_SIZE, BONUS_GRID, LETTER_SCORES } from '@/lib/scrabble/constants';
import type { Board, BonusType, ScrabbleMove } from '@/lib/scrabble/types';

interface ScrabbleBoardProps {
  board: Board;
  selectedMove: ScrabbleMove | null;
  activeCell: { row: number; col: number } | null;
  onCellClick: (row: number, col: number) => void;
}

function getBonusStyle(bonus: BonusType): { bg: string; label: string } {
  switch (bonus) {
    case 'TW':
      return { bg: 'bg-rose-600 text-white', label: 'TW' };
    case 'DW':
      return { bg: 'bg-rose-300 text-rose-950', label: 'DW' };
    case 'TL':
      return { bg: 'bg-sky-600 text-white', label: 'TL' };
    case 'DL':
      return { bg: 'bg-sky-200 text-sky-950', label: 'DL' };
    case 'CENTER':
      return { bg: 'bg-rose-300 text-rose-950', label: '★' };
    default:
      return { bg: 'bg-emerald-950/35 text-emerald-200/40', label: '' };
  }
}

export function ScrabbleBoard({
  board,
  selectedMove,
  activeCell,
  onCellClick,
}: ScrabbleBoardProps) {
  const previewMap = new Map<string, { letter: string; isBlank: boolean }>();
  if (selectedMove) {
    for (const pt of selectedMove.tilesPlaced) {
      previewMap.set(`${pt.row},${pt.col}`, { letter: pt.letter, isBlank: pt.isBlank });
    }
  }

  return (
    <div className="mx-auto w-full max-w-[480px] select-none">
      <div className="grid aspect-square grid-cols-15 gap-[2px] rounded-xl border-2 border-slate-700 bg-slate-800 p-1 shadow-xl">
        {Array.from({ length: BOARD_SIZE }).map((_, r) =>
          Array.from({ length: BOARD_SIZE }).map((__, c) => {
            const cell = board[r][c];
            const preview = previewMap.get(`${r},${c}`);
            const bonus = BONUS_GRID[r][c];
            const { bg, label } = getBonusStyle(bonus);
            const isSelected = activeCell?.row === r && activeCell?.col === c;
            const isUnassignedBlank = cell.isBlank && !cell.letter;

            return (
              <button
                key={`${r}-${c}`}
                type="button"
                onClick={() => onCellClick(r, c)}
                aria-label={`Row ${r + 1} Column ${c + 1}`}
                className={`relative flex aspect-square items-center justify-center rounded-[3px] text-[10px] font-bold transition-transform active:scale-95 ${
                  isSelected ? 'ring-2 ring-white z-10' : ''
                } ${
                  preview
                    ? 'bg-emerald-400 text-slate-950 shadow-sm ring-1 ring-emerald-200'
                    : isUnassignedBlank
                      ? 'animate-pulse bg-amber-400 text-slate-950 ring-2 ring-amber-200'
                      : cell.letter
                        ? cell.isBlank
                          ? 'bg-amber-100 text-amber-900 ring-1 ring-amber-400/70'
                          : 'bg-amber-50 text-slate-900 shadow-sm'
                        : bg
                }`}
              >
                {preview ? (
                  <>
                    <span className="text-[11px] leading-none sm:text-xs">
                      {preview.letter}
                    </span>
                    <span className="absolute bottom-[1px] right-[2px] text-[6px] leading-none opacity-80">
                      {preview.isBlank ? 0 : LETTER_SCORES[preview.letter]}
                    </span>
                  </>
                ) : isUnassignedBlank ? (
                  <span className="text-xs font-extrabold">?</span>
                ) : cell.letter ? (
                  <>
                    <span
                      className={`text-[11px] leading-none sm:text-xs ${
                        cell.isBlank ? 'italic underline decoration-amber-600/60' : ''
                      }`}
                    >
                      {cell.letter}
                    </span>
                    <span className="absolute bottom-[1px] right-[2px] text-[6px] leading-none opacity-70">
                      {cell.isBlank ? 0 : LETTER_SCORES[cell.letter]}
                    </span>
                  </>
                ) : (
                  <span className="text-[8px] leading-none sm:text-[9px]">{label}</span>
                )}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
