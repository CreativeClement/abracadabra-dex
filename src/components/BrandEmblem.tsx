"use client";

import { useState } from "react";
import Image from "next/image";
import { X, Copy, Check } from "lucide-react";

/**
 * High-definition 128x128 cel-shaded Magic Top Hat & White Rabbit SVG Crest
 * styled in the Raydium LaunchLab electric cyan-to-violet palette.
 */
export function MagicHatRabbitSvg({ size = 44 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 128 128"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0"
    >
      <defs>
        <linearGradient id="abraRimGrad" x1="12" y1="12" x2="116" y2="116" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#22D1F8" />
          <stop offset="50%" stopColor="#4E89F6" />
          <stop offset="100%" stopColor="#8C6EEF" />
        </linearGradient>
        <linearGradient id="abraBandGrad" x1="36" y1="80" x2="92" y2="88" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#22D1F8" />
          <stop offset="100%" stopColor="#8C6EEF" />
        </linearGradient>
      </defs>
      {/* Circular Midnight Crest */}
      <circle cx="64" cy="64" r="59" fill="#0B1022" stroke="url(#abraRimGrad)" strokeWidth="3.5" />
      <circle cx="64" cy="64" r="52" stroke="#22D1F8" strokeOpacity="0.18" strokeWidth="1" />

      {/* 4-Point Crisp Sparkles */}
      <path d="M26 36L28.5 41.5L34 44L28.5 46.5L26 52L23.5 46.5L18 44L23.5 41.5L26 36Z" fill="#22D1F8" />
      <path d="M103 30L105 34.5L109.5 36.5L105 38.5L103 43L101 38.5L96.5 36.5L101 34.5L103 30Z" fill="#8C6EEF" />
      <path d="M99 58L100.5 61L103.5 62.5L100.5 64L99 67L97.5 64L94.5 62.5L97.5 61L99 58Z" fill="#22D196" />

      {/* Rabbit Ears (Tall Left + Angled Right) */}
      <path
        d="M47 50C43 32 43 17 50 15C56 13 59 28 58 48Z"
        fill="#FFFFFF"
        stroke="#090B14"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path d="M49.5 45C47 33 47.5 22 50.8 21C53.5 20 55 30 54.5 44Z" fill="#F472B6" />
      <path
        d="M69 49C73 30 82 18 88 21C93 24 85 38 78 52Z"
        fill="#FFFFFF"
        stroke="#090B14"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path d="M72.5 47C76 34 81.5 25 84.8 26.5C87.5 28 82.5 38 76.5 48Z" fill="#F472B6" />

      {/* Sculpted Rabbit Head */}
      <path
        d="M42 62C42 47 51 40 64 40C77 40 86 47 86 62C86 71 79 76 64 76C49 76 42 71 42 62Z"
        fill="#FFFFFF"
        stroke="#090B14"
        strokeWidth="3"
      />
      {/* Cel-Shaded Rim Shadow */}
      <path d="M45 63C46 70 53 73.5 64 73.5C75 73.5 82 70 83 63C78 68 50 68 45 63Z" fill="#D6E2F5" />

      {/* Emerald/Cyan Eyes + Catchlights */}
      <ellipse cx="55" cy="56" rx="4.2" ry="5" fill="#090B14" />
      <ellipse cx="55" cy="56.5" rx="2.6" ry="3.2" fill="#22D196" />
      <circle cx="53.8" cy="54.5" r="1.3" fill="#FFFFFF" />

      <ellipse cx="73" cy="56" rx="4.2" ry="5" fill="#090B14" />
      <ellipse cx="73" cy="56.5" rx="2.6" ry="3.2" fill="#22D196" />
      <circle cx="71.8" cy="54.5" r="1.3" fill="#FFFFFF" />

      {/* Nose & Whiskers */}
      <path d="M61 62.5L67 62.5L64 66.2Z" fill="#E879F9" stroke="#090B14" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M64 66.2V69.5M60.5 69.5Q64 71.5 67.5 69.5" stroke="#090B14" strokeWidth="2" strokeLinecap="round" />
      <path d="M37 59H45M38 64H45M83 59H91M83 64H90" stroke="#090B14" strokeWidth="2" strokeLinecap="round" />

      {/* Upside-Down Magician Top Hat */}
      <ellipse cx="64" cy="75" rx="34" ry="8.5" fill="#182040" stroke="#090B14" strokeWidth="3" />
      <ellipse cx="64" cy="75" rx="24" ry="5" fill="#090B14" />
      <path
        d="M41 77L46 108C46 112 54 115 64 115C74 115 82 112 82 108L87 77Z"
        fill="#131A35"
        stroke="#090B14"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      {/* Left Metallic Bevel Highlight */}
      <path d="M45 79L49.5 108.5L55 110L51.5 79.5Z" fill="#283358" />
      {/* Cyan-Violet Ribbon Band + Diamond Buckle */}
      <path d="M42.2 84L43.5 92C51 95 77 95 84.5 92L85.8 84C77 87 51 87 42.2 84Z" fill="url(#abraBandGrad)" stroke="#090B14" strokeWidth="2.2" />
      <path d="M64 83.5L68.5 88.5L64 93.5L59.5 88.5Z" fill="#22D1F8" stroke="#090B14" strokeWidth="1.8" />

      {/* Rabbit Paws Gripping Hat Brim */}
      <ellipse cx="46" cy="75.5" rx="6.5" ry="4.5" fill="#FFFFFF" stroke="#090B14" strokeWidth="2.5" />
      <path d="M44 74.5V78M47.5 74.5V78" stroke="#090B14" strokeWidth="1.6" strokeLinecap="round" />
      <ellipse cx="82" cy="75.5" rx="6.5" ry="4.5" fill="#FFFFFF" stroke="#090B14" strokeWidth="2.5" />
      <path d="M80.5 74.5V78M84 74.5V78" stroke="#090B14" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function BrandEmblemButton({ size = 44 }: { size?: number }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="Abracadabra emblem"
        className="rounded-full hover:scale-105 transition focus:outline-none"
      >
        <span className="block overflow-hidden rounded-xl" style={{ width: size, height: size }}><Image src="/brand/abracadabra-mascot.webp" alt="Abracadabra black cat magician logo" width={size} height={size} className="scale-[1.35]" /></span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="launch-card max-w-sm w-full p-6 space-y-4 text-center relative">
            <button
              onClick={() => setOpen(false)}
              className="absolute top-3.5 right-3.5 text-slate-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="flex justify-center">
              <Image src="/brand/abracadabra-mascot.webp" alt="Abracadabra black cat magician logo" width={160} height={160} className="rounded-2xl" />
            </div>
            <div>
              <h3 className="font-bold text-base">Abracadabra</h3>
              <p className="text-xs text-slate-400 mt-1">
                Your black cat magician mascot.
              </p>
            </div>
            <button
              onClick={() => {
                navigator.clipboard?.writeText("Abracadabra LaunchLab");
                setCopied(true);
                setTimeout(() => setCopied(false), 1600);
              }}
              className="w-full py-2.5 rounded-xl text-xs font-mono launch-cta flex items-center justify-center gap-1.5"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copied ? "Name copied" : "Copy name"}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
