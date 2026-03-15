/**
 * VoiceID 클라이언트 — 화자 인식 + 자동 학습
 * 
 * 사용법:
 *   - verify(audioBlob): 음성으로 화자 검증
 *   - learn(user, audioBlob): 확인된 사용자 음성으로 추가 학습
 *   - getStatus(): 등록 상태 조회
 * 
 * 자동 학습 흐름:
 *   보스 음성 명령 → STT → 명령 확정 → learn() 호출 → voiceprint 강화
 */

const VOICE_ID_SERVER = 'http://127.0.0.1:3107';

// WAV 인코딩 유틸
function encodeWAV(samples: Float32Array, sampleRate: number): Blob {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const writeStr = (o: number, s: string) => { for (let i = 0; i < s.length; i++) view.setUint8(o + i, s.charCodeAt(i)); };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
  }
  return new Blob([buffer], { type: 'audio/wav' });
}

async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve((reader.result as string).split(',')[1]);
    reader.readAsDataURL(blob);
  });
}

export const voiceIdClient = {
  /** 등록 상태 조회 */
  async getStatus(): Promise<{ enrolled: boolean; users: { name: string; sample_count: number }[] }> {
    try {
      const res = await fetch(`${VOICE_ID_SERVER}/status`, { signal: AbortSignal.timeout(2000) });
      return await res.json();
    } catch {
      return { enrolled: false, users: [] };
    }
  },

  /** 음성 검증 — 등록된 사용자인지 확인 */
  async verify(audioBase64: string): Promise<{ user: string | null; similarity: number; recognized: boolean }> {
    try {
      const res = await fetch(`${VOICE_ID_SERVER}/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ audio: audioBase64 }),
        signal: AbortSignal.timeout(5000),
      });
      return await res.json();
    } catch (err) {
      console.warn('[VoiceID] 검증 실패:', err);
      // 서버 연결 실패 시 허용 (등록 전 상태)
      return { user: null, similarity: 0, recognized: true };
    }
  },

  /** 추가 학습 — 확인된 사용자 음성으로 voiceprint 강화 */
  async learn(user: string, audioBase64: string): Promise<boolean> {
    try {
      const res = await fetch(`${VOICE_ID_SERVER}/learn`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user, audio: audioBase64 }),
        signal: AbortSignal.timeout(5000),
      });
      const data = await res.json();
      if (data.success) {
        console.log(`[VoiceID] 📚 ${user} 자동 학습 완료 — 총 ${data.sample_count}개 샘플`);
      }
      return data.success || false;
    } catch (err) {
      console.warn('[VoiceID] 자동 학습 실패:', err);
      return false;
    }
  },

  /** AudioContext에서 캡처한 오디오 데이터를 WAV base64로 변환 */
  async audioBufferToBase64(samples: Float32Array, sampleRate: number = 16000): Promise<string> {
    const wavBlob = encodeWAV(samples, sampleRate);
    return blobToBase64(wavBlob);
  },
};
