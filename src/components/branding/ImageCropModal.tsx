"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Move, RotateCcw, ZoomIn, ZoomOut, Check } from "lucide-react";
import { Modal } from "@/components/ui/primitives";

export interface ImageCropModalProps {
  open: boolean;
  onClose: () => void;
  file: File | null;
  kind: "banner" | "logo" | "stamp";
  onConfirm: (blob: Blob, fileName: string) => Promise<void> | void;
}

const CONFIG = {
  banner: {
    title: "Crop & Preview Cover Banner",
    subtitle: "Drag to reposition and zoom to frame your page header photo (wide 4:1).",
    outW: 1600,
    outH: 400,
    aspectClass: "aspect-[4/1]",
    preserveAlpha: false,
    defaultFit: "cover" as const,
  },
  logo: {
    title: "Crop & Preview Company Logo",
    subtitle: "Supports transparent PNG and JPG. Drag to center and adjust zoom.",
    outW: 512,
    outH: 512,
    aspectClass: "aspect-square max-w-[280px]",
    preserveAlpha: true,
    defaultFit: "contain" as const,
  },
  stamp: {
    title: "Crop & Preview Official Company Stamp",
    subtitle: "Transparent PNG recommended (JPG also supported). Adjust framing before saving.",
    outW: 512,
    outH: 512,
    aspectClass: "aspect-square max-w-[280px]",
    preserveAlpha: true,
    defaultFit: "contain" as const,
  },
};

export function ImageCropModal({ open, onClose, file, kind, onConfirm }: ImageCropModalProps) {
  const cfg = CONFIG[kind];
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 }); // normalized relative to output canvas px
  const [removeWhiteBg, setRemoveWhiteBg] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [saving, setSaving] = useState(false);
  const [prevFileKey, setPrevFileKey] = useState("");
  const fileKey = open && file ? `${file.name}:${file.size}:${file.lastModified}` : "";
  if (fileKey !== prevFileKey) {
    setPrevFileKey(fileKey);
    if (!fileKey) setLoaded(false);
  }
  const dragStartRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  useEffect(() => {
    if (!open || !file) {
      imgRef.current = null;
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      imgRef.current = img;
      setZoom(1);
      setOffset({ x: 0, y: 0 });
      setRemoveWhiteBg(false);
      setLoaded(true);
    };
    img.src = url;
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [open, file]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    canvas.width = cfg.outW;
    canvas.height = cfg.outH;
    ctx.clearRect(0, 0, cfg.outW, cfg.outH);

    if (!cfg.preserveAlpha) {
      ctx.fillStyle = "#123524";
      ctx.fillRect(0, 0, cfg.outW, cfg.outH);
    }

    const scaleX = cfg.outW / img.naturalWidth;
    const scaleY = cfg.outH / img.naturalHeight;
    const baseScale =
      cfg.defaultFit === "cover" ? Math.max(scaleX, scaleY) : Math.min(scaleX, scaleY);
    const drawW = img.naturalWidth * baseScale * zoom;
    const drawH = img.naturalHeight * baseScale * zoom;
    const dx = (cfg.outW - drawW) / 2 + offset.x;
    const dy = (cfg.outH - drawH) / 2 + offset.y;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, dx, dy, drawW, drawH);

    if (cfg.preserveAlpha && removeWhiteBg) {
      const imageData = ctx.getImageData(0, 0, cfg.outW, cfg.outH);
      const data = imageData.data;
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        if (r > 235 && g > 235 && b > 235) {
          data[i + 3] = 0;
        } else if (r > 210 && g > 210 && b > 210) {
          const avg = (r + g + b) / 3;
          const factor = Math.max(0, (235 - avg) / 25);
          data[i + 3] = Math.round(data[i + 3] * factor);
        }
      }
      ctx.putImageData(imageData, 0, 0);
    }
  }, [cfg.defaultFit, cfg.outH, cfg.outW, cfg.preserveAlpha, offset.x, offset.y, removeWhiteBg, zoom]);

  useEffect(() => {
    if (loaded) draw();
  }, [loaded, draw]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    dragStartRef.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragging || !dragStartRef.current || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const ratio = cfg.outW / Math.max(rect.width, 1);
    const dx = (e.clientX - dragStartRef.current.x) * ratio;
    const dy = (e.clientY - dragStartRef.current.y) * ratio;
    setOffset({ x: dragStartRef.current.ox + dx, y: dragStartRef.current.oy + dy });
  };

  const handlePointerUp = () => {
    setDragging(false);
    dragStartRef.current = null;
  };

  const handleSave = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setSaving(true);
    try {
      draw();
      const mime = cfg.preserveAlpha ? "image/png" : "image/jpeg";
      const ext = cfg.preserveAlpha ? "png" : "jpg";
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), mime, 0.92)
      );
      if (!blob) throw new Error("Could not process image.");
      await onConfirm(blob, `${kind}-${Date.now()}.${ext}`);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={cfg.title}
      subtitle={cfg.subtitle}
      maxWidth={kind === "banner" ? "max-w-2xl" : "max-w-md"}
    >
      <div className="space-y-4">
        <div className="flex flex-col items-center">
          <div
            className={`relative w-full overflow-hidden rounded-xl border-2 border-dashed border-forest-700/40 ${
              cfg.preserveAlpha ? "bg-checkerboard" : "bg-forest-950"
            } ${cfg.aspectClass}`}
          >
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className={`h-full w-full touch-none select-none ${
                dragging ? "cursor-grabbing" : "cursor-grab"
              }`}
            />
            {!loaded && (
              <div className="absolute inset-0 flex items-center justify-center text-xs text-ink-500">
                Loading preview...
              </div>
            )}
          </div>
          <p className="mt-2 flex items-center gap-1.5 text-xs text-ink-500">
            <Move className="h-3.5 w-3.5" />
            Drag image to reposition inside the frame
          </p>
        </div>

        {/* Zoom control */}
        <div className="flex items-center gap-3 rounded-xl border border-cream-200 bg-cream-50 px-3.5 py-2.5">
          <ZoomOut className="h-4 w-4 text-ink-500" />
          <input
            type="range"
            min={0.5}
            max={3}
            step={0.05}
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            className="h-1.5 flex-1 accent-forest-900"
            aria-label="Zoom image"
          />
          <ZoomIn className="h-4 w-4 text-ink-500" />
          <span className="w-12 text-right font-mono text-xs font-semibold text-ink-700 tabular-nums">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setOffset({ x: 0, y: 0 });
            }}
            className="rounded-lg border border-cream-300 bg-white p-1.5 text-ink-600 hover:bg-cream-100"
            title="Reset crop"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>

        {cfg.preserveAlpha && (
          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-cream-200 bg-cream-50 px-3.5 py-2.5 text-xs text-ink-700">
            <input
              type="checkbox"
              checked={removeWhiteBg}
              onChange={(e) => setRemoveWhiteBg(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded accent-forest-900"
            />
            <span>
              <strong className="font-semibold text-ink-900">
                Make white background transparent
              </strong>{" "}
              (useful for scanned JPG company stamps or logos on white paper)
            </span>
          </label>
        )}

        <div className="flex items-center justify-end gap-2.5 border-t border-cream-200 pt-3">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-xl border border-cream-300 bg-white px-4 py-2 text-sm font-semibold text-ink-700 hover:bg-cream-100"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={!loaded || saving}
            className="inline-flex items-center gap-1.5 rounded-xl bg-forest-900 px-4 py-2 text-sm font-semibold text-white hover:bg-forest-800 disabled:opacity-60"
          >
            <Check className="h-4 w-4" />
            {saving ? "Uploading..." : "Save & Apply"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
