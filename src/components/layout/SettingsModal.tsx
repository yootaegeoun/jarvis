import React, { useState, useEffect } from 'react';
import {
  Settings,
  BrainCircuit,
  Volume2,
  Shield,
  Globe,
  Zap,
  X
} from 'lucide-react';
import { motion } from 'motion/react';
import { AppSettings } from '../../types';
import { VoiceEnrollModal } from '../panels/VoiceEnrollModal';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  isDarkMode: boolean;
  settings: AppSettings;
  onSaveSettings: (s: AppSettings) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  isDarkMode,
  settings,
  onSaveSettings
}) => {
  const [activeTab, setActiveTab] = useState('general');
  const [localSettings, setLocalSettings] = useState<AppSettings>(settings);
  const [voiceEnrolled, setVoiceEnrolled] = useState(false);
  const [showEnrollModal, setShowEnrollModal] = useState(false);

  useEffect(() => {
    setLocalSettings(settings);
  }, [settings, isOpen]);

  // Check voice enrollment status
  useEffect(() => {
    if (isOpen) {
      fetch('http://127.0.0.1:3107/status').then(r => r.json()).then(d => {
        setVoiceEnrolled(d.enrolled || false);
      }).catch(() => {});
    }
  }, [isOpen]);

  const tabs = [
    { id: 'general', name: '일반', icon: <Settings size={16} /> },
    { id: 'ai', name: 'AI 페르소나', icon: <BrainCircuit size={16} /> },
    { id: 'voice', name: '음성 및 오디오', icon: <Volume2 size={16} /> },
    { id: 'security', name: '보안', icon: <Shield size={16} /> },
  ];

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
      />
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        className={`relative w-full max-w-2xl h-[600px] rounded-2xl shadow-2xl overflow-hidden flex transition-colors duration-300 ${isDarkMode ? 'bg-[#1a1a1a] border border-white/10' : 'bg-white border border-slate-200'}`}
      >
        {/* Modal Sidebar */}
        <div className={`w-48 border-r flex flex-col p-4 gap-2 ${isDarkMode ? 'border-white/5 bg-white/2' : 'border-slate-100 bg-slate-50'}`}>
          <div className="mb-6 px-2">
            <h2 className={`text-lg font-bold ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>시스템 설정</h2>
          </div>
          {tabs.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-all ${activeTab === tab.id
                  ? (isDarkMode ? 'bg-white/10 text-white' : 'bg-blue-600 text-white shadow-md')
                  : (isDarkMode ? 'text-white/40 hover:text-white hover:bg-white/5' : 'text-slate-500 hover:text-slate-900 hover:bg-slate-200')
                }`}
            >
              {tab.icon}
              {tab.name}
            </button>
          ))}
        </div>

        {/* Modal Content */}
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className={`p-6 border-b flex items-center justify-between ${isDarkMode ? 'border-white/5' : 'border-slate-100'}`}>
            <h3 className={`font-bold ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>
              {tabs.find(t => t.id === activeTab)?.name}
            </h3>
            <button onClick={onClose} className={`p-1 rounded-full transition-all ${isDarkMode ? 'text-white/40 hover:text-white hover:bg-white/5' : 'text-slate-400 hover:text-slate-900 hover:bg-slate-200'}`}>
              <X size={20} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-8 custom-scrollbar">
            {activeTab === 'general' && (
              <div className="space-y-8">
                <div className="space-y-4">
                  <label className={`text-xs font-bold uppercase tracking-wider ${isDarkMode ? 'text-white/40' : 'text-slate-400'}`}>언어 설정</label>
                  <div className={`flex items-center justify-between p-4 rounded-xl border ${isDarkMode ? 'bg-white/2 border-white/5' : 'bg-slate-50 border-slate-200'}`}>
                    <div className="flex items-center gap-3">
                      <Globe size={18} className={isDarkMode ? 'text-white/60' : 'text-slate-500'} />
                      <span className={`text-sm font-medium ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>시스템 언어</span>
                    </div>
                    <select
                      value={localSettings.language}
                      onChange={(e) => setLocalSettings({ ...localSettings, language: e.target.value })}
                      className={`bg-transparent text-sm font-bold focus:outline-none ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
                    >
                      <option className="bg-[#1a1a1a]" value="ko-KR">한국어 (KR)</option>
                      <option className="bg-[#1a1a1a]" value="en-US">English (US)</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-4">
                  <label className={`text-xs font-bold uppercase tracking-wider ${isDarkMode ? 'text-white/40' : 'text-slate-400'}`}>성능 최적화</label>
                  <div className={`flex items-center justify-between p-4 rounded-xl border ${isDarkMode ? 'bg-white/2 border-white/5' : 'bg-slate-50 border-slate-200'}`}>
                    <div className="flex items-center gap-3">
                      <Zap size={18} className={isDarkMode ? 'text-white/60' : 'text-slate-500'} />
                      <div>
                        <p className={`text-sm font-medium ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>하드웨어 가속</p>
                        <p className={`text-[11px] ${isDarkMode ? 'text-white/40' : 'text-slate-400'}`}>GPU를 사용하여 렌더링 성능을 향상시킵니다.</p>
                      </div>
                    </div>
                    <div
                      onClick={() => setLocalSettings({ ...localSettings, hardwareAcceleration: !localSettings.hardwareAcceleration })}
                      className={`w-10 h-5 rounded-full relative cursor-pointer transition-all ${localSettings.hardwareAcceleration ? (isDarkMode ? 'bg-emerald-500' : 'bg-blue-600') : 'bg-slate-300'}`}
                    >
                      <div className={`absolute top-1 size-3 bg-white rounded-full transition-all ${localSettings.hardwareAcceleration ? 'right-1' : 'left-1'}`} />
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <label className={`text-xs font-bold uppercase tracking-wider ${isDarkMode ? 'text-white/40' : 'text-slate-400'}`}>시스템 인증</label>
                  <div className={`p-4 rounded-xl border ${isDarkMode ? 'bg-white/2 border-white/5' : 'bg-slate-50 border-slate-200'}`}>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <Shield size={18} className={isDarkMode ? 'text-white/60' : 'text-slate-500'} />
                        <div>
                          <p className={`text-sm font-medium ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>Gemini API Key</p>
                          <p className={`text-[11px] ${isDarkMode ? 'text-white/40' : 'text-slate-400'}`}>유료 모델 및 고성능 분석을 위해 필요합니다.</p>
                        </div>
                      </div>
                      <button
                        onClick={() => (window as any).aistudio?.openSelectKey?.()}
                        className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${isDarkMode ? 'bg-white/10 text-white hover:bg-white/20' : 'bg-slate-200 text-slate-900 hover:bg-slate-300'}`}
                      >
                        키 선택
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'ai' && (
              <div className="space-y-8">
                <div className="space-y-4">
                  <label className={`text-xs font-bold uppercase tracking-wider ${isDarkMode ? 'text-white/40' : 'text-slate-400'}`}>응답 스타일</label>
                  <div className="grid grid-cols-2 gap-4">
                    {['전문적', '친근함', 'JARVIS 모드', '간결함'].map(style => (
                      <button
                        key={style}
                        onClick={() => setLocalSettings({ ...localSettings, responseStyle: style })}
                        className={`p-4 rounded-xl border text-sm font-medium transition-all text-left ${localSettings.responseStyle === style
                            ? (isDarkMode ? 'border-emerald-500/50 bg-emerald-500/5 text-emerald-500' : 'border-blue-500 bg-blue-50 text-blue-600')
                            : (isDarkMode ? 'border-white/5 bg-white/2 text-white/60 hover:border-white/20' : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300')
                          }`}
                      >
                        {style}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 커스텀 지침 */}
                <div className="space-y-4">
                  <label className={`text-xs font-bold uppercase tracking-wider ${isDarkMode ? 'text-white/40' : 'text-slate-400'}`}>커스텀 지침</label>
                  <div className={`p-4 rounded-xl border ${isDarkMode ? 'bg-white/2 border-white/5' : 'bg-slate-50 border-slate-200'}`}>
                    <div className="flex items-start gap-3 mb-3">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${localSettings.customInstructions?.trim() ? 'bg-emerald-500/10' : (isDarkMode ? 'bg-white/5' : 'bg-slate-100')}`}>
                        <span className="text-lg">{localSettings.customInstructions?.trim() ? '📋' : '📝'}</span>
                      </div>
                      <div>
                        <p className={`text-sm font-medium ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>보스 지침</p>
                        <p className={`text-[11px] ${isDarkMode ? 'text-white/40' : 'text-slate-400'}`}>
                          자비스가 항상 숙지할 지침을 입력하세요. 재시작해도 유지됩니다.
                        </p>
                      </div>
                    </div>
                    <textarea
                      value={localSettings.customInstructions || ''}
                      onChange={(e) => setLocalSettings({ ...localSettings, customInstructions: e.target.value })}
                      placeholder={"예시:\n- 나를 항상 '보스'라고 불러\n- 한국어로만 답변해\n- 보고서는 항상 3줄 요약 포함"}
                      rows={6}
                      className={`w-full p-3 rounded-lg text-sm font-mono resize-none focus:outline-none focus:ring-1 transition-all ${isDarkMode
                        ? 'bg-black/30 text-white/90 placeholder-white/20 border border-white/5 focus:border-emerald-500/50 focus:ring-emerald-500/20'
                        : 'bg-white text-slate-900 placeholder-slate-300 border border-slate-200 focus:border-blue-500 focus:ring-blue-200'
                      }`}
                    />
                    <div className={`mt-2 flex items-center justify-between text-[10px] ${isDarkMode ? 'text-white/20' : 'text-slate-300'}`}>
                      <span>{localSettings.customInstructions?.length || 0}자</span>
                      <span>{localSettings.customInstructions?.trim() ? '✅ 지침 활성화됨' : '지침 없음'}</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'voice' && (
              <div className="space-y-8">
                <div className="space-y-4">
                  <label className={`text-xs font-bold uppercase tracking-wider ${isDarkMode ? 'text-white/40' : 'text-slate-400'}`}>음성 출력</label>
                  <div className={`p-4 rounded-xl border ${isDarkMode ? 'bg-white/2 border-white/5' : 'bg-slate-50 border-slate-200'}`}>
                    <div className="flex items-center justify-between mb-4">
                      <span className={`text-sm font-medium ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>음성 사용</span>
                      <div
                        onClick={() => setLocalSettings({ ...localSettings, voiceEnabled: !localSettings.voiceEnabled })}
                        className={`w-10 h-5 rounded-full relative cursor-pointer transition-all ${localSettings.voiceEnabled ? (isDarkMode ? 'bg-emerald-500' : 'bg-blue-600') : 'bg-slate-300'}`}
                      >
                        <div className={`absolute top-1 size-3 bg-white rounded-full transition-all ${localSettings.voiceEnabled ? 'right-1' : 'left-1'}`} />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <div className="flex justify-between text-[11px] font-bold uppercase tracking-tighter text-white/40">
                        <span>볼륨</span>
                        <span>{localSettings.volume}%</span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="100"
                        value={localSettings.volume}
                        onChange={(e) => setLocalSettings({ ...localSettings, volume: parseInt(e.target.value) })}
                        className="w-full h-1 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                      />
                    </div>
                  </div>
                </div>

                {/* 마이크 입력 감도 */}
                <div className="space-y-4">
                  <label className={`text-xs font-bold uppercase tracking-wider ${isDarkMode ? 'text-white/40' : 'text-slate-400'}`}>마이크 입력</label>
                  <div className={`p-4 rounded-xl border ${isDarkMode ? 'bg-white/2 border-white/5' : 'bg-slate-50 border-slate-200'}`}>
                    <div className="space-y-2">
                      <div className="flex justify-between text-[11px] font-bold uppercase tracking-tighter">
                        <span className={isDarkMode ? 'text-white/40' : 'text-slate-400'}>감도</span>
                        <span className={`${(localSettings.micSensitivity || 100) > 120 ? 'text-amber-500' : (isDarkMode ? 'text-white/60' : 'text-slate-600')}`}>{localSettings.micSensitivity || 100}%</span>
                      </div>
                      <input
                        type="range"
                        min="50"
                        max="200"
                        step="10"
                        value={localSettings.micSensitivity || 100}
                        onChange={(e) => setLocalSettings({ ...localSettings, micSensitivity: parseInt(e.target.value) })}
                        className="w-full h-1 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-emerald-500"
                      />
                      <div className={`flex justify-between text-[10px] ${isDarkMode ? 'text-white/20' : 'text-slate-300'}`}>
                        <span>작게</span>
                        <span>기본</span>
                        <span>크게</span>
                      </div>
                    </div>
                    <p className={`mt-2 text-[11px] ${isDarkMode ? 'text-white/30' : 'text-slate-400'}`}>
                      작은 소리가 잘 안 들리면 감도를 높이세요. 너무 높으면 잡음도 인식됩니다.
                    </p>
                  </div>
                </div>
                {/* 화자 인식 (목소리 학습) */}
                <div className="space-y-4">
                  <label className={`text-xs font-bold uppercase tracking-wider ${isDarkMode ? 'text-white/40' : 'text-slate-400'}`}>화자 인식</label>
                  <div className={`p-4 rounded-xl border ${isDarkMode ? 'bg-white/2 border-white/5' : 'bg-slate-50 border-slate-200'}`}>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${voiceEnrolled ? 'bg-emerald-500/10' : (isDarkMode ? 'bg-white/5' : 'bg-slate-100')}`}>
                          <span className="text-lg">{voiceEnrolled ? '🎤' : '🔇'}</span>
                        </div>
                        <div>
                          <p className={`text-sm font-medium ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>목소리 학습</p>
                          <p className={`text-[11px] ${voiceEnrolled ? 'text-emerald-500' : (isDarkMode ? 'text-white/40' : 'text-slate-400')}`}>
                            {voiceEnrolled ? '✅ 보스 음성 등록 완료' : '보스를 인식하려면 목소리를 등록하세요.'}
                          </p>
                        </div>
                      </div>
                      <button
                        onClick={() => setShowEnrollModal(true)}
                        className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                          voiceEnrolled
                            ? (isDarkMode ? 'bg-white/5 text-white/60 hover:bg-white/10' : 'bg-slate-100 text-slate-600 hover:bg-slate-200')
                            : 'bg-emerald-500 text-white hover:bg-emerald-600 shadow-md'
                        }`}
                      >
                        {voiceEnrolled ? '재학습' : '학습 시작'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className={`p-6 border-t flex justify-end gap-3 ${isDarkMode ? 'border-white/5 bg-white/2' : 'border-slate-100 bg-slate-50'}`}>
            <button onClick={onClose} className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${isDarkMode ? 'text-white/60 hover:text-white' : 'text-slate-500 hover:text-slate-900'}`}>취소</button>
            <button
              onClick={() => {
                onSaveSettings(localSettings);
                onClose();
              }}
              className={`px-6 py-2 rounded-lg text-sm font-bold transition-all ${isDarkMode ? 'bg-white text-black hover:bg-white/90' : 'bg-blue-600 text-white hover:bg-blue-700 shadow-md'}`}
            >
              변경사항 저장
            </button>
          </div>
        </div>
      </motion.div>

      {/* Voice Enrollment Modal */}
      {showEnrollModal && (
        <VoiceEnrollModal
          isDarkMode={isDarkMode}
          onClose={() => {
            setShowEnrollModal(false);
            // Refresh enrollment status
            fetch('http://127.0.0.1:3107/status').then(r => r.json()).then(d => {
              setVoiceEnrolled(d.enrolled || false);
            }).catch(() => {});
          }}
        />
      )}
    </div>
  );
};
