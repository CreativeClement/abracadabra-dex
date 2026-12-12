"use client";

import { useEffect, useRef, useState } from "react";

interface Candle {
  open: number;
  high: number;
  low: number;
  close: number;
}

export function OhlcvChart({ basePrice }: { basePrice: number }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [tf, setTf] = useState<"1s" | "1m" | "5m">("1m");
  const [candles, setCandles] = useState<Candle[]>([]);

  useEffect(() => {
    let p = basePrice;
    const seeded: Candle[] = [];
    for (let i = 0; i < 42; i++) {
      const open = p;
      const delta = p * (Math.random() * 0.09 - 0.04);
      const close = Math.max(basePrice * 0.4, open + delta);
      const high = Math.max(open, close) * (1 + Math.random() * 0.025);
      const low = Math.min(open, close) * (1 - Math.random() * 0.025);
      seeded.push({ open, high, low, close });
      p = close;
    }
    setCandles(seeded);
  }, [basePrice, tf]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !candles.length) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle LaunchLab grid
    ctx.strokeStyle = "rgba(148, 163, 184, 0.08)";
    ctx.lineWidth = 1;
    for (let i = 1; i < 5; i++) {
      const y = (h / 5) * i;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    const highs = candles.map((c) => c.high);
    const lows = candles.map((c) => c.low);
    const maxP = Math.max(...highs);
    const minP = Math.min(...lows);
    const span = Math.max(maxP - minP, 1e-9);
    const pad = 18;
    const step = (w - pad * 2) / candles.length;

    const toY = (val: number) => pad + ((maxP - val) / span) * (h - pad * 2);

    candles.forEach((c, idx) => {
      const x = pad + idx * step + step * 0.5;
      const bull = c.close >= c.open;
      const color = bull ? "#22D196" : "#FF4EA3";

      ctx.strokeStyle = color;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x, toY(c.high));
      ctx.lineTo(x, toY(c.low));
      ctx.stroke();

      const yTop = toY(Math.max(c.open, c.close));
      const yBot = toY(Math.min(c.open, c.close));
      const bodyH = Math.max(2.5, yBot - yTop);
      ctx.fillStyle = color;
      ctx.fillRect(x - step * 0.3, yTop, step * 0.6, bodyH);
    });
  }, [candles]);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between px-1">
        <div className="text-xs font-mono text-slate-400">
          Sample OHLCV • simulated price{" "}
          <span className="text-launch-cyan font-bold">
            {(candles[candles.length - 1]?.close ?? basePrice).toFixed(6)} SOL
          </span>
        </div>
        <div className="flex items-center gap-1 font-mono text-[11px]">
          {(["1s", "1m", "5m"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTf(t)}
              className={`px-2.5 py-0.5 rounded ${
                tf === t
                  ? "bg-launch-cyan/20 text-launch-cyan border border-launch-cyan/40"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>
      <canvas
        ref={canvasRef}
        width={820}
        height={290}
        className="w-full h-[270px] rounded-xl bg-navy-950/90 border border-white/5"
      />
    </div>
  );
}
