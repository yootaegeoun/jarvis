import React from 'react';
import { motion } from 'motion/react';
import { Paperclip, Camera, Mic, Square } from 'lucide-react';

interface ComposerProps {
  inputValue: string;
  setInputValue: (v: string) => void;
  onSend: (text?: string, method?: 'text' | 'voice') => void;
  isThinking: boolean;
  isMicOn: boolean;
  setIsMicOn: (v: boolean) => void;
  isCameraOn: boolean;
  toggleCamera: () => void;
  isSpeaking: boolean;
  stopSpeaking: () => void;
  interimTranscript: string;
  selectedFile: { data: string; mimeType: string } | null;
  setSelectedFile: (file: { data: string; mimeType: string } | null) => void;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  isDarkMode: boolean;
}

export const Composer: React.FC<ComposerProps> = ({
  inputValue,
  setInputValue,
  onSend,
  isThinking,
  isMicOn,
  setIsMicOn,
  isCameraOn,
  toggleCamera,
  isSpeaking,
  stopSpeaking,
  interimTranscript,
  selectedFile,
  setSelectedFile,
  fileInputRef,
  isDarkMode
}) => {
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);

  React.useEffect(() => {
    // 마이크 ON 상태에서 interimTranscript가 변경되면 inputValue에 반영 (빈 문자열 포함 → 클리어)
    if (isMicOn) {
      setInputValue(interimTranscript);
    }
  }, [interimTranscript, setInputValue, isMicOn]);

  // 응답 완료(isThinking → false) 시 입력창 자동 포커스
  React.useEffect(() => {
    if (!isThinking && !isMicOn) {
      setTimeout(() => textareaRef.current?.focus(), 100);
    }
  }, [isThinking, isMicOn]);

  return (
    <div className={`p-4 md:p-8 border-t transition-colors duration-300 ${isDarkMode ? 'bg-[#1a1a1a] border-white/5' : 'bg-white border-slate-200'}`}>
      <div className="max-w-4xl mx-auto">
        {selectedFile && (
          <div className={`mb-2 flex items-center gap-2 px-4 py-2 border rounded ${isDarkMode ? 'bg-white/5 border-white/10' : 'bg-slate-50 border-slate-200'}`}>
            <span className={`text-[10px] md:text-xs font-medium ${isDarkMode ? 'text-white/70' : 'text-slate-600'}`}>파일 준비됨: {selectedFile.mimeType}</span>
            <button onClick={() => setSelectedFile(null)} className={`ml-auto ${isDarkMode ? 'text-white/40 hover:text-red-500' : 'text-slate-400 hover:text-red-500'}`}>
              <span className="text-[14px]">×</span>
            </button>
          </div>
        )}

        {interimTranscript && (
          <motion.div
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            className={`mb-3 px-4 py-2 rounded-lg border italic text-sm flex items-center justify-between ${isDarkMode ? 'bg-white/5 border-white/10 text-white/60' : 'bg-slate-50 border-slate-200 text-slate-500'}`}
          >
            <div className="flex items-center gap-2">
              <div className="flex gap-1">
                <motion.div animate={{ height: [4, 12, 4] }} transition={{ repeat: Infinity, duration: 0.6 }} className="w-0.5 bg-emerald-500" />
                <motion.div animate={{ height: [8, 4, 8] }} transition={{ repeat: Infinity, duration: 0.6, delay: 0.2 }} className="w-0.5 bg-emerald-500" />
                <motion.div animate={{ height: [4, 10, 4] }} transition={{ repeat: Infinity, duration: 0.6, delay: 0.4 }} className="w-0.5 bg-emerald-500" />
              </div>
              <span>{interimTranscript}</span>
            </div>
            <button
              onClick={() => { if (interimTranscript.trim()) onSend(interimTranscript, 'voice'); }}
              className={`ml-4 px-2 py-1 rounded text-[10px] font-bold uppercase tracking-widest transition-all ${isDarkMode ? 'bg-white/10 text-white hover:bg-white/20' : 'bg-slate-200 text-slate-900 hover:bg-slate-300'}`}
            >
              즉시 전송
            </button>
          </motion.div>
        )}

        {isSpeaking && (
          <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="mb-3 flex justify-center">
            <button
              onClick={stopSpeaking}
              className={`flex items-center gap-2 px-4 py-2 rounded-full border transition-all shadow-lg ${isDarkMode ? 'bg-red-500/20 border-red-500/30 text-red-400 hover:bg-red-500/30' : 'bg-red-50 border-red-200 text-red-600 hover:bg-red-100'}`}
            >
              <Square size={14} fill="currentColor" />
              <span className="text-xs font-bold uppercase tracking-wider">자비스 답변 중단</span>
            </button>
          </motion.div>
        )}

        <div className={`relative border flex items-end transition-all rounded-xl ${isDarkMode ? 'border-white/10 bg-white/5 focus-within:ring-1 focus-within:ring-white/20' : 'border-slate-200 bg-slate-50 focus-within:ring-1 focus-within:ring-blue-500/20'}`}>
          <textarea
            ref={textareaRef}
            autoFocus
            className={`flex-1 bg-transparent border-none focus:ring-0 focus:outline-none text-[13px] md:text-[14px] px-4 md:px-6 py-3 md:py-4 resize-none overflow-y-auto ${isDarkMode ? 'text-white placeholder:text-white/20' : 'text-slate-900 placeholder:text-slate-400'}`}
            style={{ minHeight: '44px', maxHeight: '140px' }}
            rows={1}
            placeholder={isThinking ? "분석 중입니다..." : (isMicOn ? "듣고 있습니다..." : "명령어를 입력하십시오...")}
            value={inputValue}
            onChange={(e) => {
              setInputValue(e.target.value);
              // 자동 높이 조절
              e.target.style.height = 'auto';
              e.target.style.height = Math.min(e.target.scrollHeight, 140) + 'px';
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                onSend(undefined, 'text');
                // 전송 후 입력창 자동 포커스 유지
                setTimeout(() => textareaRef.current?.focus(), 50);
              }
              // Shift+Enter = 줄바꿈 (기본 동작)
            }}
            disabled={isThinking}
          />
          <div className="flex items-center px-2 md:px-4 gap-2 md:gap-4">
            <input type="file" ref={fileInputRef} className="hidden" onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                const reader = new FileReader();
                reader.onload = (event) => {
                  const base64 = (event.target?.result as string).split(',')[1];
                  setSelectedFile({ data: base64, mimeType: file.type });
                };
                reader.readAsDataURL(file);
              }
            }} />
            <button className={`p-2 rounded-full transition-colors ${selectedFile ? 'text-emerald-500 bg-emerald-500/10' : (isDarkMode ? 'text-white/40 hover:text-white hover:bg-white/5' : 'text-slate-400 hover:text-slate-900 hover:bg-slate-200')}`} onClick={() => fileInputRef.current?.click()} title="파일 첨부">
              <Paperclip size={20} />
            </button>
            <button className={`p-2 rounded-full transition-colors ${isCameraOn ? 'text-red-500 bg-red-500/10' : (isDarkMode ? 'text-white/40 hover:text-white hover:bg-white/5' : 'text-slate-400 hover:text-slate-900 hover:bg-slate-200')}`} onClick={toggleCamera} title="카메라">
              <Camera size={20} />
            </button>
            <button
              className={`p-2 rounded-full transition-all relative ${isMicOn ? 'text-emerald-500 bg-emerald-500/10' : (isDarkMode ? 'text-white/40 hover:text-white hover:bg-white/5' : 'text-slate-400 hover:text-slate-900 hover:bg-slate-200')}`}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                const nextState = !isMicOn;
                console.log(`[Composer] Mic button clicked. isMicOn: ${isMicOn} -> intent: ${nextState}`);
                setIsMicOn(nextState);
              }}
              title="음성 인식"
            >
              <Mic size={20} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
