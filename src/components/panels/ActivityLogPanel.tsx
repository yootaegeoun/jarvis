import React from 'react';
import { DiagnosticsLogEntry } from '../../types';

interface ActivityLogPanelProps {
  logs: DiagnosticsLogEntry[];
  isDarkMode: boolean;
}

export const ActivityLogPanel: React.FC<ActivityLogPanelProps> = ({ logs, isDarkMode }) => {
  return (
    <div className={`p-4 rounded-xl border h-48 overflow-y-auto custom-scrollbar ${isDarkMode ? 'bg-white/2 border-white/5' : 'bg-slate-50 border-slate-200'}`}>
      <div className={`text-[10px] font-bold uppercase tracking-[0.2em] mb-3 ${isDarkMode ? 'text-white/20' : 'text-slate-400'}`}>시스템 로그</div>
      <div className="space-y-2">
        {logs.map(log => (
          <div key={log.id} className="flex gap-3 text-[11px] leading-tight">
            <span className={`system-mono shrink-0 ${isDarkMode ? 'text-white/20' : 'text-slate-300'}`}>{log.timestamp}</span>
            <span className={`font-bold ${log.level === 'error' ? 'text-red-500' : (isDarkMode ? 'text-white/60' : 'text-slate-600')}`}>
              [{log.source}]
            </span>
            <span className={isDarkMode ? 'text-white/40' : 'text-slate-500'}>{log.message}</span>
          </div>
        ))}
        {logs.length === 0 && (
          <div className={`italic text-center py-4 ${isDarkMode ? 'text-white/10' : 'text-slate-300'}`}>활동 로그가 없습니다.</div>
        )}
      </div>
    </div>
  );
};
