/**
 * TTS 서비스 — Edge TTS 직접 호출 (헬스체크 제거)
 * 실패 시 브라우저 speechSynthesis fallback
 */

const TTS_SERVER = 'http://127.0.0.1:3010';

/** TTS용 텍스트 정규화 — 기호·단위를 한국어로 변환 */
const normalizeTtsText = (text: string): string => {
  return text
    .replace(/°C/g, '도')
    .replace(/°F/g, '도')
    .replace(/℃/g, '도')
    .replace(/(\d+)\s*%/g, '$1퍼센트')
    .replace(/km\/h/gi, '킬로미터')
    .replace(/m\/s/gi, '미터퍼세컨드')
    .replace(/CO₂/g, '이산화탄소')
    .replace(/&/g, '앤드')
    .replace(/\*/g, '')
    .replace(/#/g, '')
    .replace(/\n+/g, '. ')
    .replace(/\s+/g, ' ')
    .trim();
};

export const ttsService = {
  speak: async (
    text: string,
    onStart: () => void,
    onEnd: () => void,
    onError: (err: any) => void
  ): Promise<HTMLAudioElement | undefined> => {
    if (!text || text.trim().length === 0) {
      onEnd();
      return;
    }

    text = normalizeTtsText(text);

    // ============================================
    // Edge TTS 직접 호출 — 재생 완료까지 대기
    // ============================================
    try {
      const response = await fetch(`${TTS_SERVER}/tts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          voice: 'ko-KR-SunHiNeural',
          rate: '+5%',
        }),
        signal: AbortSignal.timeout(15000),
      });

      if (!response.ok) throw new Error(`${response.status}`);

      const audioBlob = await response.blob();
      const audioUrl = URL.createObjectURL(audioBlob);
      const audio = new Audio(audioUrl);

      // Promise: 재생 완료 또는 에러 시 resolve
      return await new Promise<HTMLAudioElement>((resolve) => {
        audio.onplay = () => onStart();
        audio.onended = () => {
          URL.revokeObjectURL(audioUrl);
          onEnd();
          resolve(audio);
        };
        audio.onerror = () => {
          URL.revokeObjectURL(audioUrl);
          onEnd();
          resolve(audio);
        };
        // pause로 중단된 경우도 처리
        audio.onpause = () => {
          if (!audio.ended) {
            URL.revokeObjectURL(audioUrl);
            onEnd();
            resolve(audio);
          }
        };
        audio.play().catch(() => {
          URL.revokeObjectURL(audioUrl);
          onEnd();
          resolve(audio);
        });
      });
    } catch {
      // Edge TTS 실패 → 브라우저 fallback
    }

    // ============================================
    // Fallback: 브라우저 speechSynthesis
    // ============================================
    return new Promise<undefined>((resolve) => {
      if (!window.speechSynthesis) { onEnd(); resolve(undefined); return; }

      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'ko-KR';
      u.rate = 1.0;
      const voices = window.speechSynthesis.getVoices();
      const ko = voices.find(v => v.lang.startsWith('ko'));
      if (ko) u.voice = ko;

      u.onstart = () => onStart();
      u.onend = () => { onEnd(); resolve(undefined); };
      u.onerror = () => { onEnd(); resolve(undefined); };

      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
    });
  },
};
