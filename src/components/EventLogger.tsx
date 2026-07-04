/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { Terminal, Trash2, ArrowDown, Copy, Check, Filter } from 'lucide-react';
import { LogEntry } from '../types';

interface EventLoggerProps {
  logs: LogEntry[];
  onClear: () => void;
  isConnected: boolean;
  portName?: string;
}

export default function EventLogger({ logs, onClear, isConnected, portName }: EventLoggerProps) {
  const [filter, setFilter] = useState<'all' | 'tx' | 'rx' | 'info' | 'err'>('all');
  const [copied, setCopied] = useState(false);
  const logEndRef = useRef<HTMLDivElement>(null);

  // Auto scroll logic
  useEffect(() => {
    if (logEndRef.current) {
      logEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs, filter]);

  const filteredLogs = logs.filter((log) => {
    if (filter === 'all') return true;
    return log.type === filter;
  });

  const handleCopy = () => {
    const textToCopy = logs
      .map((log) => `[${log.timestamp}] [${log.type.toUpperCase()}] ${log.text}`)
      .join('\n');
    navigator.clipboard.writeText(textToCopy);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="w-full glass-panel rounded-2xl overflow-hidden shadow-lg shadow-slate-200/10 flex flex-col h-[280px]">
      {/* Logger Header */}
      <div className="px-5 py-3.5 bg-white/20 border-b border-white/20 flex items-center justify-between select-none">
        <div className="flex items-center gap-2.5">
          <div className="flex gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-400 inline-block" />
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400 inline-block" />
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 inline-block" />
          </div>
          <div className="w-px h-4 bg-slate-200 mx-1" />
          <div className="flex items-center gap-2 text-slate-700 font-medium text-xs font-mono">
            <Terminal className="w-3.5 h-3.5 text-slate-500" />
            <span>串口通讯监视器 &gt;_</span>
            {isConnected ? (
              <span className="px-2 py-0.5 bg-emerald-50 text-emerald-600 border border-emerald-200/50 rounded-md text-[10px] font-bold">
                {portName || '已连接'}
              </span>
            ) : (
              <span className="px-2 py-0.5 bg-indigo-50 text-indigo-600 border border-indigo-100/50 rounded-md text-[10px] font-bold">
                虚拟仿真数据源
              </span>
            )}
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-1.5">
          {/* Quick Filters */}
          <div className="flex bg-slate-100/80 p-0.5 rounded-lg border border-slate-200/40">
            {(['all', 'tx', 'rx', 'err'] as const).map((t) => (
              <button
                key={t}
                onClick={() => setFilter(t)}
                className={`px-2.5 py-1 rounded-md text-[10px] font-mono font-bold uppercase tracking-wider transition-all cursor-pointer ${
                  filter === t
                    ? 'bg-white text-slate-800 shadow-sm border border-slate-100'
                    : 'text-slate-400 hover:text-slate-600'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          <div className="w-px h-4 bg-slate-200 mx-1" />

          {/* Copy logs */}
          <button
            onClick={handleCopy}
            title="复制全部日志"
            className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
          </button>

          {/* Clear logs */}
          <button
            onClick={onClear}
            title="清空日志"
            className="p-1.5 hover:bg-rose-50 rounded-lg text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Terminal View area */}
      <div className="flex-1 overflow-y-auto p-4 font-mono text-[11px] leading-relaxed bg-white/10 scrollbar-thin">
        {filteredLogs.length === 0 ? (
          <div className="h-full flex items-center justify-center text-slate-400 italic">
            无数据流通信记录...
          </div>
        ) : (
          <div className="space-y-1">
            {filteredLogs.map((log) => {
              let textClass = 'text-slate-600';
              let badgeClass = 'bg-slate-100 text-slate-500 border-slate-200/60';

              if (log.type === 'tx') {
                textClass = 'text-sky-600 font-semibold';
                badgeClass = 'bg-sky-50 text-sky-600 border-sky-100';
              } else if (log.type === 'rx') {
                textClass = 'text-emerald-600 font-medium';
                badgeClass = 'bg-emerald-50 text-emerald-600 border-emerald-100';
              } else if (log.type === 'err') {
                textClass = 'text-rose-600 font-semibold';
                badgeClass = 'bg-rose-50 text-rose-600 border-rose-100 animate-pulse';
              } else if (log.type === 'info') {
                textClass = 'text-amber-600 font-medium';
                badgeClass = 'bg-amber-50 text-amber-600 border-amber-100';
              }

              return (
                <div key={log.id} className="flex items-start gap-2 py-0.5 hover:bg-white/40 px-1 rounded transition-colors">
                  <span className="text-slate-400 shrink-0 select-none">{log.timestamp}</span>
                  <span className={`px-1.5 py-0.5 rounded text-[9px] uppercase font-bold shrink-0 border select-none ${badgeClass}`}>
                    {log.type}
                  </span>
                  <span className={`break-all ${textClass}`}>
                    {log.text}
                  </span>
                </div>
              );
            })}
            <div ref={logEndRef} />
          </div>
        )}
      </div>
    </div>
  );
}
