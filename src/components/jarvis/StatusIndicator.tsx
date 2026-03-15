import React from 'react';

interface StatusIndicatorProps {
  status: 'idle' | 'thinking' | 'speaking' | 'listening';
  isDarkMode: boolean;
}

export const StatusIndicator: React.FC<StatusIndicatorProps> = ({ status, isDarkMode }) => {
  const getColors = () => {
    switch (status) {
      case 'thinking': return 'bg-blue-500';
      case 'speaking': return 'bg-emerald-500';
      case 'listening': return 'bg-purple-500 underline';
      default: return 'bg-slate-500';
    }
  };

  return (
    <div className="flex items-center gap-2 px-3 py-1.5 rounded-full border border-white/10 bg-white/5">
      <div className={`size-2 rounded-full ${getColors()} animate-pulse`} />
      <span className="text-[10px] font-bold uppercase tracking-widest text-white/60">
        {status}
      </span>
    </div>
  );
};
