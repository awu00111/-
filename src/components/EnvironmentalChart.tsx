/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import { ChartDataPoint } from '../types';

interface EnvironmentalChartProps {
  data: ChartDataPoint[];
}

export default function EnvironmentalChart({ data }: EnvironmentalChartProps) {
  const [activeMetrics, setActiveMetrics] = useState({
    temp: true,
    humi: false,
    ntc: true,
    light: false,
  });

  const width = 500;
  const height = 180;
  const padding = { top: 15, right: 15, bottom: 25, left: 35 };

  // Generate curves
  const curves = useMemo(() => {
    if (data.length < 2) return null;

    // Helper to calculate SVG coordinate for a metric
    const getCoordinates = (
      key: 'temp' | 'humi' | 'ntc' | 'light',
      minVal: number,
      maxVal: number
    ) => {
      const range = maxVal - minVal || 1;
      return data.map((d, i) => {
        const x = padding.left + (i / (data.length - 1)) * (width - padding.left - padding.right);
        // Get raw value
        const val = d[key];
        const y = height - padding.bottom - ((val - minVal) / range) * (height - padding.top - padding.bottom);
        return { x, y, value: val, time: d.time };
      });
    };

    // Limits for axes
    const tempPoints = getCoordinates('temp', -10, 50);
    const humiPoints = getCoordinates('humi', 0, 100);
    const ntcPoints = getCoordinates('ntc', -10, 80);
    const lightPoints = getCoordinates('light', 0, 4095);

    const makePath = (points: { x: number; y: number }[]) => {
      if (points.length === 0) return '';
      return `M ${points[0].x.toFixed(1)},${points[0].y.toFixed(1)} ` +
        points.slice(1).map(p => `L ${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    };

    const makeAreaPath = (points: { x: number; y: number }[]) => {
      if (points.length === 0) return '';
      const startX = points[0].x;
      const startY = height - padding.bottom;
      const endX = points[points.length - 1].x;
      const endY = height - padding.bottom;
      
      const linePath = points.map(p => `L ${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
      return `M ${startX.toFixed(1)},${startY.toFixed(1)} ${linePath} L ${endX.toFixed(1)},${endY.toFixed(1)} Z`;
    };

    return {
      temp: { points: tempPoints, line: makePath(tempPoints), area: makeAreaPath(tempPoints) },
      humi: { points: humiPoints, line: makePath(humiPoints), area: makeAreaPath(humiPoints) },
      ntc: { points: ntcPoints, line: makePath(ntcPoints), area: makeAreaPath(ntcPoints) },
      light: { points: lightPoints, line: makePath(lightPoints), area: makeAreaPath(lightPoints) },
    };
  }, [data]);

  const toggleMetric = (metric: 'temp' | 'humi' | 'ntc' | 'light') => {
    setActiveMetrics((prev) => ({
      ...prev,
      [metric]: !prev[metric],
    }));
  };

  return (
    <div className="w-full h-full flex flex-col justify-between">
      {/* Metrics Legend Filters */}
      <div className="flex flex-wrap items-center gap-3 select-none mb-3">
        <button
          onClick={() => toggleMetric('temp')}
          className={`px-3 py-1.5 rounded-full text-xs font-semibold border flex items-center gap-2 transition-all cursor-pointer ${
            activeMetrics.temp
              ? 'bg-orange-50 border-orange-200 text-orange-600 shadow-sm'
              : 'bg-white border-slate-100 text-slate-400 opacity-60 hover:opacity-100'
          }`}
        >
          <span className="w-2.5 h-2.5 rounded-full bg-orange-500 inline-block" />
          <span>房间温度 (C)</span>
        </button>

        <button
          onClick={() => toggleMetric('humi')}
          className={`px-3 py-1.5 rounded-full text-xs font-semibold border flex items-center gap-2 transition-all cursor-pointer ${
            activeMetrics.humi
              ? 'bg-sky-50 border-sky-200 text-sky-600 shadow-sm'
              : 'bg-white border-slate-100 text-slate-400 opacity-60 hover:opacity-100'
          }`}
        >
          <span className="w-2.5 h-2.5 rounded-full bg-sky-500 inline-block" />
          <span>房间湿度 (%)</span>
        </button>

        <button
          onClick={() => toggleMetric('ntc')}
          className={`px-3 py-1.5 rounded-full text-xs font-semibold border flex items-center gap-2 transition-all cursor-pointer ${
            activeMetrics.ntc
              ? 'bg-emerald-50 border-emerald-200 text-emerald-600 shadow-sm'
              : 'bg-white border-slate-100 text-slate-400 opacity-60 hover:opacity-100'
          }`}
        >
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" />
          <span>室外环境温度 (C)</span>
        </button>

        <button
          onClick={() => toggleMetric('light')}
          className={`px-3 py-1.5 rounded-full text-xs font-semibold border flex items-center gap-2 transition-all cursor-pointer ${
            activeMetrics.light
              ? 'bg-amber-50 border-amber-200 text-amber-600 shadow-sm'
              : 'bg-white border-slate-100 text-slate-400 opacity-60 hover:opacity-100'
          }`}
        >
          <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" />
          <span>环境光照 (Lxs)</span>
        </button>
      </div>

      {/* Main Chart Canvas Area */}
      <div className="flex-1 min-h-[160px] relative">
        {data.length < 2 ? (
          <div className="absolute inset-0 flex items-center justify-center text-slate-400 text-xs italic font-semibold">
            等待数据以绘制环境趋势图...
          </div>
        ) : (
          <svg className="w-full h-full" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
            <defs>
              <linearGradient id="grad-temp" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#f97316" stopOpacity="0.15" />
                <stop offset="100%" stopColor="#f97316" stopOpacity="0.0" />
              </linearGradient>
              <linearGradient id="grad-humi" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#0ea5e9" stopOpacity="0.15" />
                <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0.0" />
              </linearGradient>
              <linearGradient id="grad-ntc" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#10b981" stopOpacity="0.15" />
                <stop offset="100%" stopColor="#10b981" stopOpacity="0.0" />
              </linearGradient>
              <linearGradient id="grad-light" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.15" />
                <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.0" />
              </linearGradient>
            </defs>

            {/* Grid Lines */}
            <line
              x1={padding.left}
              y1={padding.top}
              x2={width - padding.right}
              y2={padding.top}
              stroke="#f1f5f9"
              strokeWidth="1"
            />
            <line
              x1={padding.left}
              y1={(height - padding.bottom + padding.top) / 2}
              x2={width - padding.right}
              y2={(height - padding.bottom + padding.top) / 2}
              stroke="#f1f5f9"
              strokeWidth="1"
            />
            <line
              x1={padding.left}
              y1={height - padding.bottom}
              x2={width - padding.right}
              y2={height - padding.bottom}
              stroke="#e2e8f0"
              strokeWidth="1.5"
            />

            {/* X-Axis ticks */}
            <text x={padding.left} y={height - 8} fill="#94a3b8" fontSize="9" textAnchor="middle" fontFamily="monospace">
              {data[0]?.time || ''}
            </text>
            <text x={width / 2} y={height - 8} fill="#94a3b8" fontSize="9" textAnchor="middle" fontFamily="monospace">
              {data[Math.floor(data.length / 2)]?.time || ''}
            </text>
            <text x={width - padding.right} y={height - 8} fill="#94a3b8" fontSize="9" textAnchor="right" fontFamily="monospace">
              {data[data.length - 1]?.time || ''}
            </text>

            {/* Axis Labels */}
            <text x={padding.left - 8} y={padding.top + 4} fill="#cbd5e1" fontSize="8" textAnchor="end" fontWeight="bold">
              MAX
            </text>
            <text x={padding.left - 8} y={height - padding.bottom + 2} fill="#cbd5e1" fontSize="8" textAnchor="end" fontWeight="bold">
              MIN
            </text>

            {/* Render Plots */}
            {curves && activeMetrics.temp && (
              <>
                <path d={curves.temp.area} fill="url(#grad-temp)" />
                <path d={curves.temp.line} fill="none" stroke="#f97316" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" />
              </>
            )}

            {curves && activeMetrics.humi && (
              <>
                <path d={curves.humi.area} fill="url(#grad-humi)" />
                <path d={curves.humi.line} fill="none" stroke="#0ea5e9" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" />
              </>
            )}

            {curves && activeMetrics.ntc && (
              <>
                <path d={curves.ntc.area} fill="url(#grad-ntc)" />
                <path d={curves.ntc.line} fill="none" stroke="#10b981" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" />
              </>
            )}

            {curves && activeMetrics.light && (
              <>
                <path d={curves.light.area} fill="url(#grad-light)" />
                <path d={curves.light.line} fill="none" stroke="#f59e0b" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" />
              </>
            )}
          </svg>
        )}
      </div>
    </div>
  );
}
