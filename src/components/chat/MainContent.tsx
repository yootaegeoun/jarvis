import React, { useState, useRef, useEffect } from 'react';
import { Menu, Camera, BrainCircuit } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { JarvisLogo } from '../jarvis/JarvisLogo';
import { MessageList } from './MessageList';
import { Composer } from './Composer';
import { Message, AppSettings } from '../../types';

interface MainContentProps {
  selectedModel: string;
  isCameraOn: boolean;
  setIsCameraOn: (v: boolean) => void;
  isMicOn: boolean;
  setIsMicOn: (v: boolean) => void;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  cameraStream: MediaStream | null;
  toggleCamera: () => Promise<void>;
  isDarkMode: boolean;
  onOpenSidebar: () => void;
  messages: Message[];
  onSendMessage: (text?: string, method?: 'text' | 'voice', file?: any) => Promise<void>;
  isThinking: boolean;
  isSpeaking: boolean;
  stopSpeaking: () => void;
  interimTranscript: string;
  onDeleteMessage: (id: string) => void;
}

export const MainContent: React.FC<MainContentProps> = ({
  selectedModel,
  isCameraOn,
  setIsCameraOn,
  isMicOn,
  setIsMicOn,
  videoRef,
  cameraStream,
  toggleCamera,
  isDarkMode,
  onOpenSidebar,
  messages,
  onSendMessage,
  isThinking,
  isSpeaking,
  stopSpeaking,
  interimTranscript,
  onDeleteMessage
}) => {
  const [inputValue, setInputValue] = useState('');
  const [selectedFile, setSelectedFile] = useState<{ data: string, mimeType: string } | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const localVideoRef = useRef<HTMLVideoElement>(null);

  // 카메라 스트림 연결
  useEffect(() => {
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = cameraStream;
    }
  }, [cameraStream]);

  const scrollToBottom = () => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isThinking]);

  return (
    <main className={`flex-1 flex flex-col relative border-r transition-colors duration-300 ${isDarkMode ? 'bg-[#1a1a1a] border-white/5' : 'bg-[#f8fafc] border-slate-200'}`}>
      {/* Mobile Top Bar */}
      <div className={`lg:hidden flex items-center justify-between p-4 border-b ${isDarkMode ? 'border-white/5 bg-[#121212]' : 'border-slate-200 bg-white'}`}>
        <button onClick={onOpenSidebar} className={`p-2 rounded-lg ${isDarkMode ? 'text-white/40 hover:text-white' : 'text-slate-400 hover:text-slate-900'}`}>
          <Menu size={20} />
        </button>
        <div className="flex items-center gap-2">
          <JarvisLogo className="size-6" isDarkMode={isDarkMode} />
          <span className={`text-sm font-black tracking-tighter ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>JARVIS</span>
        </div>
        <div className="size-8" />
      </div>

      <MessageList
        messages={messages}
        isThinking={isThinking}
        isDarkMode={isDarkMode}
        onCopy={(text) => navigator.clipboard.writeText(text)}
        onEdit={(text) => setInputValue(text)}
        onDelete={(id) => onDeleteMessage(id)}
        chatEndRef={chatEndRef}
      />

      <Composer
        inputValue={inputValue}
        setInputValue={setInputValue}
        onSend={(text, method) => {
          onSendMessage(text || inputValue, method, selectedFile);
          setInputValue('');
          setSelectedFile(null);
        }}
        isThinking={isThinking}
        isMicOn={isMicOn}
        setIsMicOn={setIsMicOn}
        isCameraOn={isCameraOn}
        toggleCamera={toggleCamera}
        isSpeaking={isSpeaking}
        stopSpeaking={stopSpeaking}
        interimTranscript={interimTranscript}
        selectedFile={selectedFile}
        setSelectedFile={setSelectedFile}
        fileInputRef={fileInputRef}
        isDarkMode={isDarkMode}
      />

    </main>
  );
};
