/**
 * FC 핸들러 공통 타입 + 유틸리티
 * commandOrchestrator에서 분리된 Function Call 핸들러들이 공유하는 인터페이스
 */

import { Message } from '../../../types';
import { geminiClient } from '../../../services/ai/geminiClient';
import { dataLogger } from '../../../services/dataLogger';

/** 모든 FC 핸들러에 전달되는 공통 컨텍스트 */
export interface HandlerContext {
    text: string;                   // 원본 사용자 입력
    method: 'text' | 'voice';      // 입력 방식
    targetModel: string;            // Gemini 모델명
    activeSessionId: string;        // 세션 ID
    instructionBlock: string;       // 보스 커스텀 지침
    // UI 콜백
    updateMessages: (sessionId: string, updater: (msgs: Message[]) => Message[]) => void;
    speakResponse: (text: string) => Promise<void>;
}

/** 메시지 생성 헬퍼 */
export function createMessage(sender: 'USER' | 'JARVIS', text: string, extra?: Partial<Message>): Message {
    return {
        id: (Date.now() + Math.random()).toString(),
        sender,
        text,
        timestamp: new Date().toLocaleString('ko-KR'),
        ...extra,
    };
}

/** C3: FC 핸들러 실행 결과 — 연속 FC를 위해 원시 결과를 반환 */
export interface FCResult {
    /** FC에서 API 호출한 원시 결과 (Gemini에 functionResponse로 전달용) */
    rawResult?: any;
    /** 핸들러가 직접 UI에 결과를 표시했는지 여부 */
    handled: boolean;
}

/**
 * 공통 패턴: API 호출 → Gemini 요약 → UI 업데이트 → TTS → 로그
 * 모든 FC 핸들러에서 반복되는 패턴을 1개 함수로 통합
 */
export async function callApiAndReport(opts: {
    ctx: HandlerContext;
    apiUrl: string;
    apiBody: any;
    summarySystemPrompt: string;
    errorPrefix: string;
}): Promise<FCResult> {
    const { ctx, apiUrl, apiBody, summarySystemPrompt, errorPrefix } = opts;

    try {
        const res = await fetch(apiUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(apiBody),
        });
        const result = await res.json();

        if (result.success) {
            const summaryResponse = await geminiClient.generateContent(
                ctx.targetModel,
                [{ role: 'user', parts: [{ text: `사용자가 "${ctx.text}"라고 요청했고, 다음 결과가 나왔습니다. 보스에게 자연스럽게 보고하세요:\n${JSON.stringify(result.data || result.summary)}` }] }],
                summarySystemPrompt + ctx.instructionBlock,
            );

            const jarvisText = summaryResponse.text || result.summary || '작업이 완료되었습니다.';
            ctx.updateMessages(ctx.activeSessionId, msgs => [...msgs, createMessage('JARVIS', jarvisText, { pcResult: result })]);

            if (ctx.method === 'voice' && jarvisText) await ctx.speakResponse(jarvisText);
            dataLogger.logMessage(ctx.activeSessionId, 'JARVIS', jarvisText, ctx.method, ctx.targetModel);
        } else {
            const errorText = `❌ ${result.error || `${errorPrefix} 실패`}`;
            ctx.updateMessages(ctx.activeSessionId, msgs => [...msgs, createMessage('JARVIS', errorText)]);
            if (ctx.method === 'voice') await ctx.speakResponse(result.error || `${errorPrefix} 실패`);
        }

        return { rawResult: result, handled: true };
    } catch (e: any) {
        ctx.updateMessages(ctx.activeSessionId, msgs => [...msgs,
            createMessage('JARVIS', `❌ ${errorPrefix} 서버 연결 실패: ${e.message}`)
        ]);
        return { rawResult: { success: false, error: e.message }, handled: true };
    }
}
