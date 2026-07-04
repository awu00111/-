/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { LucideIcon } from 'lucide-react';
import { motion } from 'motion/react';

interface DevicePinProps {
  id: string;
  x: string; // percentage, e.g. "25%"
  y: string; // percentage, e.g. "45%"
  icon: LucideIcon;
  label: string;
  value?: string | number;
  isActive?: boolean;
  colorClass?: string; // e.g. "text-amber-500 bg-amber-50 border-amber-200"
  pulseColor?: string; // e.g. "bg-amber-400"
  onClick?: () => void;
  statusText?: string;
  isOffline?: boolean;
}

export default function DevicePin({
  id,
  x,
  y,
  icon: Icon,
  label,
  value,
  isActive = false,
  colorClass = 'text-blue-500 bg-blue-50 border-blue-200',
  pulseColor = 'bg-blue-400',
  onClick,
  statusText,
  isOffline = false,
}: DevicePinProps) {
  return (
    <div
      id={`pin-${id}`}
      style={{ top: y, left: x }}
      className={`absolute flex flex-col items-center select-none z-20 group -translate-x-1/2 -translate-y-1/2 transition-opacity duration-300 ${
        isOffline ? 'opacity-60' : 'opacity-100'
      }`}
    >
      {/* Dynamic pulse ripple animation underneath */}
      {!isOffline && isActive && (
        <span className="absolute flex h-11 w-11 -top-0">
          <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-35 ${pulseColor}`}></span>
          <span className={`relative inline-flex rounded-full h-11 w-11 ${pulseColor} opacity-15`}></span>
        </span>
      )}

      {/* Interactive Map Pin Head */}
      <button
        onClick={onClick}
        className={`w-11 h-11 rounded-full flex items-center justify-center border shadow-md relative transition-all duration-300 cursor-pointer ${colorClass} ${
          isActive
            ? 'scale-110 shadow-lg border-opacity-80 ring-4 ring-white/60'
            : 'hover:scale-105 hover:shadow-md'
        }`}
      >
        <Icon className={`w-5 h-5 ${isActive && id === 'fan' ? 'animate-fan-spin' : ''}`} />
        
        {/* Connection status dot */}
        <span
          className={`absolute w-2.5 h-2.5 rounded-full border border-white top-0 right-0 ${
            isOffline ? 'bg-slate-400' : 'bg-emerald-500'
          }`}
        />
      </button>

      {/* Modern Popover Label */}
      <div className="mt-2 flex flex-col items-center">
        <div className="px-2.5 py-0.5 bg-slate-900/90 backdrop-blur-md text-white rounded-md text-[10px] font-semibold tracking-wider uppercase shadow-sm whitespace-nowrap">
          {label}
        </div>
        {value !== undefined && (
          <div className="mt-0.5 text-[11px] font-bold text-slate-700 bg-white/90 border border-slate-100 px-2 py-0.5 rounded-full shadow-sm flex items-center gap-1.5 backdrop-blur-sm">
            {isActive && !isOffline && (
              <span className={`w-1.5 h-1.5 rounded-full ${pulseColor} animate-pulse`} />
            )}
            <span>{value}</span>
            {statusText && (
              <span className="text-[9px] font-normal text-slate-400 border-l border-slate-150 pl-1">
                {statusText}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
