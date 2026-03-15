import React, { useState, useEffect } from 'react';
import { CameraPanel } from '../panels/CameraPanel';
import { LiveStatusBoard } from '../panels/LiveStatusBoard';

interface RightPanelProps {
  selectedModel: string;
  setSelectedModel: (m: string) => void;
  isCameraOn: boolean;
  cameraStream: MediaStream | null;
  isDarkMode: boolean;
  totalTokens: number;
  activeSessionId?: string;
}

export const RightPanel: React.FC<RightPanelProps> = ({
  selectedModel,
  setSelectedModel,
  isCameraOn,
  cameraStream,
  isDarkMode,
  totalTokens,
  activeSessionId
}) => {

  // 실시간 시스템 정보
  const [cpuUsage, setCpuUsage] = useState(0);
  const [memUsage, setMemUsage] = useState('0GB');
  const [memPercent, setMemPercent] = useState(0);

  useEffect(() => {
    const fetchSystemInfo = async () => {
      try {
        const res = await fetch('http://127.0.0.1:3102/api/system/info?category=all');
        const data = await res.json();
        if (data.success && data.data) {
          if (data.data.cpu) setCpuUsage(data.data.cpu.percent || 0);
          if (data.data.memory) {
            setMemUsage(data.data.memory.used || '0GB');
            setMemPercent(data.data.memory.percent || 0);
          }
        }
      } catch { /* 서버 미연결 시 기본값 유지 */ }
    };
    fetchSystemInfo();
    const id = setInterval(fetchSystemInfo, 10000); // 10초 간격
    return () => clearInterval(id);
  }, []);

  const models = [
    { id: 'gemini-2.5-flash-lite', name: '⚡ 2.5 Flash Lite (초고속·최저비용)' },
    { id: 'gemini-2.5-flash', name: '🚀 2.5 Flash (빠름·저비용)' },
    { id: 'gemini-2.0-flash-lite', name: '💨 2.0 Flash Lite (경량)' },
    { id: 'gemini-2.0-flash-001', name: '🔹 2.0 Flash-001 (안정)' },
    { id: 'gemini-2.5-pro', name: '🧠 2.5 Pro (고성능·고비용)' },
  ];

  return (
    <aside className={`
      hidden xl:flex w-[280px] flex-shrink-0 border-l flex flex-col h-full overflow-y-auto custom-scrollbar py-8 gap-10 transition-colors duration-300
      ${isDarkMode ? 'bg-[#121212] border-white/5' : 'bg-white border-slate-200'}
    `}>
      <CameraPanel isDarkMode={isDarkMode} isCameraOn={isCameraOn} cameraStream={cameraStream} sessionId={activeSessionId} />

      <LiveStatusBoard
        isDarkMode={isDarkMode}
        cpuUsage={cpuUsage}
        memUsage={memUsage}
        memPercent={memPercent}
        totalTokens={totalTokens}
      />

      {/* Model Selection */}
      <section className="px-8 space-y-4">
        <div className="relative">
          <select
            value={selectedModel}
            onChange={(e) => setSelectedModel(e.target.value)}
            className={`w-full border rounded-lg px-4 py-3 text-[13px] font-bold appearance-none focus:outline-none focus:ring-1 transition-all cursor-pointer ${isDarkMode ? 'bg-white/5 border-white/10 text-white focus:ring-white/20' : 'bg-slate-50 border-slate-200 text-slate-900 focus:ring-blue-500/20'}`}
          >
            {models.map(m => (
              <option key={m.id} value={m.id} className={isDarkMode ? 'bg-[#121212]' : 'bg-white'}>{m.name}</option>
            ))}
          </select>
        </div>
      </section>
    </aside>
  );
};
