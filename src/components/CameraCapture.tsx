'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Upload, RotateCcw, Check, X, Loader2 } from 'lucide-react';
import { computeHomographyDstToSrc, type QuadCorners } from '@/lib/vision/homography';
import {
  scanBoardFromImage,
  scanRackFromImage,
  type BoardScanProgress,
} from '@/lib/vision/ocr';
import type { Board, RackTile } from '@/lib/scrabble/types';

interface CameraCaptureProps {
  mode: 'board' | 'rack';
  onClose: () => void;
  onBoardScanned?: (board: Board, stats: { tilesDetected: number; blanksDetected: number }) => void;
  onRackScanned?: (rack: RackTile[]) => void;
}

export function CameraCapture({
  mode,
  onClose,
  onBoardScanned,
  onRackScanned,
}: CameraCaptureProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewContainerRef = useRef<HTMLDivElement | null>(null);
  const sourceCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const loupeCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [cameraError, setCameraError] = useState<string | null>(null);
  const [capturedUrl, setCapturedUrl] = useState<string | null>(null);
  const [imageDims, setImageDims] = useState<{ w: number; h: number } | null>(null);
  const [imageData, setImageData] = useState<ImageData | null>(null);

  // Normalized corner coordinates [0..1] in image space: TL, TR, BR, BL
  const [corners, setCorners] = useState<QuadCorners>(() =>
    mode === 'board'
      ? [
          { x: 0.1, y: 0.15 },
          { x: 0.9, y: 0.15 },
          { x: 0.9, y: 0.85 },
          { x: 0.1, y: 0.85 },
        ]
      : [
          { x: 0.08, y: 0.38 },
          { x: 0.92, y: 0.38 },
          { x: 0.92, y: 0.62 },
          { x: 0.08, y: 0.62 },
        ]
  );
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [progress, setProgress] = useState<BoardScanProgress | null>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (capturedUrl) return;

    let cancelled = false;
    async function startCamera() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          setCameraError('Camera API unavailable. Use the Upload / Native Camera button below.');
          return;
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1920 },
            height: { ideal: 1920 },
          },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      } catch {
        if (!cancelled) {
          setCameraError(
            'Could not access live camera. You can still take or upload a photo below.'
          );
        }
      }
    }

    startCamera();
    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [capturedUrl, stopCamera]);

  const loadBitmapToImageData = useCallback((source: HTMLImageElement | HTMLVideoElement, w: number, h: number) => {
    // Cap max dimension at 1400px for fast mobile processing
    const maxDim = 1400;
    const scale = Math.min(1, maxDim / Math.max(w, h));
    const targetW = Math.round(w * scale);
    const targetH = Math.round(h * scale);

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(source, 0, 0, targetW, targetH);

    const data = ctx.getImageData(0, 0, targetW, targetH);
    sourceCanvasRef.current = canvas;
    setImageDims({ w: targetW, h: targetH });
    setImageData(data);
    setCapturedUrl(canvas.toDataURL('image/jpeg', 0.9));

    // Set sensible initial corners centered on the image
    if (mode === 'board') {
      const side = Math.min(targetW, targetH) * 0.78;
      const x0 = (targetW - side) / 2 / targetW;
      const x1 = (targetW + side) / 2 / targetW;
      const y0 = (targetH - side) / 2 / targetH;
      const y1 = (targetH + side) / 2 / targetH;
      setCorners([
        { x: x0, y: y0 },
        { x: x1, y: y0 },
        { x: x1, y: y1 },
        { x: x0, y: y1 },
      ]);
    } else {
      setCorners([
        { x: 0.08, y: 0.36 },
        { x: 0.92, y: 0.36 },
        { x: 0.92, y: 0.64 },
        { x: 0.08, y: 0.64 },
      ]);
    }
  }, [mode]);

  const handleCaptureFrame = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    loadBitmapToImageData(video, video.videoWidth, video.videoHeight);
    stopCamera();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      loadBitmapToImageData(img, img.naturalWidth, img.naturalHeight);
      URL.revokeObjectURL(url);
      stopCamera();
    };
    img.src = url;
  };

  const handleRetake = () => {
    setCapturedUrl(null);
    setImageData(null);
    setImageDims(null);
    setProgress(null);
    setScanError(null);
    sourceCanvasRef.current = null;
  };

  // Render 3.5x magnifying loupe whenever dragging a corner handle
  useEffect(() => {
    if (draggingIdx === null || !sourceCanvasRef.current || !loupeCanvasRef.current || !imageDims) {
      return;
    }
    const loupe = loupeCanvasRef.current;
    const ctx = loupe.getContext('2d');
    if (!ctx) return;

    const loupeSize = 128;
    const zoom = 3;
    const srcSpan = loupeSize / zoom;
    const corner = corners[draggingIdx];
    const cx = corner.x * imageDims.w;
    const cy = corner.y * imageDims.h;

    ctx.clearRect(0, 0, loupeSize, loupeSize);
    ctx.fillStyle = '#020617';
    ctx.fillRect(0, 0, loupeSize, loupeSize);

    ctx.drawImage(
      sourceCanvasRef.current,
      cx - srcSpan / 2,
      cy - srcSpan / 2,
      srcSpan,
      srcSpan,
      0,
      0,
      loupeSize,
      loupeSize
    );

    // Draw the two quad edges meeting at this corner inside the loupe
    const prevIdx = (draggingIdx + 3) % 4;
    const nextIdx = (draggingIdx + 1) % 4;
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.85)';
    ctx.lineWidth = 1.5;
    for (const neighborIdx of [prevIdx, nextIdx]) {
      const n = corners[neighborIdx];
      const dx = (n.x * imageDims.w - cx) * zoom;
      const dy = (n.y * imageDims.h - cy) * zoom;
      ctx.beginPath();
      ctx.moveTo(loupeSize / 2, loupeSize / 2);
      ctx.lineTo(loupeSize / 2 + dx, loupeSize / 2 + dy);
      ctx.stroke();
    }

    // Draw precision crosshair
    const mid = loupeSize / 2;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(mid - 16, mid);
    ctx.lineTo(mid - 4, mid);
    ctx.moveTo(mid + 4, mid);
    ctx.lineTo(mid + 16, mid);
    ctx.moveTo(mid, mid - 16);
    ctx.lineTo(mid, mid - 4);
    ctx.moveTo(mid, mid + 4);
    ctx.lineTo(mid, mid + 16);
    ctx.stroke();

    ctx.fillStyle = '#34d399';
    ctx.beginPath();
    ctx.arc(mid, mid, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }, [draggingIdx, corners, imageDims]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingIdx === null || !previewContainerRef.current) return;
    const rect = previewContainerRef.current.getBoundingClientRect();
    const nx = Math.max(0.01, Math.min(0.99, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0.01, Math.min(0.99, (e.clientY - rect.top) / rect.height));
    setCorners((prev) => {
      const next = [...prev] as QuadCorners;
      next[draggingIdx] = { x: nx, y: ny };
      return next;
    });
  };

  const handleScan = async () => {
    if (!imageData || !imageDims) return;
    setScanning(true);
    setScanError(null);
    try {
      const pixelQuad: QuadCorners = [
        { x: corners[0].x * imageDims.w, y: corners[0].y * imageDims.h },
        { x: corners[1].x * imageDims.w, y: corners[1].y * imageDims.h },
        { x: corners[2].x * imageDims.w, y: corners[2].y * imageDims.h },
        { x: corners[3].x * imageDims.w, y: corners[3].y * imageDims.h },
      ];

      if (mode === 'board' && onBoardScanned) {
        const result = await scanBoardFromImage(imageData, pixelQuad, setProgress);
        onBoardScanned(result.board, {
          tilesDetected: result.tilesDetected,
          blanksDetected: result.blanksDetected,
        });
      } else if (mode === 'rack' && onRackScanned) {
        const rack = await scanRackFromImage(imageData, pixelQuad, setProgress);
        onRackScanned(rack);
      }
      onClose();
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Scan failed. Please try again.');
    } finally {
      setScanning(false);
    }
  };

  // Compute perspective-accurate grid lines inside the draggable corner quad
  const gridLines: { x1: number; y1: number; x2: number; y2: number }[] = [];
  if (capturedUrl) {
    try {
      const cols = mode === 'board' ? 15 : 7;
      const rows = mode === 'board' ? 15 : 1;
      const H = computeHomographyDstToSrc(cols, rows, corners);
      const mapPt = (gx: number, gy: number) => {
        const d = H[6] * gx + H[7] * gy + H[8];
        return {
          x: ((H[0] * gx + H[1] * gy + H[2]) / d) * 100,
          y: ((H[3] * gx + H[4] * gy + H[5]) / d) * 100,
        };
      };
      for (let c = 1; c < cols; c++) {
        const p1 = mapPt(c, 0);
        const p2 = mapPt(c, rows);
        gridLines.push({ x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y });
      }
      for (let r = 1; r < rows; r++) {
        const p1 = mapPt(0, r);
        const p2 = mapPt(cols, r);
        gridLines.push({ x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y });
      }
    } catch {
      // Ignore degenerate quads while dragging
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-950 text-white">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
        <div>
          <h2 className="text-base font-semibold">
            {mode === 'board' ? 'Scan Scrabble Board' : 'Scan Your Tile Rack'}
          </h2>
          <p className="text-xs text-slate-400">
            {!capturedUrl
              ? mode === 'board'
                ? 'Align the 15×15 grid inside the square guide'
                : 'Center your 7 tiles inside the horizontal bar'
              : 'Drag the 4 corners to match the outer edges'}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-2 text-slate-300 hover:bg-slate-800"
          aria-label="Close camera"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Main Viewport */}
      <div className="relative flex flex-1 items-center justify-center overflow-hidden bg-black p-3">
        {!capturedUrl ? (
          <div className="relative flex h-full w-full items-center justify-center">
            {!cameraError ? (
              <>
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="max-h-full max-w-full rounded-xl object-contain"
                />
                {/* Alignment Guide Overlay */}
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  {mode === 'board' ? (
                    <div className="aspect-square w-[80%] max-w-[360px] rounded-lg border-2 border-emerald-400/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]" />
                  ) : (
                    <div className="h-24 w-[88%] max-w-[400px] rounded-lg border-2 border-amber-400/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]">
                      <div className="grid h-full w-full grid-cols-7 divide-x divide-amber-400/40">
                        {Array.from({ length: 7 }).map((_, idx) => (
                          <div key={idx} />
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="max-w-sm rounded-xl border border-slate-800 bg-slate-900 p-5 text-center">
                <p className="text-sm text-slate-300">{cameraError}</p>
              </div>
            )}
          </div>
        ) : (
          <div
            ref={previewContainerRef}
            onPointerMove={handlePointerMove}
            onPointerUp={() => setDraggingIdx(null)}
            onPointerCancel={() => setDraggingIdx(null)}
            className="relative inline-block max-h-full max-w-full touch-none select-none"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={capturedUrl}
              alt="Captured"
              className="block max-h-[70vh] max-w-full rounded-lg object-contain"
              draggable={false}
            />

            {/* Quad + Perspective Grid Overlay SVG */}
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 h-full w-full"
            >
              <polygon
                points={corners.map((c) => `${c.x * 100},${c.y * 100}`).join(' ')}
                fill="rgba(16, 185, 129, 0.1)"
                stroke="#34d399"
                strokeWidth="0.6"
              />
              {gridLines.map((line, i) => (
                <line
                  key={i}
                  x1={line.x1}
                  y1={line.y1}
                  x2={line.x2}
                  y2={line.y2}
                  stroke="rgba(52, 211, 153, 0.5)"
                  strokeWidth="0.25"
                />
              ))}
            </svg>

            {/* Draggable Corner Handles */}
            {corners.map((corner, idx) => {
              const isDragging = draggingIdx === idx;
              return (
                <button
                  key={idx}
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                    setDraggingIdx(idx);
                  }}
                  style={{
                    left: `${corner.x * 100}%`,
                    top: `${corner.y * 100}%`,
                  }}
                  className={`absolute -ml-4 -mt-4 flex h-8 w-8 items-center justify-center rounded-full border-2 border-white text-[10px] font-bold shadow-lg transition-transform ${
                    isDragging
                      ? 'scale-110 bg-emerald-400/20'
                      : 'bg-emerald-500/85'
                  }`}
                >
                  {isDragging ? (
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
                  ) : (
                    ['TL', 'TR', 'BR', 'BL'][idx]
                  )}
                </button>
              );
            })}

            {/* Magnifying Loupe (positioned away from the dragged corner) */}
            {draggingIdx !== null && (
              <div
                className={`pointer-events-none fixed left-1/2 z-50 -translate-x-1/2 flex flex-col items-center gap-1 ${
                  corners[draggingIdx].y < 0.4 ? 'bottom-28' : 'top-20'
                }`}
              >
                <div className="overflow-hidden rounded-full border-2 border-emerald-400 bg-slate-950 shadow-2xl ring-2 ring-black/60">
                  <canvas
                    ref={loupeCanvasRef}
                    width={128}
                    height={128}
                    className="block h-32 w-32"
                  />
                </div>
                <span className="rounded-full bg-slate-900/90 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-300 shadow">
                  {['Top-Left', 'Top-Right', 'Bottom-Right', 'Bottom-Left'][draggingIdx]}
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Controls */}
      <div className="border-t border-slate-800 bg-slate-900 px-4 py-4">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleFileChange}
          className="hidden"
        />

        {!capturedUrl ? (
          <div className="flex items-center justify-center gap-4">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm font-medium text-slate-200 hover:bg-slate-700"
            >
              <Upload className="h-4 w-4" />
              Upload / Photo
            </button>
            {!cameraError && (
              <button
                type="button"
                onClick={handleCaptureFrame}
                className="flex items-center gap-2 rounded-xl bg-emerald-500 px-6 py-3 text-sm font-semibold text-slate-950 shadow-lg hover:bg-emerald-400"
              >
                <Camera className="h-5 w-5" />
                Capture
              </button>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {scanError && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-center text-xs text-rose-300">
                {scanError}
              </div>
            )}
            {scanning && progress && (
              <div className="flex items-center justify-center gap-2 text-xs text-emerald-300">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>
                  {progress.stage === 'warping' && 'Rectifying perspective...'}
                  {progress.stage === 'classifying' && 'Detecting tiles & blanks...'}
                  {progress.stage === 'ocr' &&
                    `Reading letters (${progress.done}/${progress.total})...`}
                </span>
              </div>
            )}
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                disabled={scanning}
                onClick={handleRetake}
                className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-50"
              >
                <RotateCcw className="h-4 w-4" />
                Retake
              </button>
              <button
                type="button"
                disabled={scanning}
                onClick={handleScan}
                className="flex items-center gap-2 rounded-xl bg-emerald-500 px-6 py-3 text-sm font-semibold text-slate-950 shadow-lg hover:bg-emerald-400 disabled:opacity-50"
              >
                {scanning ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Check className="h-4 w-4" />
                )}
                {scanning ? 'Scanning...' : 'Scan Tiles'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
