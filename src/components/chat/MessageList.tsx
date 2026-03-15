import React from 'react';
import { motion } from 'motion/react';
import { Copy, Edit2, Trash2 } from 'lucide-react';
import { PcResultCard } from './PcResultCard';
import { ContentResultCard, isContentResult } from './ContentResultCard';
import { Message } from '../../types';

interface MessageListProps {
  messages: Message[];
  isThinking: boolean;
  isDarkMode: boolean;
  onCopy: (text: string) => void;
  onEdit: (text: string) => void;
  onDelete: (id: string) => void;
  chatEndRef: React.RefObject<HTMLDivElement | null>;
}

export const MessageList: React.FC<MessageListProps> = ({
  messages,
  isThinking,
  isDarkMode,
  onCopy,
  onEdit,
  onDelete,
  chatEndRef
}) => {
  return (
    <div className={`flex-1 overflow-y-auto p-4 md:p-8 custom-scrollbar relative ${isDarkMode ? 'bg-[#1a1a1a]' : 'bg-[#f8fafc]'}`}>
      <div className="max-w-4xl mx-auto flex flex-col gap-6">
        {messages.map((msg) => (
          <motion.div
            key={msg.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className={`flex flex-col gap-1 max-w-[85%] group ${msg.sender === 'USER' ? 'ml-auto items-end' : 'items-start'}`}
          >
            <div className="relative group/bubble">
              <div className={`px-4 md:px-5 py-2.5 md:py-3 rounded-[18px] md:rounded-[22px] shadow-md ${msg.sender === 'JARVIS' ? (isDarkMode ? 'bg-[#2d2d2d] text-white' : 'bg-white border border-slate-200 text-slate-800') : (isDarkMode ? 'bg-[#1a2a6b] text-white' : 'bg-[#2563eb] text-white')}`}>
                <p className="text-[13px] md:text-[14px] leading-relaxed font-medium whitespace-pre-wrap">
                  {msg.text}
                </p>
              </div>

              <div className={`absolute top-0 ${msg.sender === 'USER' ? '-left-12' : '-right-12'} flex flex-col gap-1 opacity-0 group-hover/bubble:opacity-100 transition-opacity`}>
                <button
                  onClick={() => onCopy(msg.text)}
                  className={`p-1.5 rounded-lg transition-all ${isDarkMode ? 'text-white/40 hover:text-white hover:bg-white/5' : 'text-slate-400 hover:text-slate-900 hover:bg-slate-100'}`}
                  title="복사"
                >
                  <Copy size={14} />
                </button>
                <button
                  onClick={() => onEdit(msg.text)}
                  className={`p-1.5 rounded-lg transition-all ${isDarkMode ? 'text-white/40 hover:text-white hover:bg-white/5' : 'text-slate-400 hover:text-slate-900 hover:bg-slate-100'}`}
                  title="편집"
                >
                  <Edit2 size={14} />
                </button>
              </div>
            </div>

            {/* Phase 3: 콘텐츠 생성 결과 카드 */}
            {msg.pcResult && isContentResult(msg.pcResult) && (
              <ContentResultCard result={msg.pcResult} />
            )}
            {/* Phase 1/2: PC 제어 결과 카드 */}
            {msg.pcResult && !isContentResult(msg.pcResult) && (
              <PcResultCard result={msg.pcResult} />
            )}
          </motion.div>
        ))}

        {isThinking && (
          <motion.div
            initial={{ opacity: 0, scale: 0.5 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.5 }}
            className="flex items-start"
          >
            <div
              style={{
                width: '20px', height: '20px',
                border: `2px solid ${isDarkMode ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)'}`,
                borderTopColor: isDarkMode ? '#00c896' : '#2563eb',
                borderRadius: '50%',
                animation: 'spin 0.8s linear infinite',
              }}
            />
            <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
          </motion.div>
        )}
        <div ref={chatEndRef} />
      </div>
    </div>
  );
};
