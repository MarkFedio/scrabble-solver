'use client';

import React, { useState } from 'react';
import { Camera, Plus, X, Trash2 } from 'lucide-react';
import { LETTER_SCORES } from '@/lib/scrabble/constants';
import type { RackTile } from '@/lib/scrabble/types';

interface RackEditorProps {
  rack: RackTile[];
  onChange: (next: RackTile[]) => void;
  onScanRack: () => void;
}

export function RackEditor({ rack, onChange, onScanRack }: RackEditorProps) {
  const [inputVal, setInputVal] = useState('');

  const handleTextSubmit = (raw: string) => {
    const cleaned = raw
      .toUpperCase()
      .replace(/[^A-Z?]/g, '')
      .slice(0, 7);
    const next: RackTile[] = cleaned.split('').map((letter, idx) => ({
      id: `rack-${Date.now()}-${idx}`,
      letter,
    }));
    onChange(next);
    setInputVal('');
  };

  const handleRemoveTile = (id: string) => {
    onChange(rack.filter((t) => t.id !== id));
  };

  const handleAddBlank = () => {
    if (rack.length >= 7) return;
    onChange([...rack, { id: `rack-${Date.now()}`, letter: '?' }]);
  };

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-3.5 shadow-lg">
      <div className="mb-2.5 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-white">Your Tiles ({rack.length}/7)</h2>
          <p className="text-[11px] text-slate-400">
            Scan your rack or type letters (use <code className="text-amber-300">?</code> for
            blank)
          </p>
        </div>
        <button
          type="button"
          onClick={onScanRack}
          className="flex items-center gap-1.5 rounded-xl bg-amber-400 px-3 py-2 text-xs font-semibold text-slate-950 shadow hover:bg-amber-300 active:scale-95"
        >
          <Camera className="h-3.5 w-3.5" />
          Scan Rack
        </button>
      </div>

      {/* Tile Rack Display */}
      <div className="mb-3 flex min-h-[52px] items-center justify-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950/70 p-2">
        {rack.length === 0 ? (
          <span className="text-xs text-slate-500">No tiles yet — scan or type below</span>
        ) : (
          rack.map((tile) => (
            <button
              key={tile.id}
              type="button"
              onClick={() => handleRemoveTile(tile.id)}
              title="Tap to remove"
              className={`group relative flex h-11 w-10 items-center justify-center rounded-lg text-base font-bold shadow transition hover:scale-105 active:scale-95 ${
                tile.letter === '?'
                  ? 'border border-amber-400/70 bg-amber-200 text-amber-950'
                  : 'bg-amber-50 text-slate-900'
              }`}
            >
              {tile.letter}
              <span className="absolute bottom-0.5 right-1 text-[9px] font-semibold opacity-70">
                {LETTER_SCORES[tile.letter] ?? 0}
              </span>
              <span className="absolute -right-1 -top-1 hidden h-4 w-4 items-center justify-center rounded-full bg-rose-500 text-white group-hover:flex">
                <X className="h-2.5 w-2.5" />
              </span>
            </button>
          ))
        )}
      </div>

      {/* Quick Type Input */}
      <div className="flex items-center gap-2">
        <input
          type="text"
          maxLength={7}
          value={inputVal}
          onChange={(e) => {
            const val = e.target.value.toUpperCase().replace(/[^A-Z?]/g, '');
            setInputVal(val);
            if (val.length > 0) {
              const next: RackTile[] = val.split('').map((letter, idx) => ({
                id: `rack-${idx}-${letter}`,
                letter,
              }));
              onChange(next);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleTextSubmit(inputVal);
          }}
          placeholder="Type rack (e.g. RETINA?)"
          className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm uppercase tracking-wider text-white placeholder:normal-case placeholder:tracking-normal placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
        />
        <button
          type="button"
          onClick={handleAddBlank}
          disabled={rack.length >= 7}
          className="flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-2.5 py-2 text-xs font-medium text-amber-300 hover:bg-slate-700 disabled:opacity-40"
          title="Add blank tile"
        >
          <Plus className="h-3.5 w-3.5" />?
        </button>
        {rack.length > 0 && (
          <button
            type="button"
            onClick={() => {
              onChange([]);
              setInputVal('');
            }}
            className="rounded-xl border border-slate-800 bg-slate-800/60 p-2 text-slate-400 hover:text-rose-400"
            title="Clear rack"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}
