/**
 * Web Speech API 기반 STT 서비스 — 호출어("자비스") 감지 + 명령 수집 모드
 * 
 * 상태 머신:
 *   STANDBY  → 항시 대기. 인식된 텍스트에서 "자비스"를 감지하면 COMMAND로 전환
 *   COMMAND  → 명령 수집. 호출어 이후의 텍스트를 수집하여 onCommand 콜백으로 전달
 *   (외부)   → TTS 응답 완료 후 resumeStandby()를 호출하면 다시 STANDBY로 복귀
 */

type SttMode = 'STANDBY' | 'COMMAND' | 'TTS_PLAYING';

interface SpeechRecognitionEvent extends Event {
    results: SpeechRecognitionResultList;
    resultIndex: number;
}

interface SpeechRecognitionErrorEvent extends Event {
    error: string;
    message: string;
}

type SttCallbacks = {
    /** 현재 모드가 바뀔 때 (UI 상태 업데이트용) */
    onModeChange?: (mode: SttMode) => void;
    /** STANDBY 중 호출어 감지 시 */
    onWakeWord?: () => void;
    /** COMMAND 모드에서 중간 인식 결과 (실시간 표시) */
    onInterim?: (text: string) => void;
    /** COMMAND 모드에서 최종 명령 확정 (AI 전송 + 음성 데이터) */
    onCommand?: (text: string, audioBase64?: string) => void;
    /** TTS 재생 중 보스 음성 감지 (TTS 중단용) */
    onInterrupt?: () => void;

    /** 에러 발생 */
    onError?: (error: string) => void;
    /** 인식 종료 */
    onEnd?: () => void;
};

const WAKE_WORD = '자비스';

class WebSpeechSttService {
    private recognition: any = null;
    private isRunning = false;
    private shouldRestart = false;
    private callbacks: SttCallbacks = {};
    private mode: SttMode = 'STANDBY';
    private commandBuffer = '';
    private resultStartIndex = 0;  // 현재 세그먼트 시작 인덱스
    private lastResultsLength = 0;  // 마지막 onresult의 results.length

    // 음성 캡처 (자동 학습용)
    private audioContext: AudioContext | null = null;
    private audioProcessor: ScriptProcessorNode | null = null;
    private capturedChunks: Float32Array[] = [];
    private isCapturing = false;

    /** 브라우저 지원 여부 */
    isSupported(): boolean {
        return !!(window as any).webkitSpeechRecognition || !!(window as any).SpeechRecognition;
    }

    /** 현재 모드 */
    getMode(): SttMode {
        return this.mode;
    }

    /** 음성 인식 시작 (STANDBY 모드 — 호출어 대기) */
    start(callbacks: SttCallbacks): boolean {
        if (!this.isSupported()) {
            console.error("[STT] Web Speech API 미지원 브라우저");
            callbacks.onError?.("Chrome 브라우저를 사용해주세요.");
            return false;
        }

        if (this.isRunning) {
            console.warn("[STT] 이미 실행 중");
            return true;
        }

        this.callbacks = callbacks;
        this.shouldRestart = true;
        this.mode = 'STANDBY';
        this.commandBuffer = '';
        this.callbacks.onModeChange?.('STANDBY');

        this.initRecognition();
        return true;
    }

    /** 음성 인식 시작 (COMMAND 모드 — 바로 명령 수집) */
    startDirect(callbacks: SttCallbacks): boolean {
        if (!this.isSupported()) {
            console.error("[STT] Web Speech API 미지원 브라우저");
            callbacks.onError?.("Chrome 브라우저를 사용해주세요.");
            return false;
        }

        if (this.isRunning) {
            // 이미 실행 중이면 모드만 변경
            this.callbacks = callbacks;
            this.mode = 'COMMAND';
            this.commandBuffer = '';
            this.callbacks.onModeChange?.('COMMAND');
            console.log("[STT] COMMAND 모드로 전환 (직접 명령)");
            return true;
        }

        this.callbacks = callbacks;
        this.shouldRestart = true;
        this.mode = 'COMMAND';
        this.commandBuffer = '';
        this.callbacks.onModeChange?.('COMMAND');

        this.initRecognition();
        console.log("[STT] 직접 명령 모드 시작 — 바로 말씀하세요");
        return true;
    }

