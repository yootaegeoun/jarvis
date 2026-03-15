import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Shield, MessageSquare } from 'lucide-react';
import { AnimatePresence } from 'motion/react';

// Components
import { Sidebar } from './components/layout/Sidebar';
import { MainContent } from './components/chat/MainContent';
import { RightPanel } from './components/layout/RightPanel';
import { SettingsModal } from './components/layout/SettingsModal';
import { ApprovalModal } from './components/chat/ApprovalModal';

// Services
import { geminiClient } from './services/ai/geminiClient';
import { cameraService } from './services/media/camera';
import { ttsService } from './services/media/tts';
import { webSpeechStt } from './services/media/webSpeechStt';
import { voiceIdClient } from './services/media/voiceIdClient';
import { voiceStore } from './features/voice/voice.store';
import { commandOrchestrator, ApprovalRequest } from './features/assistant/commandOrchestrator';
import { dataLogger } from './services/dataLogger';

// Types
import { Message, ChatSession, AppSettings } from './types';

export default function App() {
  // --- Global State ---
  const [selectedModel, setSelectedModel] = useState('gemini-2.5-flash-lite');
  const [isCameraOn, setIsCameraOn] = useState(false);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [isMicOn, setIsMicOn] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(true);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [totalTokens, setTotalTokens] = useState(0);
  const [isThinking, setIsThinking] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [approvalData, setApprovalData] = useState<ApprovalRequest | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const currentAudioRef = useRef<HTMLAudioElement | null>(null);
  const lastMicClickTimeRef = useRef<number>(0);
  const isMicOnRef = useRef(false);

  // isMicOnRef를 항상 최신 isMicOn과 동기화
  useEffect(() => {
    isMicOnRef.current = isMicOn;
  }, [isMicOn]);

  const [settings, setSettings] = useState<AppSettings>(() => {
    try {
      const saved = localStorage.getItem('jarvis_settings');
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return {
      language: 'ko-KR',
      hardwareAcceleration: true,
      responseStyle: 'JARVIS 모드',
      voiceEnabled: true,
      volume: 80,
      micSensitivity: 100,
      customInstructions: '',
    };
  });

  // 설정 변경 시 localStorage에 자동 저장
  useEffect(() => {
    localStorage.setItem('jarvis_settings', JSON.stringify(settings));
  }, [settings]);

  // --- 세션 영속화 (localStorage) ---
  const STORAGE_SESSIONS_KEY = 'jarvis_sessions';
  const STORAGE_ACTIVE_KEY = 'jarvis_active_session';

  const loadSessions = (): ChatSession[] => {
    try {
      const raw = localStorage.getItem(STORAGE_SESSIONS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as ChatSession[];
        // icon은 직렬화 불가 → 복원 시 기본 아이콘 할당
        return parsed.map((s, i) => ({
          ...s,
          icon: i === 0 ? <Shield size={14} /> : <MessageSquare size={14} />
        }));
      }
    } catch (e) {
      console.warn('[Session] localStorage 복원 실패:', e);
    }
    // 기본 세션
    return [{
      id: 'default',
      title: '초기 세션',
      messages: [{
        id: '1',
        sender: 'JARVIS',
        text: '무엇을 명령하시겠습니까? 시스템 아키텍처가 모듈화되었습니다. 더 빠르고 안정적인 연산이 가능합니다.',
        timestamp: new Date().toLocaleString('ko-KR')
      }],
      icon: <Shield size={14} />
    }];
  };

  const [sessions, setSessions] = useState<ChatSession[]>(loadSessions);
  const [activeSessionId, setActiveSessionId] = useState(
    () => localStorage.getItem(STORAGE_ACTIVE_KEY) || 'default'
  );

  // 서버에서 세션 복원 (localStorage 유실 시 폴백)
  useEffect(() => {
    const tryRestoreFromServer = async () => {
      // localStorage에 의미 있는 세션(메시지 2개 이상)이 없으면 서버 복원 시도
      const currentSessions = loadSessions();
      const hasMeaningful = currentSessions.some(s => s.messages.length > 1);
      
      if (!hasMeaningful) {
        console.log('[Session] localStorage에 의미 있는 세션 없음 — 서버 복원 시도');
        const restored = await dataLogger.restoreSessions();
        if (restored && restored.sessions.length > 0) {
          const restoredSessions: ChatSession[] = restored.sessions.map((s: any, i: number) => ({
            ...s,
            icon: i === 0 ? <Shield size={14} /> : <MessageSquare size={14} />
          }));
          setSessions(restoredSessions);
          setActiveSessionId(restoredSessions[0].id);
          // 복원된 세션을 localStorage에 저장
          const serializable = restoredSessions.map(({ icon, ...rest }) => rest);
          localStorage.setItem(STORAGE_SESSIONS_KEY, JSON.stringify(serializable));
          localStorage.setItem(STORAGE_ACTIVE_KEY, restoredSessions[0].id);
          console.log(`[Session] ✅ 서버에서 ${restoredSessions.length}개 세션 복원 완료 (source: ${restored.source})`);
        }
      }
    };
    tryRestoreFromServer();
  }, []);

  // 세션 자동 저장 (디바운스 500ms)
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      try {
        // icon 제외하고 저장
        const serializable = sessions.map(({ icon, ...rest }) => rest);
        localStorage.setItem(STORAGE_SESSIONS_KEY, JSON.stringify(serializable));
        localStorage.setItem(STORAGE_ACTIVE_KEY, activeSessionId);
        // 서버 백업 (비동기, 실패해도 무시)
        dataLogger.backupSessions(serializable);
      } catch (e) {
        console.warn('[Session] localStorage 저장 실패:', e);
      }
    }, 500);
    return () => { if (saveTimerRef.current) clearTimeout(saveTimerRef.current); };
  }, [sessions, activeSessionId]);

  const activeSession = sessions.find(s => s.id === activeSessionId) || sessions[0];

  // --- Handlers ---
  const setMicEnabled = (enabled: boolean, reason: string) => {
    const now = Date.now();
    const timeSinceLastClick = now - lastMicClickTimeRef.current;

    console.log(`[MicControl] Requested change to: ${enabled}. Reason: ${reason} (Last change was ${timeSinceLastClick}ms ago)`);

    // 1. Critical Guard: Ignore rapid repetitive UI triggers (debounce/throttling)
    if (reason.includes("Click") && timeSinceLastClick < 100) {
      console.warn(`[MicControl] IGNORED: Rapid repetitive UI trigger detected (${timeSinceLastClick}ms).`);
      return;
    }

    // 2. Redundancy Guard: Don't flip to current state
    if (enabled === isMicOn) {
      console.log(`[MicControl] IGNORED: Redundant state change to ${enabled}.`);
      return;
    }

    lastMicClickTimeRef.current = now;
    console.log(`[MicControl] COMPLYING: isMicOn ${isMicOn} -> ${enabled}`);
    setIsMicOn(enabled);
  };

  const handleNewSession = () => {
    const newId = Date.now().toString();
    const newSession: ChatSession = {
      id: newId,
      title: '새 대화',
      messages: [
        {
          id: 'init',
          sender: 'JARVIS',
          text: '새로운 세션이 시작되었습니다. 보스, 무엇을 도와드릴까요?',
          timestamp: new Date().toLocaleString('ko-KR')
        }
      ],
      icon: <MessageSquare size={14} />
    };
    setSessions(prev => [newSession, ...prev]);
    setActiveSessionId(newId);
  };

  const handleDeleteSession = (id: string) => {
    setSessions(prev => {
      const filtered = prev.filter(s => s.id !== id);
      if (filtered.length === 0) {
        // 마지막 세션 삭제 시 새 세션 자동 생성
        handleNewSession();
        return filtered;
      }
      if (activeSessionId === id) {
        setActiveSessionId(filtered[0].id);
      }
      return filtered;
    });
  };

  const handleUpdateMessages = (sessionId: string, updater: (msgs: Message[]) => Message[]) => {
    setSessions(prev => prev.map(s => {
      if (s.id === sessionId) {
        const newMsgs = updater(s.messages);
        // C1: 에러 메시지 자동 제거 (10초 후)
        const lastMsg = newMsgs[newMsgs.length - 1];
        if (lastMsg && typeof lastMsg.text === 'string' && /^[❌⏳⚠️🔒🌐]/.test(lastMsg.text)) {
          setTimeout(() => {
            setSessions(p => p.map(ss => {
              if (ss.id === sessionId) {
                return { ...ss, messages: ss.messages.filter(m => m.id !== lastMsg.id) };
              }
              return ss;
            }));
          }, 10000);
        }
        return { ...s, messages: newMsgs };
      }
      return s;
    }));
  };

  const handleDeleteMessage = (messageId: string) => {
    handleUpdateMessages(activeSessionId, msgs => msgs.filter(m => m.id !== messageId));
  };

  const toggleCamera = async () => {
    if (isCameraOn) {
      cameraService.stopCamera(videoRef);
      setCameraStream(null);
      setIsCameraOn(false);
    } else {
      try {
        const stream = await cameraService.startCamera(videoRef);
        setCameraStream(stream);
        setIsCameraOn(true);
      } catch (err) {
        alert("카메라 접근 권한이 필요합니다.");
      }
    }
  };

  const speakResponse = async (text: string) => {
    if (currentAudioRef.current) {
      currentAudioRef.current.pause();
      currentAudioRef.current = null;
    }

    // 🔊 TTS 재생 전 STT를 TTS 모드로 전환 (마이크가 자비스 목소리를 듣지 않도록)
    if (isMicOnRef.current) {
      webSpeechStt.enterTtsMode();
    }

    voiceStore.setSpeaking(true);
    try {
      const audio = await ttsService.speak(
        text,
        () => setIsSpeaking(true),
        () => {
          // ✅ TTS 완료 콜백 — 여기서 STT 복귀해야 에코 방지됨
          setIsSpeaking(false);
          voiceStore.setSpeaking(false);
          currentAudioRef.current = null;

          // 🔇 에코 쿨다운: TTS 끝난 후 800ms 대기 → 스피커 잔향 소멸 후 STT 복귀
          if (isMicOnRef.current) {
            setTimeout(() => {
              if (isMicOnRef.current) {
                webSpeechStt.resumeCommand();
                setInterimTranscript('');
                voiceStore.setStatus('listening');
                console.log('[STT] 🎤 에코 쿨다운 완료 → COMMAND 모드 복귀');
              }
            }, 800);
          }
        },
        (err) => {
          setIsSpeaking(false);
          voiceStore.setSpeaking(false);
          currentAudioRef.current = null;
          console.error('[TTS Error]', err);
          // 에러 시에도 STT 복귀
          if (isMicOnRef.current) {
            setTimeout(() => {
              if (isMicOnRef.current) {
                webSpeechStt.resumeCommand();
                setInterimTranscript('');
                voiceStore.setStatus('listening');
              }
            }, 500);
          }
        }
      );
      if (audio) currentAudioRef.current = audio;
    } catch (e) {
      console.error('[speakResponse Error]', e);
      setIsSpeaking(false);
      voiceStore.setSpeaking(false);
      // 예외 시에도 STT 복귀
      if (isMicOnRef.current) {
        webSpeechStt.resumeCommand();
        setInterimTranscript('');
        voiceStore.setStatus('listening');
      }
    }
  };

  const stopSpeaking = () => {
    // Gemini Audio 중단
    if (currentAudioRef.current) {
      currentAudioRef.current.pause();
      currentAudioRef.current = null;
    }
    // 브라우저 speechSynthesis 중단
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
    voiceStore.setSpeaking(false);
    // 중단 후 호출어 대기로 복귀
    if (isMicOnRef.current) {
      webSpeechStt.resumeStandby();
      setInterimTranscript('');
      voiceStore.setStatus('listening');
    }
  };

  const handleSendMessage = async (text?: string, method?: 'text' | 'voice', file?: { data: string; mimeType: string } | null) => {
    console.log(`[handleSendMessage] 호출됨 — text: "${text}", method: ${method}, isThinking: ${isThinking}`);
    if (isThinking) {
      console.warn('[handleSendMessage] isThinking=true → 요청 무시됨!');
      return;
    }

    // C2: 세션 제목 자동 생성 — 첫 사용자 메시지 시
    if (text && activeSession.title === '새 대화') {
      geminiClient.generateContent(
        'gemini-2.0-flash',
        [{ role: 'user', parts: [{ text: `다음 질문을 10자 이내 한글로 요약해 제목을 만들어. 따옴표/설명 없이 제목만:\n${text.substring(0, 100)}` }] }],
        '제목 생성기. 간결한 제목만 출력.'
      ).then(res => {
        const title = (res.text || '').trim().substring(0, 20) || text.substring(0, 15);
        setSessions(prev => prev.map(s => s.id === activeSessionId ? { ...s, title } : s));
      }).catch(() => {
        setSessions(prev => prev.map(s => s.id === activeSessionId ? { ...s, title: text.substring(0, 15) } : s));
      });
    }

    await commandOrchestrator.handleCommand(
      {
        text,
        method,
        file,
        isCameraOn,
        videoRef,
        activeSessionId,
        selectedModel,
        messages: activeSession.messages,
        customInstructions: settings.customInstructions,
      },
      {
        setIsThinking,
        updateMessages: handleUpdateMessages,
        setTotalTokens,
        speakResponse,
        setError: (err) => voiceStore.setError(err),
        showApproval: (data) => setApprovalData(data),
      }
    );
  };

  const lastTranscriptRef = useRef('');

  // --- 호출어("자비스") 기반 상시 대기 STT ---
  useEffect(() => {
    if (isMicOn) {
      console.log("[Voice] 직접 명령 모드 시작");
      voiceStore.setStatus('listening');

      const started = webSpeechStt.startDirect({
        onModeChange: (mode) => {
          console.log(`[Voice] 모드 전환: ${mode}`);
          if (mode === 'STANDBY') {
            voiceStore.setStatus('listening');
          } else if (mode === 'COMMAND') {
            voiceStore.setStatus('processing');
          }
        },
        onWakeWord: () => {
          console.log("[Voice] \uD83C\uDFAF 호출어 감지! 명령 대기 중...");
          setInterimTranscript('네, 보스. 말씀하세요.');
        },
        onInterim: (text) => {
          setInterimTranscript(text);
        },
        onCommand: async (text, audioBase64) => {
          console.log("[Voice] ✅ 명령 확정:", text);
          setInterimTranscript('');

          // 🔒 화자 검증: 등록된 사용자인지 확인 후 명령 실행
          if (audioBase64) {
            try {
              const result = await voiceIdClient.verify(audioBase64);
              console.log(`[VoiceID] 검증 결과: user=${result.user}, similarity=${result.similarity}, recognized=${result.recognized}`);
              
              if (!result.recognized) {
                // 미인식 음성 → 경고 표시, 명령 차단
                console.warn(`[VoiceID] ❌ 미인식 음성 (유사도: ${result.similarity})`);
                setInterimTranscript(`🔒 음성이 인식되지 않았습니다 (유사도: ${(result.similarity * 100).toFixed(0)}%)`);
                setTimeout(() => setInterimTranscript(''), 3000);
                return;
              }
            } catch (err) {
              // 서버 연결 실패 → 명령 허용 (failsafe)
              console.warn('[VoiceID] 검증 서버 연결 실패 → 명령 허용 (failsafe)');
            }

            // 🧠 자동 학습: 인증된 보스 음성으로 voiceprint 강화 (비동기)
            voiceIdClient.learn('보스', audioBase64).catch(() => {});
          }

          handleSendMessage(text, 'voice');
        },
        onInterrupt: () => {
          console.log("[Voice] 🛑 보스 음성 감지 — TTS 중단");
          // TTS 즉시 중단
          if (currentAudioRef.current) {
            currentAudioRef.current.pause();
            currentAudioRef.current = null;
          }
          window.speechSynthesis?.cancel();
          setIsSpeaking(false);
          voiceStore.setSpeaking(false);
          setInterimTranscript('');
          // STT를 COMMAND 모드로 복귀 (새 명령 대기)
          setTimeout(() => {
            if (isMicOnRef.current) {
              webSpeechStt.resumeCommand();
              voiceStore.setStatus('listening');
            }
          }, 300);
        },
        onError: (error) => {
          console.error("[Voice] STT 에러:", error);
          voiceStore.setError(error);
        },
        onEnd: () => {
          if (!isMicOn) voiceStore.setStatus('idle');
        }
      });

      if (!started) {
        setIsMicOn(false);
        voiceStore.setError('음성인식을 시작할 수 없습니다.');
      }
    } else {
      webSpeechStt.stop();
      setInterimTranscript('');
      voiceStore.setStatus('idle');
    }
  }, [isMicOn]);

  useEffect(() => {
    voiceStore.setMic(isMicOn);
    if (isMicOn) {
      voiceStore.setStatus('listening');
    }
  }, [isMicOn]);

  // --- UI Configuration & Pre-init ---
  useEffect(() => {
    document.title = "JARVIS AI ASSISTANT";
  }, []);

  return (
    <div className={`flex h-screen w-full overflow-hidden ${isDarkMode ? 'bg-[#121212] dark' : 'bg-[#f5f5f5] light'}`}>
      <Sidebar
        isDarkMode={isDarkMode}
        setIsDarkMode={setIsDarkMode}
        onOpenSettings={() => setIsSettingsOpen(true)}
        isOpen={isSidebarOpen}
        setIsOpen={setIsSidebarOpen}
        sessions={sessions}
        activeSessionId={activeSessionId}
        onSwitchSession={setActiveSessionId}
        onNewSession={handleNewSession}
        onDeleteSession={handleDeleteSession}
      />
      <MainContent
        selectedModel={selectedModel}
        isCameraOn={isCameraOn}
        setIsCameraOn={setIsCameraOn}
        isMicOn={isMicOn}
        setIsMicOn={(val: boolean) => setMicEnabled(val, "Component UI Click")}
        videoRef={videoRef}
        cameraStream={cameraStream}
        toggleCamera={toggleCamera}
        isDarkMode={isDarkMode}
        onOpenSidebar={() => setIsSidebarOpen(true)}
        messages={activeSession.messages}
        onSendMessage={handleSendMessage}
        isThinking={isThinking}
        isSpeaking={isSpeaking}
        stopSpeaking={stopSpeaking}
        interimTranscript={interimTranscript}
        onDeleteMessage={handleDeleteMessage}
      />
      <RightPanel
        selectedModel={selectedModel}
        setSelectedModel={setSelectedModel}
        isCameraOn={isCameraOn}
        cameraStream={cameraStream}
        isDarkMode={isDarkMode}
        totalTokens={totalTokens}
        activeSessionId={activeSessionId}
      />

      <AnimatePresence>
        {isSettingsOpen && (
          <SettingsModal
            isOpen={isSettingsOpen}
            onClose={() => setIsSettingsOpen(false)}
            isDarkMode={isDarkMode}
            settings={settings}
            onSaveSettings={setSettings}
          />
        )}
      </AnimatePresence>

      {/* 승인 모달 — 위험 명령(삭제/종료) 시 보스 확인 */}
      {approvalData && (
        <ApprovalModal
          message={approvalData.message}
          onApprove={() => {
            commandOrchestrator.handleApproval(true);
            setApprovalData(null);
          }}
          onReject={() => {
            commandOrchestrator.handleApproval(false);
            setApprovalData(null);
          }}
        />
      )}


    </div>
  );
}
