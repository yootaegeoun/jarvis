import { GoogleGenAI } from "@google/genai";

/**
 * Gemini API 클라이언트
 * - 다중 API 키 풀 + 자동 전환 (페일오버)
 * - SDK 직접 호출 (프록시 없음) → 최소 지연
 * - 토큰 추정 + 자동 컴팩션 + 지수 백오프 재시도 포함
 */

declare const __GEMINI_API_KEY__: string;
declare const __GEMINI_API_KEYS__: string[];

// ========================================
// 🔑 API 키 풀 관리
// ========================================
interface KeyState {
  key: string;
  cooldownUntil: number; // 쿨다운 만료 시각 (ms timestamp)
  failCount: number;
}

const API_KEYS: string[] = (typeof __GEMINI_API_KEYS__ !== 'undefined' && __GEMINI_API_KEYS__.length > 0)
  ? __GEMINI_API_KEYS__
  : (typeof __GEMINI_API_KEY__ !== 'undefined' && __GEMINI_API_KEY__) ? [__GEMINI_API_KEY__] : [];

const keyPool: KeyState[] = API_KEYS.map(key => ({ key, cooldownUntil: 0, failCount: 0 }));
let currentKeyIndex = 0;

function getActiveKey(): string {
  if (keyPool.length === 0) return '';
  const now = Date.now();

  // 현재 키가 쿨다운 중이 아니면 그대로 사용
  if (keyPool[currentKeyIndex].cooldownUntil <= now) {
    return keyPool[currentKeyIndex].key;
  }

  // 쿨다운 중 → 다음 사용 가능한 키 찾기
  for (let i = 0; i < keyPool.length; i++) {
    const idx = (currentKeyIndex + 1 + i) % keyPool.length;
    if (keyPool[idx].cooldownUntil <= now) {
      currentKeyIndex = idx;
      console.log(`[KeyPool] API 키 전환 → 키 #${idx + 1}`);
      return keyPool[idx].key;
    }
  }

  // 모든 키가 쿨다운 중 → 가장 빨리 풀리는 키 사용
  const earliest = keyPool.reduce((min, ks, idx) =>
    ks.cooldownUntil < keyPool[min].cooldownUntil ? idx : min, 0);
  currentKeyIndex = earliest;
  console.warn(`[KeyPool] 모든 키 쿨다운 중. 키 #${earliest + 1} 강제 사용`);
  return keyPool[earliest].key;
}

function markKeyFailed(errorMsg: string) {
  const ks = keyPool[currentKeyIndex];
  ks.failCount++;
  if (errorMsg.includes('429') || errorMsg.includes('RESOURCE_EXHAUSTED')) {
    ks.cooldownUntil = Date.now() + 60_000; // 60초 쿨다운
    console.warn(`[KeyPool] 키 #${currentKeyIndex + 1} 레이트 리밋 → 60초 쿨다운`);
  }
}

function markKeySuccess() {
  keyPool[currentKeyIndex].failCount = 0;
}

const getGenAI = () => {
  return new GoogleGenAI({ apiKey: getActiveKey() });
};

// ========================================
// 🧠 토큰 추정 (한국어: ~2자/토큰, 영어: ~4자/토큰)
// ========================================
function estimateTokens(text: string): number {
  const koreanChars = (text.match(/[\u3131-\u318E\uAC00-\uD7A3]/g) || []).length;
  const otherChars = text.length - koreanChars;
  return Math.ceil(koreanChars / 2 + otherChars / 4);
}

function estimateContentsTokens(contents: any[]): number {
  return contents.reduce((sum, c) => {
    const parts = c.parts || [];
    return sum + parts.reduce((pSum: number, p: any) => {
      if (p.text) return pSum + estimateTokens(p.text);
      if (p.inlineData) return pSum + 1000; // 이미지/파일 대략 1000토큰
      return pSum;
    }, 0);
  }, 0);
}

// ========================================
// 🔄 컨텍스트 윈도우 가드 + 자동 컴팩션
// ========================================
interface ContextGuardResult {
  contents: any[];
  action: 'ok' | 'trimmed' | 'compacted';
  estimatedTokens: number;
}