    /** TTS 재생 모드 진입 — STT 유지하되 음성 감지 시 인터럽트 */
    enterTtsMode(): void {
        console.log("[STT] 🔊 TTS 재생 모드 — 보스 음성 감지 시 인터럽트");
        if (this.commandSilenceTimer) clearTimeout(this.commandSilenceTimer);
        this.mode = 'TTS_PLAYING';
        this.commandBuffer = '';
        // STT는 계속 실행 — onresult에서 인터럽트 감지
    }

    /** TTS 완료 후 COMMAND 모드로 복귀 */
    resumeCommand(): void {
        console.log("[STT] ▶️ COMMAND 모드 복귀");
        this.shouldRestart = true;
        this.mode = 'COMMAND';
        this.commandBuffer = '';
        this.resultStartIndex = this.lastResultsLength;  // TTS 중 쌓인 결과 스킵
        this.callbacks.onModeChange?.('COMMAND');

        if (!this.isRunning) {
            this.initRecognition();
        }
    }

    /** TTS 응답 완료 후 호출 — STANDBY로 복귀 */
    resumeStandby(): void {
        console.log("[STT] STANDBY 복귀");
        this.mode = 'STANDBY';
        this.commandBuffer = '';
        this.callbacks.onModeChange?.('STANDBY');

        // 인식이 꺼져 있다면 재시작
        if (!this.isRunning && this.shouldRestart) {
            this.initRecognition();
        }
    }

    /** 음성 인식 완전 중지 */
    stop(): void {
        this.shouldRestart = false;
        this.mode = 'STANDBY';
        this.commandBuffer = '';
        if (this.recognition) {
            try { this.recognition.stop(); } catch (e) { }
            this.isRunning = false;
            console.log("[STT] 완전 중지");
        }
        // 마이크 스트림 정리
        if ((this as any)._micStream) {
            (this as any)._micStream.getTracks().forEach((t: MediaStreamTrack) => t.stop());
            (this as any)._micStream = null;
        }
    }

    getIsRunning(): boolean {
        return this.isRunning;
    }

    // --- 내부 로직 ---

