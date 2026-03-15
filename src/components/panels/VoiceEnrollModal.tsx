import React, { useState, useRef, useCallback } from 'react';
import { X, Loader, UserPlus } from 'lucide-react';

const VOICE_ID_SERVER = 'http://127.0.0.1:3107';

// 녹음할 문장 목록
const ENROLLMENT_SENTENCES = [
  '안녕하세요 자비스, 오늘 날씨를 알려주세요.',
  '자비스, 내일 일정을 확인해줘.',
  '보고서를 작성해서 메일로 보내줘.',
  '오늘 뉴스 좀 검색해봐.',
  '자비스, 음악 틀어줘.',
];

/**
 * AudioContext로 WAV PCM 녹음 — librosa 호환용
 * MediaRecorder의 webm 대신 순수 WAV를 생성
 */
function encodeWAV(samples: Float32Array, sampleRate: number): Blob {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);

  // WAV 헤더
  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };
  writeString(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, samples.length * 2, true);

  // PCM 데이터
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
  }
  return new Blob([buffer], { type: 'audio/wav' });
}

interface VoiceEnrollModalProps {
  isDarkMode: boolean;
  onClose: () => void;
}

export const VoiceEnrollModal: React.FC<VoiceEnrollModalProps> = ({ isDarkMode, onClose }) => {
  const [step, setStep] = useState(0); // 0 = intro, 1~5 = 녹음, 6 = 완료
  const [userName, setUserName] = useState('보스');
  const [isRecording, setIsRecording] = useState(false);
  const isRecordingRef = useRef(false);
  const [samples, setSamples] = useState<string[]>([]);
  const [processing, setProcessing] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [existingUsers, setExistingUsers] = useState<{name: string, sample_count: number}[]>([]);

  const audioContextRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const recordedChunksRef = useRef<Float32Array[]>([]);

  // 기존 사용자 목록 조회
  React.useEffect(() => {
    fetch(`${VOICE_ID_SERVER}/status`).then(r => r.json()).then(d => {
      setExistingUsers(d.users || []);
    }).catch(() => {});
  }, []);

  const startRecording = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, sampleRate: 16000 },
      });
      streamRef.current = stream;
      recordedChunksRef.current = [];

      const audioContext = new AudioContext({ sampleRate: 16000 });
      audioContextRef.current = audioContext;

      const source = audioContext.createMediaStreamSource(stream);
      const processor = audioContext.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;

      processor.onaudioprocess = (e) => {
        const data = e.inputBuffer.getChannelData(0);
        recordedChunksRef.current.push(new Float32Array(data));
      };

      source.connect(processor);
      processor.connect(audioContext.destination);
      setIsRecording(true);
      isRecordingRef.current = true;

      // 5초 후 자동 정지
      setTimeout(() => {
        if (isRecordingRef.current) {
          doStopRecording();
        }
      }, 5000);
    } catch (err: any) {
      console.error('[VoiceEnroll] 마이크 접근 실패:', err);
      setResult(`❌ 마이크 접근 실패: ${err?.message || '브라우저 마이크 권한을 확인하세요.'}`);
    }
  }, []);

  const doStopRecording = useCallback(() => {
    if (!isRecordingRef.current && recordedChunksRef.current.length === 0) return;
    isRecordingRef.current = false;

    // 스트림 정리
    streamRef.current?.getTracks().forEach(t => t.stop());
    processorRef.current?.disconnect();
    audioContextRef.current?.close();

    // Float32Array 합치기
    const totalLength = recordedChunksRef.current.reduce((acc, c) => acc + c.length, 0);
    const merged = new Float32Array(totalLength);
    let offset = 0;
    for (const chunk of recordedChunksRef.current) {
      merged.set(chunk, offset);
      offset += chunk.length;
    }
    recordedChunksRef.current = [];

    // WAV로 인코딩
    const wavBlob = encodeWAV(merged, 16000);
    const reader = new FileReader();
    reader.onload = () => {
      const base64 = (reader.result as string).split(',')[1];
      setSamples(prev => [...prev, base64]);
      setStep(prev => prev + 1);
    };
    reader.readAsDataURL(wavBlob);
    setIsRecording(false);
  }, []);

  // 🔄 5개 샘플 모이면 자동 제출
  React.useEffect(() => {
    if (samples.length >= ENROLLMENT_SENTENCES.length && !processing && !result) {
      console.log('[VoiceEnroll] 🧠 5개 샘플 수집 완료 — 자동 제출');
      setProcessing(true);
      fetch(`${VOICE_ID_SERVER}/enroll`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user: userName, samples }),
      })
        .then(r => r.json())
        .then(data => {
          if (data.success) {
            setResult(`✅ ${data.message}`);
            setStep(ENROLLMENT_SENTENCES.length + 1);
          } else {
            setResult(`❌ ${data.error || '등록 실패'}`);
          }
        })
        .catch(() => {
          setResult('❌ 서버 연결 실패. 화자 인식 서버가 실행 중인지 확인하세요.');
        })
        .finally(() => setProcessing(false));
    }
  }, [samples]);

  const submitEnrollment = useCallback(async () => {
    setProcessing(true);
    try {
      const res = await fetch(`${VOICE_ID_SERVER}/enroll`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user: userName, samples }),
      });
      const data = await res.json();
      if (data.success) {
        setResult(`✅ ${data.message}`);
        setStep(ENROLLMENT_SENTENCES.length + 1);
      } else {
        setResult(`❌ ${data.error || '등록 실패'}`);
      }
    } catch (err) {
      setResult('❌ 서버 연결 실패. 화자 인식 서버가 실행 중인지 확인하세요.');
    }
    setProcessing(false);
  }, [samples, userName]);

  const bg = isDarkMode ? 'bg-[#1a1a1a]' : 'bg-white';
  const border = isDarkMode ? 'border-white/10' : 'border-slate-200';
  const text = isDarkMode ? 'text-white' : 'text-slate-900';
  const subText = isDarkMode ? 'text-white/60' : 'text-slate-500';

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50 backdrop-blur-sm">
      <div className={`${bg} ${text} rounded-2xl border ${border} shadow-2xl p-8 max-w-md w-full mx-4`}>
        {/* 헤더 */}
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-bold flex items-center gap-2">
            🎤 목소리 학습하기
          </h2>
          <button onClick={onClose} className={`p-1.5 rounded-lg hover:bg-white/10`}>
            <X size={18} />
          </button>
        </div>

        {/* Step 0: 인트로 */}
        {step === 0 && (
          <div className="space-y-4">
            <div>
              <label className={`text-xs font-bold uppercase tracking-wider ${subText}`}>사용자 이름</label>
              <input
                value={userName}
                onChange={(e) => setUserName(e.target.value)}
                placeholder="이름을 입력하세요"
                className={`mt-2 w-full px-4 py-3 rounded-xl border text-sm font-medium focus:outline-none focus:ring-1 ${isDarkMode ? 'bg-white/5 border-white/10 text-white focus:ring-white/20' : 'bg-slate-50 border-slate-200 text-slate-900 focus:ring-blue-500/20'}`}
              />
            </div>

            {/* 기존 등록 사용자 표시 */}
            {existingUsers.length > 0 && (
              <div className={`p-3 rounded-xl border ${border} ${isDarkMode ? 'bg-white/5' : 'bg-slate-50'}`}>
                <p className={`text-[11px] font-bold uppercase tracking-wider mb-2 ${subText}`}>등록된 사용자</p>
                <div className="flex flex-wrap gap-2">
                  {existingUsers.map(u => (
                    <span key={u.name} className={`px-3 py-1 rounded-full text-xs font-medium ${isDarkMode ? 'bg-emerald-500/10 text-emerald-400' : 'bg-emerald-50 text-emerald-600'}`}>
                      ✅ {u.name} ({u.sample_count}개 샘플)
                    </span>
                  ))}
                </div>
              </div>
            )}

            <p className={`text-sm ${subText}`}>
              목소리를 학습하면 자비스가 등록된 사용자를 인식합니다.
              <br /><br />
              5개 문장을 차례로 읽어주세요 (각 5초).
              <br />
              <span className={`text-xs ${isDarkMode ? 'text-white/30' : 'text-slate-400'}`}>
                💡 대화할수록 자동으로 학습하여 인식률이 올라갑니다.
              </span>
            </p>
            <button
              onClick={() => setStep(1)}
              disabled={!userName.trim()}
              className="w-full py-3 rounded-xl bg-emerald-500 text-white font-bold text-sm hover:bg-emerald-600 transition-all disabled:opacity-50"
            >
              <UserPlus size={16} className="inline mr-2" />
              {existingUsers.some(u => u.name === userName) ? `${userName} 재학습 시작` : `${userName} 등록 시작`} →
            </button>
          </div>
        )}

        {/* Step 1~5: 녹음 */}
        {step >= 1 && step <= ENROLLMENT_SENTENCES.length && (
          <div className="space-y-4">
            <div className={`text-xs font-bold uppercase tracking-widest ${subText}`}>
              {step} / {ENROLLMENT_SENTENCES.length}
            </div>
            {/* 진행 바 */}
            <div className={`h-1 rounded-full overflow-hidden ${isDarkMode ? 'bg-white/10' : 'bg-slate-200'}`}>
              <div
                className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                style={{ width: `${((step - 1) / ENROLLMENT_SENTENCES.length) * 100}%` }}
              />
            </div>
            <div className={`p-4 rounded-xl border ${border} ${isDarkMode ? 'bg-white/5' : 'bg-slate-50'}`}>
              <p className="text-sm font-medium">"{ENROLLMENT_SENTENCES[step - 1]}"</p>
            </div>
            <p className={`text-xs ${subText}`}>위 문장을 자연스럽게 읽어주세요 (5초)</p>

            {/* 녹음 진행 표시 */}
            {isRecording && (
              <div className="flex items-center gap-2 justify-center">
                <div className="w-3 h-3 rounded-full bg-red-500 animate-pulse" />
                <span className="text-red-500 text-sm font-bold">녹음 중...</span>
              </div>
            )}

            <button
              onClick={isRecording ? doStopRecording : startRecording}
              disabled={samples.length >= step}
              className={`w-full py-3 rounded-xl font-bold text-sm transition-all ${
                isRecording
                  ? 'bg-red-500 text-white hover:bg-red-600'
                  : samples.length >= step
                  ? 'bg-emerald-500/20 text-emerald-500 cursor-default'
                  : 'bg-emerald-500 text-white hover:bg-emerald-600'
              }`}
            >
              {samples.length >= step ? '✅ 녹음 완료' : isRecording ? '■ 녹음 중지' : '🎤 녹음 시작'}
            </button>

            {samples.length >= step && step < ENROLLMENT_SENTENCES.length && (
              <button
                onClick={() => setStep(prev => prev + 1)}
                className={`w-full py-2 rounded-xl text-sm font-medium border ${border} hover:bg-white/5`}
              >
                다음 문장 →
              </button>
            )}

            {samples.length >= ENROLLMENT_SENTENCES.length && step === ENROLLMENT_SENTENCES.length && (
              <button
                onClick={submitEnrollment}
                disabled={processing}
                className="w-full py-3 rounded-xl bg-blue-500 text-white font-bold text-sm hover:bg-blue-600 transition-all flex items-center justify-center gap-2"
              >
                {processing ? <><Loader size={16} className="animate-spin" /> 분석 중...</> : '🧠 목소리 학습 완료하기'}
              </button>
            )}
          </div>
        )}

        {/* Step 6: 완료 */}
        {step > ENROLLMENT_SENTENCES.length && (
          <div className="space-y-4 text-center">
            <div className="text-4xl">🎉</div>
            <p className="text-sm font-medium">{result}</p>
            <p className={`text-xs ${subText}`}>
              이제 자비스가 {userName}님의 목소리를 인식합니다.
              <br />대화할수록 자동으로 더 정확해집니다.
            </p>
            <button
              onClick={onClose}
              className="w-full py-3 rounded-xl bg-emerald-500 text-white font-bold text-sm hover:bg-emerald-600 transition-all"
            >
              완료
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
