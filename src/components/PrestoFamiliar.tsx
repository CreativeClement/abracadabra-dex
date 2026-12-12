"use client";

import { useId } from "react";

/** Original vector familiar for AbraCadabra's sample observatory. */
export function PrestoFamiliarSvg({ size = 64 }: { size?: number }) {
  const id = useId().replace(/:/g, "");
  const sky = `${id}-sky`;
  const hat = `${id}-hat`;
  const wand = `${id}-wand`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 160 160"
      fill="none"
      role="img"
      aria-label="Presto, the black wizard cat, peeking from a rocket magician hat"
      className="shrink-0 drop-shadow-[0_0_22px_rgba(34,211,238,0.24)]"
    >
      <defs>
        <radialGradient id={sky} cx="0" cy="0" r="1" gradientTransform="translate(72 57) rotate(90) scale(82)">
          <stop stopColor="#20355F" />
          <stop offset="1" stopColor="#070B14" />
        </radialGradient>
        <linearGradient id={hat} x1="27" y1="112" x2="132" y2="149" gradientUnits="userSpaceOnUse">
          <stop stopColor="#22D3EE" />
          <stop offset="0.55" stopColor="#8B5CF6" />
          <stop offset="1" stopColor="#22D3EE" />
        </linearGradient>
        <linearGradient id={wand} x1="108" y1="84" x2="145" y2="34" gradientUnits="userSpaceOnUse">
          <stop stopColor="#8B5CF6" />
          <stop offset="1" stopColor="#DFFAFF" />
        </linearGradient>
      </defs>

      <circle cx="80" cy="80" r="76" fill={`url(#${sky})`} stroke="#22D3EE" strokeOpacity="0.55" strokeWidth="2" />
      <circle cx="80" cy="80" r="67" stroke="#8B5CF6" strokeOpacity="0.22" />
      <path d="M22 45H40M120 122H143M18 104H28" stroke="#22D3EE" strokeOpacity="0.5" strokeWidth="1.5" />
      <path d="M32 25V37M26 31H38M132 18V32M125 25H139M145 77V87M140 82H150" stroke="#DFFAFF" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="28" cy="70" r="2" fill="#8B5CF6" />
      <circle cx="128" cy="104" r="2" fill="#22D3EE" />

      {/* The familiar's pointed ears and midnight face. */}
      <path d="M44 70L43 31L62 51Q79 47 98 51L117 31L115 70Q121 93 105 105Q95 113 80 113Q65 113 55 105Q39 93 44 70Z" fill="#080E1B" stroke="#6F84AE" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M49 56L48 41L59 54M101 54L112 41L111 56" fill="#8B5CF6" fillOpacity="0.48" />
      <path d="M55 75Q66 67 76 76Q66 87 55 75ZM84 76Q94 67 105 75Q94 87 84 76Z" fill="#22D3EE" />
      <path d="M66 73L69 78M94 73L91 78" stroke="#07101E" strokeWidth="2" strokeLinecap="round" />
      <path d="M75 91L80 95L85 91L80 89Z" fill="#F3A4C9" />
      <path d="M80 95V99M80 99Q75 103 70 99M80 99Q85 103 90 99" stroke="#B8C6DA" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M57 91L36 88M57 96L36 97M103 91L124 88M103 96L124 97" stroke="#B8C6DA" strokeOpacity="0.72" strokeWidth="1.4" strokeLinecap="round" />

      {/* Magician's brim and the small rocket body. */}
      <path d="M38 107Q80 117 122 107L112 139Q81 151 48 139Z" fill="#111A34" stroke={`url(#${hat})`} strokeWidth="2.5" />
      <ellipse cx="80" cy="109" rx="54" ry="10" fill="#172443" stroke={`url(#${hat})`} strokeWidth="3" />
      <ellipse cx="80" cy="109" rx="38" ry="5" fill="#060A13" />
      <path d="M49 124Q80 132 111 124" stroke={`url(#${hat})`} strokeWidth="8" strokeLinecap="round" />
      <path d="M80 122L87 128L80 134L73 128Z" fill="#DDFBFF" />
      <path d="M58 143L51 154L72 146M102 143L109 154L88 146" fill="#8B5CF6" fillOpacity="0.64" />
      <path d="M72 148L80 159L88 148" fill="#22D3EE" fillOpacity="0.72" />

      {/* Wand and its starburst sit beside the cat, not over the eyes. */}
      <path d="M108 87L140 41" stroke={`url(#${wand})`} strokeWidth="4" strokeLinecap="round" />
      <path d="M143 25L147 36L157 40L147 44L143 55L139 44L129 40L139 36Z" fill="#DFFAFF" stroke="#22D3EE" strokeWidth="1.5" />
    </svg>
  );
}