    private initRecognition(): void {
        const SR = (window as any).webkitSpeechRecognition || (window as any).SpeechRecognition;
        this.recognition = new SR();
        this.recognition.lang = 'ko-KR';
        this.recognition.interimResults = true;
        this.recognition.continuous = true;
        this.recognition.maxAlternatives = 3; // 후보 3개 → 인식율 향상

        // 마이크 오디오 최적화: 브라우저가 자동으로 적용
        try {
            navigator.mediaDevices.getUserMedia({
                audio: {
                    echoCancellation: true,    // 에코 취소 ON (TTS 음성 간섭 방지)
                    noiseSuppression: true,    // 노이즈 억제 ON (주변 소음 필터링)
                    autoGainControl: true,     // 자동 게인 ON (작은 소리 증폭)
                }
            }).then(stream => {
                // 스트림 얻어서 브라우저에 마이크 허용 상태 유지
                // Web Speech API가 이 설정된 마이크를 사용
                (this as any)._micStream = stream;
                console.log('[STT] 🎤 마이크 최적화 완료 — AGC ON, NS OFF, EC OFF');
            }).catch(() => {
                console.log('[STT] 마이크 최적화 스킵');
            });
        } catch (e) { /* 무시 */ }

        this.recognition.onstart = () => {
            this.isRunning = true;
            console.log(`[STT] 시작됨 — 모드: ${this.mode}`);
        };

        this.recognition.onresult = (event: SpeechRecognitionEvent) => {
            // 현재 세그먼트만 읽기 (resultStartIndex 이후)
            let currentTranscript = '';
            let hasInterim = false;

            for (let i = this.resultStartIndex; i < event.results.length; i++) {
                currentTranscript += event.results[i][0].transcript;
                if (!event.results[i].isFinal) {
                    hasInterim = true;
                }
            }

            const trimmed = currentTranscript.trim();
            this.lastResultsLength = event.results.length;  // 최신 길이 저장

            // TTS 재생 중 — 중단 키워드만 감지, 나머지 무시 (에코 방지)
            if (this.mode === 'TTS_PLAYING') {
                // 중단 키워드 감지
                const STOP_KEYWORDS = ['멈춰', '중지', '그만', '스톱', 'stop'];
                const lower = trimmed.toLowerCase();
                if (STOP_KEYWORDS.some(kw => lower.includes(kw))) {
                    console.log(`[STT] 🛑 TTS 중단 키워드 감지: "${trimmed}"`);
                    this.resultStartIndex = event.results.length;
                    this.callbacks.onInterrupt?.();
                    return;
                }
                // 에코 텍스트 스킵 — resultStartIndex만 전진
                this.resultStartIndex = event.results.length;
                return;
            }

            if (this.mode === 'STANDBY') {
                // 호출어 감지
                const lower = trimmed.toLowerCase();
                if (lower.includes(WAKE_WORD)) {
                    console.log(`[STT] 🎯 호출어 감지! "${trimmed}"`);
                    this.mode = 'COMMAND';
                    this.commandBuffer = '';
                    this.resultStartIndex = event.results.length;  // 호출어 부분 스킵
                    this.callbacks.onModeChange?.('COMMAND');
                    this.callbacks.onWakeWord?.();
                    this.startAudioCapture();  // 호출어 감지 → 음성 캡처 시작

                    // "자비스" 뒤 텍스트 추출
                    const idx = lower.indexOf(WAKE_WORD);
                    const afterWake = trimmed.substring(idx + WAKE_WORD.length).trim();

                    if (afterWake.length > 0) {
                        this.commandBuffer = afterWake;
                        this.callbacks.onInterim?.(afterWake);
                        if (event.results[event.results.length - 1].isFinal) {
                            this.startSilenceTimer();
                        }
                    }
                }
            } else if (this.mode === 'COMMAND') {
                // 명령 수집: 현재 세그먼트 텍스트만 표시
                if (trimmed.length > 0) {
                    this.commandBuffer = trimmed;
                    this.callbacks.onInterim?.(trimmed);
                }

                // final 결과가 있으면 침묵 타이머 리셋
                if (event.results[event.results.length - 1].isFinal) {
                    this.startSilenceTimer();
                }
            }
        };

        this.recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
            if (event.error === 'no-speech' || event.error === 'aborted') return;
            console.error("[STT] 에러:", event.error);
            this.callbacks.onError?.(event.error);
        };

        this.recognition.onend = () => {
            this.isRunning = false;
            this.resultStartIndex = 0;  // 엔진 재시작 시 인덱스 리셋
            if (this.shouldRestart) {
                try { this.recognition.start(); } catch (e) {
                    console.warn("[STT] 재시작 실패:", e);
                    this.callbacks.onEnd?.();
                }
            } else {
                this.callbacks.onEnd?.();
            }
        };

