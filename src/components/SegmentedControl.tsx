/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { motion } from 'motion/react';

interface SegmentOption {
  label: string;
  value: any;
}

interface SegmentedControlProps {
  options: SegmentOption[];
  value: any;
  onChange: (value: any) => void;
  accentColor?: string; // Tailwind class like "bg-blue-500" or "bg-amber-500"
  textColor?: string; // Active text color
}

export default function SegmentedControl({
  options,
  value,
  onChange,
  accentColor = 'bg-blue-500',
  textColor = 'text-white',
}: SegmentedControlProps) {
  return (
    <div className="relative flex p-1 bg-white/30 backdrop-blur-sm rounded-xl select-none w-fit border border-white/30 shadow-inner">
      {options.map((opt) => {
        const isActive = opt.value === value;
        return (
          <button
            key={opt.value}
            id={`btn-opt-${opt.value}`}
            onClick={() => onChange(opt.value)}
            className={`relative px-4 py-1.5 text-xs font-semibold rounded-lg transition-colors duration-200 cursor-pointer z-10 ${
              isActive ? `${textColor}` : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            {isActive && (
              <motion.div
                layoutId="active-pill"
                transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                className={`absolute inset-0 rounded-lg -z-10 shadow-sm ${accentColor}`}
              />
            )}
            <span className="relative z-20">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
