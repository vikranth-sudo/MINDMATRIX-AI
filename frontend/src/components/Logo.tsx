import React from 'react';

export const Logo: React.FC<{ compact?: boolean }> = ({ compact = false }) => (
  <div className="flex items-center gap-2.5 select-none">
    <div className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 via-violet-500 to-cyan-500 p-[1.5px] shadow-lg shadow-indigo-500/20">
      <div className="flex h-full w-full items-center justify-center rounded-[10px] bg-slate-950">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="url(#mmGrad)" strokeWidth="1.9">
          <defs>
            <linearGradient id="mmGrad" x1="0" y1="0" x2="24" y2="24" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#818cf8" />
              <stop offset="50%" stopColor="#a78bfa" />
              <stop offset="100%" stopColor="#22d3ee" />
            </linearGradient>
          </defs>
          <path d="M12 3L20 7.5V16.5L12 21L4 16.5V7.5L12 3Z" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="12" cy="12" r="2.5" />
          <path d="M12 3V9.5M12 14.5V21M4 7.5L9.8 10.8M14.2 13.2L20 16.5M20 7.5L14.2 10.8M9.8 13.2L4 16.5" strokeLinecap="round" />
        </svg>
      </div>
    </div>
    {!compact && (
      <div className="flex flex-col leading-none">
        <span className="text-sm font-bold tracking-tight text-slate-900 dark:text-white">
          MINDMATRIX <span className="text-indigo-500 dark:text-indigo-400">AI</span>
        </span>
        <span className="text-[10px] font-medium tracking-wider text-slate-500 dark:text-slate-400 uppercase mt-0.5">
          Multimodal Intelligence
        </span>
      </div>
    )}
  </div>
);
