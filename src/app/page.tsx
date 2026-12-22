'use client';

import React, { useMemo, useState } from 'react';
import { Camera, RotateCcw, Sparkles, Loader2, AlertTriangle } from 'lucide-react';
import { cloneBoard, createEmptyBoard } from '@/lib/scrabble/constants';
import { findUnassignedBlanks } from '@/lib/scrabble/solver';
import type { Board, BoardCell, RackTile, ScrabbleMove } from '@/lib/scrabble/types';
import { useScrabbleSolver } from '@/lib/scrabble/useScrabbleSolver';
import { ScrabbleBoard } from '@/components/ScrabbleBoard';
import { CellEditorModal } from '@/components/CellEditorModal';
import { RackEditor } from '@/components/RackEditor';
import { MoveList } from '@/components/MoveList';
import { CameraCapture } from '@/components/CameraCapture';

export default function HomePage() {
  const [board, setBoard] = useState<Board>(() => createEmptyBoard());
  const [rack, setRack] = useState<RackTile[]>([]);
  const [activeCell, setActiveCell] = useState<{ row: number; col: number } | null>(null);
  const [selectedMove, setSelectedMove] = useState<ScrabbleMove | null>(null);
  const [cameraMode, setCameraMode] = useState<'board' | 'rack' | null>(null);
  const [scanBanner, setScanBanner] = useState<string | null>(null);

  const solver = useScrabbleSolver();

  const unassignedBlanks = useMemo(() => findUnassignedBlanks(board), [board]);

  const handleCellUpdate = (row: number, col: number, next: BoardCell) => {
    setBoard((prev) => {
      const copy = cloneBoard(prev);
      copy[row][col] = next;
      return copy;
    });
    setSelectedMove(null);
    solver.clearMoves();
  };

  const handleSolve = () => {
    setSelectedMove(null);
    solver.solve(board, rack, 30);
  };

  const handleApplyMove = (move: ScrabbleMove) => {
    setBoard((prev) => {
      const copy = cloneBoard(prev);
      for (const pt of move.tilesPlaced) {
        copy[pt.row][pt.col] = {
          letter: pt.letter,
          isBlank: pt.isBlank,
        };
      }
      return copy;
    });

    // Remove used tiles from rack
    setRack((prev) => {
      const remaining = [...prev];
      for (const pt of move.tilesPlaced) {
        const targetChar = pt.isBlank ? '?' : pt.letter;
        const idx = remaining.findIndex((t) => t.letter === targetChar);
        if (idx !== -1) {
          remaining.splice(idx, 1);
        }
      }
      return remaining;
    });

    setSelectedMove(null);
    solver.clearMoves();
  };

  const handleResetBoard = () => {
    setBoard(createEmptyBoard());
    setSelectedMove(null);
    setScanBanner(null);
    solver.clearMoves();
  };

  const canSolve =
    solver.ready && !solver.solving && rack.length > 0 && unassignedBlanks.length === 0;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <div>
            <h1 className="text-lg font-bold tracking-tight text-white">
              Scrabble Solver
            </h1>
            <p className="text-[11px] text-slate-400">
              {solver.ready
                ? `NWL/TWL · ${solver.wordCount.toLocaleString()} words ready`
                : 'Loading NWL/TWL dictionary...'}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCameraMode('board')}
              className="flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 shadow hover:bg-emerald-400 active:scale-95"
            >
              <Camera className="h-4 w-4" />
              Scan Board
            </button>
            <button
              type="button"
              onClick={handleResetBoard}
              className="rounded-xl border border-slate-800 bg-slate-900 p-2 text-slate-400 hover:text-white"
              title="Clear board"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-3 py-4 sm:px-4 sm:py-6">
        {scanBanner && (
          <div className="mb-4 flex items-center justify-between rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
            <span>{scanBanner}</span>
            <button
              type="button"
              onClick={() => setScanBanner(null)}
              className="ml-3 text-emerald-400 hover:underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {unassignedBlanks.length > 0 && (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-amber-500/50 bg-amber-500/15 px-3.5 py-2.5 text-xs text-amber-200">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
              <span>
                <strong>
                  {unassignedBlanks.length} blank tile
                  {unassignedBlanks.length > 1 ? 's' : ''}
                </strong>{' '}
                on the board need{unassignedBlanks.length === 1 ? 's' : ''} a letter
                assigned. Tap the pulsing <strong>?</strong> square to verify.
              </span>
            </div>
            <button
              type="button"
              onClick={() =>
                setActiveCell({
                  row: unassignedBlanks[0].row,
                  col: unassignedBlanks[0].col,
                })
              }
              className="shrink-0 rounded-lg bg-amber-400 px-2.5 py-1 font-semibold text-slate-950"
            >
              Verify
            </button>
          </div>
        )}

        <div className="grid gap-5 lg:grid-cols-[1fr_380px] lg:items-start">
          {/* Board Section */}
          <section className="space-y-2">
            <ScrabbleBoard
              board={board}
              selectedMove={selectedMove}
              activeCell={activeCell}
              onCellClick={(row, col) => setActiveCell({ row, col })}
            />
            <p className="text-center text-[11px] text-slate-500">
              Tap any square to add, edit, or mark a blank tile
            </p>
          </section>

          {/* Controls & Moves Section */}
          <section className="space-y-4">
            <RackEditor
              rack={rack}
              onChange={(next) => {
                setRack(next);
                setSelectedMove(null);
                solver.clearMoves();
              }}
              onScanRack={() => setCameraMode('rack')}
            />

            <button
              type="button"
              disabled={!canSolve}
              onClick={handleSolve}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-3.5 text-sm font-bold text-slate-950 shadow-lg transition hover:bg-emerald-400 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
            >
              {solver.solving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Finding Best Move...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Find Best Move
                </>
              )}
            </button>

            {solver.error && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
                {solver.error}
              </div>
            )}

            <MoveList
              moves={solver.moves}
              selectedMove={selectedMove}
              unassignedBlanks={
                solver.unassignedBlanks.length > 0
                  ? solver.unassignedBlanks
                  : unassignedBlanks
              }
              elapsedMs={solver.elapsedMs}
              solving={solver.solving}
              onSelectMove={setSelectedMove}
              onApplyMove={handleApplyMove}
              onJumpToCell={(row, col) => setActiveCell({ row, col })}
            />
          </section>
        </div>
      </main>

      {/* Cell Editor Modal */}
      {activeCell && (
        <CellEditorModal
          row={activeCell.row}
          col={activeCell.col}
          cell={board[activeCell.row][activeCell.col]}
          onUpdate={(next) => handleCellUpdate(activeCell.row, activeCell.col, next)}
          onClose={() => setActiveCell(null)}
        />
      )}

      {/* Camera Capture Overlay */}
      {cameraMode && (
        <CameraCapture
          mode={cameraMode}
          onClose={() => setCameraMode(null)}
          onBoardScanned={(scannedBoard, stats) => {
            setBoard(scannedBoard);
            setSelectedMove(null);
            solver.clearMoves();
            setScanBanner(
              `Detected ${stats.tilesDetected} tile${stats.tilesDetected === 1 ? '' : 's'}${
                stats.blanksDetected > 0
                  ? ` (${stats.blanksDetected} blank${stats.blanksDetected === 1 ? '' : 's'} to verify)`
                  : ''
              }. Tap any square to adjust.`
            );
          }}
          onRackScanned={(scannedRack) => {
            setRack(scannedRack);
            setSelectedMove(null);
            solver.clearMoves();
          }}
        />
      )}
    </div>
  );
}
