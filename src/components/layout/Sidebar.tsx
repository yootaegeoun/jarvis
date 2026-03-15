import React from 'react';
import { 
  MessageSquare,
  Plus, 
  Settings, 
  Moon, 
  Sun,
  X,
  Download
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { JarvisLogo } from '../jarvis/JarvisLogo';
import { ServiceStatusIndicator } from '../panels/ServiceStatusIndicator';
import { ChatSession } from '../../types';

interface SidebarProps {
  isDarkMode: boolean;
  setIsDarkMode: (val: boolean) => void;
  onOpenSettings: () => void;
  isOpen?: boolean;
  setIsOpen?: (val: boolean) => void;
  sessions: ChatSession[];
  activeSessionId: string;
  onSwitchSession: (id: string) => void;
  onNewSession: () => void;
  onDeleteSession?: (id: string) => void;
}

// C4+C7: 대화 내보내기 유틸
const exportSession = (session: ChatSession) => {
  // Markdown 형식으로 내보내기
  const lines: string[] = [
    `# ${session.title}`,
    `> 내보내기: ${new Date().toLocaleString('ko-KR')} | 메시지: ${session.messages.length}개`,
    '',
    '---',
    '',
  ];

  for (const msg of session.messages) {
    const sender = msg.sender === 'USER' ? '👤 **보스**' : '🤖 **JARVIS**';
    lines.push(`### ${sender}  `);
    lines.push(`_${msg.timestamp}_\n`);
    lines.push(msg.text);
    lines.push('');
  }

  const content = lines.join('\n');
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `jarvis_${session.title.replace(/\s/g, '_')}_${new Date().toISOString().slice(0,10)}.md`;
  a.click();
  URL.revokeObjectURL(url);
};

const exportAllSessions = (sessions: ChatSession[]) => {
  const data = {
    exportedAt: new Date().toISOString(),
    totalSessions: sessions.length,
    sessions: sessions.map(s => ({
      title: s.title,
      messageCount: s.messages.length,
      messages: s.messages.map(m => ({
        sender: m.sender,
        text: m.text,
        timestamp: m.timestamp,
      })),
    })),
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `jarvis_all_${new Date().toISOString().slice(0,10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
};

export const Sidebar: React.FC<SidebarProps> = ({ 
  isDarkMode, 
  setIsDarkMode, 
  onOpenSettings, 
  isOpen, 
  setIsOpen,
  sessions,
  activeSessionId,
  onSwitchSession,
  onNewSession,
  onDeleteSession
}) => {
  return (
    <>
      {/* Mobile Overlay */}
      <AnimatePresence>
        {isOpen && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsOpen?.(false)}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[60] lg:hidden"
          />
        )}
      </AnimatePresence>

      <aside className={`
        fixed inset-y-0 left-0 z-[70] w-[280px] flex-shrink-0 border-r flex flex-col h-full transition-all duration-300 transform
        lg:relative lg:translate-x-0 lg:z-0
        ${isOpen ? 'translate-x-0' : '-translate-x-full'}
        ${isDarkMode ? 'bg-[#121212] border-white/5' : 'bg-white border-slate-200'}
      `}>
        <div className="p-8 flex flex-col gap-8 h-full">
          {/* Logo */}
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-4">
              <JarvisLogo className="size-10" isDarkMode={isDarkMode} />
              <div className="flex flex-col">
                <span className={`text-[13px] font-medium tracking-wide leading-none ${isDarkMode ? 'text-white/40' : 'text-slate-400'}`}>태거니의</span>
                <h1 className={`text-3xl font-black tracking-widest leading-none mt-0.5 ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>JARVIS</h1>
              </div>
            </div>
            <button 
              onClick={() => setIsOpen?.(false)}
              className={`p-2 rounded-lg lg:hidden ${isDarkMode ? 'text-white/40 hover:text-white' : 'text-slate-400 hover:text-slate-900'}`}
            >
              <X size={20} />
            </button>
          </div>

          {/* New Session Button */}
          <button 
            onClick={onNewSession}
            className={`w-full flex items-center justify-center gap-2 border py-3 rounded text-[13px] font-bold transition-all mb-2 tracking-wider uppercase ${isDarkMode ? 'border-white/10 hover:bg-white/5 text-white' : 'border-slate-200 hover:bg-slate-50 text-slate-700'}`}
          >
            <Plus size={16} />
            <span>새로운 세션</span>
          </button>

          {/* Navigation */}
          <nav className="flex flex-col gap-1 overflow-y-auto flex-1 custom-scrollbar">
            <div className={`text-[10px] font-bold uppercase tracking-[0.2em] mb-2 ${isDarkMode ? 'text-white/20' : 'text-slate-300'}`}>최근 대화</div>
            
            {/* Sessions List */}
            {sessions.map(session => (
              <button 
                key={session.id}
                onClick={() => {
                  onSwitchSession(session.id);
                  setIsOpen?.(false);
                }}
                className={`flex items-center gap-3 px-3 py-2 rounded-lg text-[13px] font-medium transition-all text-left group/session w-full ${
                  activeSessionId === session.id
                    ? (isDarkMode ? 'bg-white/10 text-white' : 'bg-blue-50 text-blue-600')
                    : (isDarkMode ? 'text-white/60 hover:text-white hover:bg-white/5' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100')
                }`}
              >
                <span className={activeSessionId === session.id ? 'text-emerald-500' : (isDarkMode ? 'text-white/20' : 'text-slate-400')}>
                  {session.icon || <MessageSquare size={14} />}
                </span>
                <span className="truncate flex-1">{session.title}</span>
                <span
                  onClick={(e) => { e.stopPropagation(); exportSession(session); }}
                  className={`p-1 rounded opacity-0 group-hover/session:opacity-100 transition-opacity ${isDarkMode ? 'hover:bg-white/10 text-white/30 hover:text-cyan-400' : 'hover:bg-slate-200 text-slate-400 hover:text-cyan-500'}`}
                  title="내보내기"
                >
                  <Download size={12} />
                </span>
                {onDeleteSession && (
                  <span
                    onClick={(e) => { e.stopPropagation(); onDeleteSession(session.id); }}
                    className={`p-1 rounded opacity-0 group-hover/session:opacity-100 transition-opacity ${isDarkMode ? 'hover:bg-white/10 text-white/30 hover:text-red-400' : 'hover:bg-slate-200 text-slate-400 hover:text-red-500'}`}
                    title="삭제"
                  >
                    <X size={12} />
                  </span>
                )}
              </button>
            ))}

            {sessions.length === 0 && (
              <div className={`p-3 rounded-lg text-xs font-medium border border-dashed ${isDarkMode ? 'border-white/5 text-white/20' : 'border-slate-200 text-slate-400'}`}>
                대화 기록이 없습니다.
              </div>
            )}
          </nav>


          {/* Controls */}
          <div className={`mt-auto border-t pt-4 ${isDarkMode ? 'border-white/5' : 'border-slate-200'}`}>
            <div className="flex items-center justify-between">
              <ServiceStatusIndicator isDarkMode={isDarkMode} />
              
              <div className="flex items-center gap-1">
                <button 
                  onClick={() => exportAllSessions(sessions)}
                  className={`p-2 rounded-lg transition-all ${isDarkMode ? 'text-white/40 hover:text-white hover:bg-white/5' : 'text-slate-400 hover:text-slate-900 hover:bg-slate-200'}`}
                  title="전체 대화 내보내기"
                >
                  <Download size={18} />
                </button>
                <button 
                  onClick={() => setIsDarkMode(!isDarkMode)}
                  className={`p-2 rounded-lg transition-all ${isDarkMode ? 'text-white/40 hover:text-white hover:bg-white/5' : 'text-slate-400 hover:text-slate-900 hover:bg-slate-200'}`}
                  title={isDarkMode ? "라이트 모드" : "다크 모드"}
                >
                  {isDarkMode ? <Sun size={18} /> : <Moon size={18} />}
                </button>
                <button 
                  onClick={onOpenSettings}
                  className={`p-2 rounded-lg transition-all ${isDarkMode ? 'text-white/40 hover:text-white hover:bg-white/5' : 'text-slate-400 hover:text-slate-900 hover:bg-slate-200'}`}
                  title="설정"
                >
                  <Settings size={18} />
                </button>
              </div>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
};
