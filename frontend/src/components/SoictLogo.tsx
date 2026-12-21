'use client';

import React from 'react';

export function SoictLogo({
  variant = 'light',
  size = 'md',
}: {
  variant?: 'light' | 'crimson';
  size?: 'sm' | 'md' | 'lg';
}) {
  const dim = size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-12 w-12' : 'h-10 w-10';
  const isLight = variant === 'light';

  return (
    <div
      className={`relative flex shrink-0 items-center justify-center rounded-xl shadow-sm ${dim} ${
        isLight
          ? 'bg-white/15 ring-1 ring-white/30 backdrop-blur-sm'
          : 'bg-gradient-to-br from-[#8C1524] to-[#C02135] ring-1 ring-[#A11B2C]/30'
      }`}
    >
      <svg
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="h-[72%] w-[72%]"
        aria-label="SoICT - HUST Emblem"
      >
        {/* Shield outline inspired by HUST / SoICT academic crest */}
        <path
          d="M24 4L40 10V23.5C40 33.4 33.1 40.9 24 44C14.9 40.9 8 33.4 8 23.5V10L24 4Z"
          stroke="#FFFFFF"
          strokeWidth="2.6"
          strokeLinejoin="round"
          fill="rgba(255,255,255,0.12)"
        />
        {/* Iconic Bách Khoa Parabol / Arch + Digital Circuit nodes */}
        <path
          d="M16 30.5V22.5C16 18.08 19.58 14.5 24 14.5C28.42 14.5 32 18.08 32 22.5V30.5"
          stroke="#FFFFFF"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <path
          d="M24 14.5V33"
          stroke="#FDE047"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <circle cx="24" cy="22.5" r="2.6" fill="#FDE047" />
        <circle cx="16" cy="30.5" r="2" fill="#FFFFFF" />
        <circle cx="32" cy="30.5" r="2" fill="#FFFFFF" />
      </svg>
    </div>
  );
}
