import React, { useRef, useEffect, useState } from 'react';
import { Camera, Video, VideoOff, RefreshCw, Aperture } from 'lucide-react';
import { cameraService } from '../../services/media/camera';
import { dataLogger } from '../../services/dataLogger';

interface CameraPanelProps {
  isDarkMode: boolean;
  isCameraOn: boolean;
  cameraStream: MediaStream | null;
  onStreamChange?: (stream: MediaStream | null, facing: 'user' | 'environment') => void;
  sessionId?: string;
}

export const CameraPanel: React.FC<CameraPanelProps> = ({
  isDarkMode,
  isCameraOn,
  cameraStream,
  onStreamChange,
  sessionId = 'default'
}) => {
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const recorderRef = useRef<{ recorder: MediaRecorder; chunks: Blob[] } | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [flashMessage, setFlashMessage] = useState('');

  // 스트림 → video 엘리먼트 연결
  useEffect(() => {
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = cameraStream;
    }
  }, [cameraStream]);

  // 녹화 시간 카운터
  useEffect(() => {
    if (isRecording) {
      timerRef.current = setInterval(() => setRecordingTime(t => t + 1), 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
      setRecordingTime(0);
    }
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [isRecording]);

  const showFlash = (msg: string) => {
    setFlashMessage(msg);
    setTimeout(() => setFlashMessage(''), 1500);
  };

  // 📸 스냅샷 촬영
  const handleSnapshot = () => {
    if (!localVideoRef.current) return;
    const canvas = document.createElement('canvas');
    canvas.width = localVideoRef.current.videoWidth;
    canvas.height = localVideoRef.current.videoHeight;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(localVideoRef.current, 0, 0);
      const base64 = canvas.toDataURL('image/jpeg', 0.85).split(',')[1];
      dataLogger.logSnapshot(base64, sessionId);
      showFlash('📸 스냅샷 저장');
    }
  };

  // 🎬 동영상 녹화 토글
  const handleRecordToggle = () => {
    if (!cameraStream) return;

    if (isRecording && recorderRef.current) {
      // 녹화 중지
      cameraService.stopRecording(recorderRef.current.recorder, recorderRef.current.chunks)
        .then(async (url) => {
          // 다운로드 링크 생성
          const a = document.createElement('a');
          a.href = url;
          a.download = `jarvis_rec_${Date.now()}.webm`;
          a.click();

          // G-Drive에도 저장
          try {
            const resp = await fetch(url);
            const blob = await resp.blob();
            const reader = new FileReader();
            reader.onloadend = () => {
              const base64 = (reader.result as string).split(',')[1];
              if (base64) {
                dataLogger.logVideo(base64, sessionId);
              }
            };
            reader.readAsDataURL(blob);
          } catch (e) {
            console.warn('[Camera] G-Drive 동영상 저장 실패:', e);
          }

          showFlash('🎬 녹화 저장 완료');
        });
      recorderRef.current = null;
      setIsRecording(false);
    } else {
      // 녹화 시작
      recorderRef.current = cameraService.startRecording(cameraStream);
      setIsRecording(true);
      showFlash('🔴 녹화 시작');
    }
  };

  // 🔄 전/후면 카메라 전환
  const handleSwitchCamera = async () => {
    if (!cameraStream) return;
    try {
      const { stream, facing } = await cameraService.switchCamera(
        localVideoRef, cameraStream, facingMode
      );
      setFacingMode(facing);
      onStreamChange?.(stream, facing);
      showFlash(`🔄 ${facing === 'user' ? '전면' : '후면'} 카메라`);
    } catch (err) {
      showFlash('⚠️ 카메라 전환 실패');
    }
  };

  // 📷 연속 촬영 (3장)
  const handleBurst = async () => {
    if (!localVideoRef.current) return;
    showFlash('📷📷📷 연속 촬영 중...');
    for (let i = 0; i < 3; i++) {
      await new Promise(r => setTimeout(r, 500));
      const canvas = document.createElement('canvas');
      canvas.width = localVideoRef.current!.videoWidth;
      canvas.height = localVideoRef.current!.videoHeight;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(localVideoRef.current!, 0, 0);
        const base64 = canvas.toDataURL('image/jpeg', 0.85).split(',')[1];
        dataLogger.logSnapshot(base64, sessionId);
      }
    }
    showFlash('✅ 3장 저장 완료');
  };

  const formatTime = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

  return (
    <section className="w-full">
      <div className="space-y-0">
        {/* 영상 영역 */}
        <div className={`relative aspect-video border-y bg-black overflow-hidden group ${isDarkMode ? 'border-white/10' : 'border-slate-200'}`}>
          {isCameraOn ? (
            <video ref={localVideoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-slate-900 to-slate-800">
              <Camera size={32} className="text-slate-600" />
            </div>
          )}

          {/* 상태 뱃지 */}
          <div className="absolute top-2 left-2 flex items-center gap-1.5 px-2 py-1 bg-black/70 backdrop-blur-sm rounded">
            <div className={`size-1.5 rounded-full ${isCameraOn ? (isRecording ? 'bg-red-500 animate-pulse' : 'bg-emerald-500') : 'bg-slate-500'}`} />
            <span className="text-[8px] text-white font-bold uppercase tracking-tighter">
              {isRecording ? `REC ${formatTime(recordingTime)}` : isCameraOn ? '실시간' : '대기중'}
            </span>
          </div>

          {/* 플래시 메시지 */}
          {flashMessage && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/40 backdrop-blur-sm z-10">
              <span className="text-white text-xs font-bold px-3 py-1.5 bg-black/60 rounded-full">{flashMessage}</span>
            </div>
          )}
        </div>

        {/* 컨트롤 버튼 — 카메라 ON 시만 표시 */}
        {isCameraOn && (
          <div className={`flex items-center justify-center gap-2 py-2 px-3 ${isDarkMode ? 'bg-[#0a0a0a]' : 'bg-slate-100'}`}>
            {/* 스냅샷 */}
            <button
              onClick={handleSnapshot}
              title="스냅샷"
              className="p-2 rounded-full bg-white/10 hover:bg-white/20 transition-colors"
            >
              <Camera size={14} className="text-white" />
            </button>

            {/* 동영상 녹화 */}
            <button
              onClick={handleRecordToggle}
              title={isRecording ? '녹화 중지' : '녹화 시작'}
              className={`p-2 rounded-full transition-colors ${isRecording ? 'bg-red-500/30 hover:bg-red-500/50' : 'bg-white/10 hover:bg-white/20'}`}
            >
              {isRecording ? <VideoOff size={14} className="text-red-400" /> : <Video size={14} className="text-white" />}
            </button>

            {/* 연속 촬영 */}
            <button
              onClick={handleBurst}
              title="연속 촬영 (3장)"
              className="p-2 rounded-full bg-white/10 hover:bg-white/20 transition-colors"
            >
              <Aperture size={14} className="text-white" />
            </button>

            {/* 전/후면 전환 */}
            <button
              onClick={handleSwitchCamera}
              title="전/후면 전환"
              className="p-2 rounded-full bg-white/10 hover:bg-white/20 transition-colors"
            >
              <RefreshCw size={14} className="text-white" />
            </button>
          </div>
        )}
      </div>
    </section>
  );
};