        try {
            this.recognition.start();
            console.log("[STT] 인식 엔진 기동 — 호출어 대기 중...");
        } catch (e) {
            console.error("[STT] 시작 실패:", e);
            this.callbacks.onError?.("음성 인식 시작 실패");
        }
    }

    /** 침묵 타이머: 3초 동안 음성 없으면 명령 확정 */
    private commandSilenceTimer: any = null;
    private static SILENCE_TIMEOUT = 3000;

    private startSilenceTimer(): void {
        if (this.commandSilenceTimer) clearTimeout(this.commandSilenceTimer);
        this.commandSilenceTimer = setTimeout(() => {
            if (this.commandBuffer.trim().length > 0 && this.mode === 'COMMAND') {
                const finalCommand = this.commandBuffer.trim();
                console.log(`[STT] ✅ 명령 확정 (침묵 감지): "${finalCommand}"`);

                // 캡처된 음성 데이터 추출
                const audioBase64 = this.stopAudioCapture();

                // 처리 완료 → resultStartIndex 전진 (다음 발화는 새로 시작)
                this.resultStartIndex = this.lastResultsLength;

                this.mode = 'STANDBY';
                this.commandBuffer = '';
                this.callbacks.onInterim?.('');
                this.callbacks.onModeChange?.('STANDBY');
                this.callbacks.onCommand?.(finalCommand, audioBase64);
            }
        }, WebSpeechSttService.SILENCE_TIMEOUT);
    }
    // --- 음성 캡처 (자동 학습용) ---

    /** COMMAND 모드에서 마이크 오디오 캡처 시작 */
    private startAudioCapture(): void {
        const micStream = (this as any)._micStream as MediaStream | null;
        if (!micStream || this.isCapturing) return;

        try {
            this.capturedChunks = [];
            this.audioContext = new AudioContext({ sampleRate: 16000 });
            const source = this.audioContext.createMediaStreamSource(micStream);
            this.audioProcessor = this.audioContext.createScriptProcessor(4096, 1, 1);

            this.audioProcessor.onaudioprocess = (e) => {
                if (this.isCapturing) {
                    this.capturedChunks.push(new Float32Array(e.inputBuffer.getChannelData(0)));
                }
            };

            source.connect(this.audioProcessor);
            this.audioProcessor.connect(this.audioContext.destination);
            this.isCapturing = true;
            console.log('[STT] 🔴 음성 캡처 시작 (자동 학습용)');
        } catch (err) {
            console.warn('[STT] 음성 캡처 시작 실패:', err);
        }
    }

    /** 음성 캡처 종료 → WAV base64 반환 */
    private stopAudioCapture(): string | undefined {
        if (!this.isCapturing) return undefined;
        this.isCapturing = false;

        this.audioProcessor?.disconnect();
        this.audioContext?.close().catch(() => {});
        this.audioProcessor = null;
        this.audioContext = null;

        if (this.capturedChunks.length === 0) return undefined;

        // Float32Array 합치기
        const totalLength = this.capturedChunks.reduce((a, c) => a + c.length, 0);
        if (totalLength < 4000) return undefined; // 0.25초 미만 무시

        const merged = new Float32Array(totalLength);
        let offset = 0;
        for (const chunk of this.capturedChunks) {
            merged.set(chunk, offset);
            offset += chunk.length;
        }
        this.capturedChunks = [];

        // WAV 인코딩
        const buffer = new ArrayBuffer(44 + merged.length * 2);
        const view = new DataView(buffer);
        const w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) view.setUint8(o + i, s.charCodeAt(i)); };
        w(0, 'RIFF'); view.setUint32(4, 36 + merged.length * 2, true);
        w(8, 'WAVE'); w(12, 'fmt ');
        view.setUint32(16, 16, true); view.setUint16(20, 1, true);
        view.setUint16(22, 1, true); view.setUint32(24, 16000, true);
        view.setUint32(28, 32000, true); view.setUint16(32, 2, true);
        view.setUint16(34, 16, true); w(36, 'data');
        view.setUint32(40, merged.length * 2, true);
        for (let i = 0; i < merged.length; i++) {
            const s = Math.max(-1, Math.min(1, merged[i]));
            view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
        }

        // base64 변환
        const bytes = new Uint8Array(buffer);
        let binary = '';
        for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);

        console.log(`[STT] 🔴 음성 캡처 완료 — ${(totalLength / 16000).toFixed(1)}초`);
        return btoa(binary);
    }
}

export const webSpeechStt = new WebSpeechSttService();
