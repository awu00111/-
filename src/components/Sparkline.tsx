/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useMemo } from 'react';

interface SparklineProps {
  data: number[];
  color: string;
  fillColor?: string;
  className?: string;
}

export default function Sparkline({ data, color, fillColor, className = '' }: SparklineProps) {
  const points = useMemo(() => {
    if (data.length < 2) return '';
    const width = 140;
    const height = 36;
    const min = Math.min(...data);
    const max = Math.max(...data);
    const range = max - min || 1;
    const padding = 2;

    return data
      .map((val, i) => {
        const x = padding + (i / (data.length - 1)) * (width - padding * 2);
        const y = height - padding - ((val - min) / range) * (height - padding * 2);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }, [data]);

  const pathData = useMemo(() => {
    if (data.length < 2) return '';
    const width = 140;
    const height = 36;
    const min = Math.min(...data);
    const max = Math.max(...data);
    const range = max - min || 1;
    const padding = 2;

    const startX = padding;
    const startY = height;
    const endX = width - padding;
    const endY = height;

    const mainPoints = data
      .map((val, i) => {
        const x = padding + (i / (data.length - 1)) * (width - padding * 2);
        const y = height - padding - ((val - min) / range) * (height - padding * 2);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' L ');

    return `M ${startX.toFixed(1)},${startY.toFixed(1)} L ${mainPoints} L ${endX.toFixed(1)},${endY.toFixed(1)} Z`;
  }, [data]);

  if (data.length < 2) {
    return <div className={`h-9 w-full ${className}`} />;
  }

  const uniqueId = useMemo(() => `spark-grad-${Math.random().toString(36).substr(2, 9)}`, []);

  return (
    <div className={`h-9 w-full relative overflow-hidden select-none ${className}`}>
      <svg
        viewBox="0 0 140 36"
        className="w-full h-full"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id={uniqueId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={fillColor || color} stopOpacity={0.25} />
            <stop offset="100%" stopColor={fillColor || color} stopOpacity={0.0} />
          </linearGradient>
        </defs>

        {/* Gradient Area Fill */}
        <path
          d={pathData}
          fill={`url(#${uniqueId})`}
          stroke="none"
        />

        {/* Crisp Line */}
        <polyline
          points={points}
          fill="none"
          stroke={color}
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}