function guardContextWindow(contents: any[], maxTokens: number = 900000): ContextGuardResult {
  let estimated = estimateContentsTokens(contents);

  // 90% 이하면 OK
  if (estimated <= maxTokens * 0.9) {
    return { contents, action: 'ok', estimatedTokens: estimated };
  }

  // 90% 초과: 오래된 메시지부터 제거 (마지막 user는 유지)
  const trimmed = [...contents];
  while (estimateContentsTokens(trimmed) > maxTokens * 0.7 && trimmed.length > 2) {
    trimmed.shift();
  }

  // role 교대 유지: 첫 메시지가 model이면 제거
  if (trimmed.length > 0 && trimmed[0].role === 'model') {
    trimmed.shift();
  }

  estimated = estimateContentsTokens(trimmed);
  console.log(`[ContextGuard] 컨텍스트 트리밍: ${contents.length} → ${trimmed.length}개 메시지 (${estimated} 토큰)`);
  return { contents: trimmed, action: 'trimmed', estimatedTokens: estimated };
}

// ========================================
// 🔁 지수 백오프 재시도 래퍼
// ========================================
async function withRetry<T>(fn: () => Promise<T>, maxRetries: number = 3): Promise<T> {
  let lastError: any;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const result = await fn();
      markKeySuccess();
      return result;
    } catch (err: any) {
      lastError = err;
      const errMsg = err.message || String(err);
      markKeyFailed(errMsg);
      // 재시도 가능한 에러만
      const isRetryable = errMsg.includes('429') || errMsg.includes('503') ||
        errMsg.includes('RESOURCE_EXHAUSTED') || errMsg.includes('overloaded') ||
        errMsg.includes('fetch') || errMsg.includes('network');
      if (!isRetryable || attempt === maxRetries) break;
      const delay = Math.min(1000 * Math.pow(2, attempt), 8000) + Math.random() * 500;
      console.warn(`[GeminiClient] 재시도 ${attempt + 1}/${maxRetries} — ${delay.toFixed(0)}ms 후 (키 #${currentKeyIndex + 1})`);
      await new Promise(r => setTimeout(r, delay));
    }
  }
  throw lastError;
}

export const geminiClient = {
  getGenAI,
  estimateContentsTokens,  // 외부에서 토큰 추정 가능
  guardContextWindow,       // 외부에서 컨텍스트 가드 가능

  generateContent: async (model: string, contents: any[], systemInstruction: string) => {
    const ai = getGenAI();
    return await withRetry(() => ai.models.generateContent({
      model,
      contents,
      config: { systemInstruction },
    }));
  },

  generateWithTools: async (model: string, contents: any[], systemInstruction: string, tools: any[]) => {
    const ai = getGenAI();
    return await withRetry(() => ai.models.generateContent({
      model,
      contents,
      config: {
        systemInstruction,
        tools: [{ functionDeclarations: tools }],
      },
    }));
  },

  /**
   * 🚀 스트리밍 응답: SDK generateContentStream 사용
   * - 컨텍스트 윈도우 가드 자동 적용
   * - 지수 백오프 재시도 포함
   * - 토큰이 도착하면 즉시 onTextChunk 콜백 호출
   * - Function Call 감지 시 스트리밍 중단 → 기존 로직으로 전환
   */
  generateWithToolsStream: async (
    model: string,
    contents: any[],
    systemInstruction: string,
    tools: any[],
    onTextChunk: (chunk: string, accumulated: string) => void,
  ): Promise<{ type: 'text' | 'functionCall'; text?: string; functionCall?: any; usageMetadata?: any }> => {
    const ai = getGenAI();

    // 🛡️ 컨텍스트 윈도우 가드 적용
    const guarded = guardContextWindow(contents);
    if (guarded.action !== 'ok') {
      console.log(`[GeminiClient] 컨텍스트 가드 작동: ${guarded.action} (${guarded.estimatedTokens} 토큰)`);
    }

    const response = await withRetry(() => ai.models.generateContentStream({
      model,
      contents: guarded.contents,
      config: {
        systemInstruction,
        ...(tools.length > 0 ? { tools: [{ functionDeclarations: tools }] } : {}),
      },
    }));

    let accumulated = '';
    let functionCall: any = null;
    let usageMetadata: any = null;

    for await (const chunk of response) {
      // Function Call 감지
      const parts = chunk.candidates?.[0]?.content?.parts || [];
      const fc = parts.find((p: any) => p.functionCall);
      if (fc?.functionCall) {
        functionCall = fc.functionCall;
        break;
      }

      // 텍스트 청크 처리
      const textPart = chunk.text || '';
      if (textPart) {
        accumulated += textPart;
        onTextChunk(textPart, accumulated);
      }

      // 사용량 메타데이터 (마지막 청크에 포함)
      if (chunk.usageMetadata) {
        usageMetadata = chunk.usageMetadata;
      }
    }

    if (functionCall) {
      return { type: 'functionCall', functionCall, usageMetadata };
    }

    return {
      type: 'text',
      text: accumulated,
      usageMetadata,
    };
  },
};
