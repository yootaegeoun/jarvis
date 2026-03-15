/**
 * Web FC 핸들러 — 웹 도구 (Port 3106)
 * web_read (Crawl4AI), web_action (Browser-use), trend_monitor (닌자 스파이), web_search (Gemini)
 */

import { HandlerContext, createMessage, FCResult } from './types';
import { geminiClient } from '../../../services/ai/geminiClient';
import { dataLogger } from '../../../services/dataLogger';

const WEB_API = 'http://127.0.0.1:3106';

export async function handleWebFC(
    functionCall: { name: string; args: any },
    ctx: HandlerContext
): Promise<FCResult> {
    console.log(`[WebHandler] 웹 도구 감지: ${functionCall.name}`, functionCall.args);

    if (functionCall.name === 'web_read') {
        return await handleWebRead(functionCall, ctx);
    } else if (functionCall.name === 'web_action') {
        return await handleWebAction(functionCall, ctx);
    } else if (functionCall.name === 'trend_monitor') {
        return await handleTrendMonitor(functionCall, ctx);
    } else {
        return await handleWebSearch(functionCall, ctx);
    }
}

/** web_read → Crawl4AI */
async function handleWebRead(fc: { name: string; args: any }, ctx: HandlerContext): Promise<FCResult> {
    try {
        const crawlRes = await fetch(`${WEB_API}/api/web/crawl`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                url: fc.args?.url || '',
                extract_links: false,
                max_length: 8000,
            }),
        });
        const crawlResult = await crawlRes.json();

        if (crawlResult.success) {
            const summaryResponse = await geminiClient.generateContent(
                ctx.targetModel,
                [{ role: 'user', parts: [{ text: `사용자가 "${ctx.text}"라고 요청했습니다. 다음은 ${crawlResult.url} 의 크롤링 결과입니다. 핵심 내용을 보스에게 간결하고 명확하게 보고하세요:\n\n제목: ${crawlResult.title}\n\n${crawlResult.markdown}` }] }],
                `당신은 JARVIS입니다. 웹페이지 크롤링 결과를 보스에게 보고합니다. 핵심 정보만 추출하여 깔끔하게 정리하세요.${ctx.instructionBlock}`
            );

            const jarvisText = summaryResponse.text || '웹페이지 내용을 요약하지 못했습니다.';
            ctx.updateMessages(ctx.activeSessionId, msgs => [...msgs, createMessage('JARVIS', jarvisText, { pcResult: crawlResult })]);
            if (ctx.method === 'voice' && jarvisText) await ctx.speakResponse(jarvisText);
            dataLogger.logMessage(ctx.activeSessionId, 'JARVIS', jarvisText, ctx.method, ctx.targetModel);
        } else {
            ctx.updateMessages(ctx.activeSessionId, msgs => [...msgs,
                createMessage('JARVIS', `❌ 크롤링 실패: ${crawlResult.error || '알 수 없는 오류'}`)
            ]);
        }

        return { rawResult: crawlResult, handled: true };
    } catch (e: any) {
        ctx.updateMessages(ctx.activeSessionId, msgs => [...msgs,
            createMessage('JARVIS', `❌ 웹 에이전트 연결 실패: ${e.message}. 서버가 실행 중인지 확인하세요 (포트 3106).`)
        ]);
        return { rawResult: { success: false, error: e.message }, handled: true };
    }
}

/** web_action → Browser-use */
async function handleWebAction(fc: { name: string; args: any }, ctx: HandlerContext): Promise<FCResult> {
    try {
        const steps = fc.args?.steps || [];
        const actionUrl = fc.args?.url || '';
        const taskDesc = steps.map((s: any) => {
            if (s.action === 'click') return `"${s.selector}" 요소를 클릭`;
            if (s.action === 'type') return `"${s.selector}" 에 "${s.value}" 입력`;
            if (s.action === 'screenshot') return `스크린샷 캡처`;
            if (s.action === 'scroll') return `스크롤`;
            if (s.action === 'wait') return `대기`;
            return s.action;
        }).join(' → ') || ctx.text || '페이지 탐색';

        const browseRes = await fetch(`${WEB_API}/api/web/browse`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ task: taskDesc, url: actionUrl }),
        });
        const browseResult = await browseRes.json();

        if (browseResult.success) {
            const summaryResponse = await geminiClient.generateContent(
                ctx.targetModel,
                [{ role: 'user', parts: [{ text: `사용자가 "${ctx.text}"라고 요청했고, 브라우저 자동화 결과는 다음과 같습니다:\n${browseResult.result}\n\n보스에게 자연스럽게 보고하세요.` }] }],
                `당신은 JARVIS입니다. 브라우저 자동화 결과를 보스에게 간결하게 보고하세요.${ctx.instructionBlock}`
            );

            const jarvisText = summaryResponse.text || browseResult.result || '브라우저 작업이 완료되었습니다.';
            ctx.updateMessages(ctx.activeSessionId, msgs => [...msgs, createMessage('JARVIS', jarvisText, { pcResult: browseResult })]);
            if (ctx.method === 'voice' && jarvisText) await ctx.speakResponse(jarvisText);
            dataLogger.logMessage(ctx.activeSessionId, 'JARVIS', jarvisText, ctx.method, ctx.targetModel);
        } else {
            ctx.updateMessages(ctx.activeSessionId, msgs => [...msgs,
                createMessage('JARVIS', `❌ 브라우저 자동화 실패: ${browseResult.error || '알 수 없는 오류'}`)
            ]);
        }

        return { rawResult: browseResult, handled: true };
    } catch (e: any) {
        ctx.updateMessages(ctx.activeSessionId, msgs => [...msgs,
            createMessage('JARVIS', `❌ 웹 에이전트 연결 실패: ${e.message}. 서버가 실행 중인지 확인하세요 (포트 3106).`)
        ]);
        return { rawResult: { success: false, error: e.message }, handled: true };
    }
}

/** trend_monitor → 닌자 스파이 */
async function handleTrendMonitor(fc: { name: string; args: any }, ctx: HandlerContext): Promise<FCResult> {
    try {
        const action = fc.args?.action || 'scan';
        let apiPath = '/api/web/monitor/scan';
        let reqMethod = 'POST';
        let reqBody: any = {};

        if (action === 'watchlist_get') {
            apiPath = '/api/web/monitor/watchlist';
            reqMethod = 'GET';
        } else if (action === 'watchlist_update') {
            apiPath = '/api/web/monitor/watchlist';
            reqBody = {
                action: fc.args?.watchlist_action || 'add',
                keywords: fc.args?.keywords || [],
                competitors: fc.args?.competitors || [],
            };
        } else if (action === 'report') {
            apiPath = '/api/web/monitor/report';
            reqMethod = 'GET';
        } else {
            reqBody = {
                keywords: fc.args?.keywords || undefined,
                competitors: fc.args?.competitors || undefined,
                include_summary: true,
            };
        }

        const monitorRes = await fetch(`${WEB_API}${apiPath}`, {
            method: reqMethod,
            headers: reqMethod === 'POST' ? { 'Content-Type': 'application/json' } : {},
            ...(reqMethod === 'POST' ? { body: JSON.stringify(reqBody) } : {}),
        });
        const monitorResult = await monitorRes.json();

        if (monitorResult.success) {
            const resultData = monitorResult.data || monitorResult.summary || monitorResult;
            const summaryResponse = await geminiClient.generateContent(
                ctx.targetModel,
                [{ role: 'user', parts: [{ text: `사용자가 "${ctx.text}"라고 요청했고, 트렌드/경쟁사 모니터링 결과는 다음과 같습니다. 보스에게 보고하세요:\n${JSON.stringify(resultData)}` }] }],
                `당신은 JARVIS입니다. 트렌드 및 경쟁사 감시 결과를 보스에게 깔끔하게 보고하세요. 변경사항이 있으면 강조하세요.${ctx.instructionBlock}`
            );

            const jarvisText = summaryResponse.text || monitorResult.summary || '트렌드 스캔이 완료되었습니다.';
            ctx.updateMessages(ctx.activeSessionId, msgs => [...msgs, createMessage('JARVIS', jarvisText, { pcResult: monitorResult })]);
            if (ctx.method === 'voice' && jarvisText) await ctx.speakResponse(jarvisText);
            dataLogger.logMessage(ctx.activeSessionId, 'JARVIS', jarvisText, ctx.method, ctx.targetModel);
        } else {
            ctx.updateMessages(ctx.activeSessionId, msgs => [...msgs,
                createMessage('JARVIS', `❌ ${monitorResult.error || '트렌드 모니터링 실패'}`)
            ]);
        }

        return { rawResult: monitorResult, handled: true };
    } catch (e: any) {
        ctx.updateMessages(ctx.activeSessionId, msgs => [...msgs,
            createMessage('JARVIS', `❌ 웹 에이전트 연결 실패: ${e.message}. 서버가 실행 중인지 확인하세요 (포트 3106).`)
        ]);
        return { rawResult: { success: false, error: e.message }, handled: true };
    }
}

/** web_search → Gemini googleSearch */
async function handleWebSearch(fc: { name: string; args: any }, ctx: HandlerContext): Promise<FCResult> {
    try {
        const searchQuery = fc.args?.query || ctx.text || '';
        const ai = geminiClient.getGenAI();

        const searchResponse = await ai.models.generateContent({
            model: ctx.targetModel,
            contents: [{ role: 'user', parts: [{ text: `다음 질문에 대해 최신 정보를 검색하여 답변해 주세요: ${searchQuery}` }] }],
            config: {
                tools: [{ googleSearch: {} }],
                systemInstruction: '당신은 JARVIS입니다. 웹 검색 결과를 바탕으로 보스에게 정확하고 간결하게 보고하세요. 출처가 있으면 포함하세요.',
            },
        });

        const searchText = searchResponse.text || '검색 결과를 찾지 못했습니다.';
        const groundingMeta = (searchResponse as any).candidates?.[0]?.groundingMetadata;
        const sources = groundingMeta?.groundingChunks
            ?.map((c: any) => c.web?.title ? `🔗 ${c.web.title}` : null)
            ?.filter(Boolean)
            ?.slice(0, 3)
            ?.join('\n') || '';

        const fullResponse = sources ? `${searchText}\n\n${sources}` : searchText;

        ctx.updateMessages(ctx.activeSessionId, msgs => [...msgs, createMessage('JARVIS', fullResponse, {
            pcResult: { success: true, summary: `'${searchQuery}' 검색 완료`, data: { query: searchQuery } },
        })]);

        if (ctx.method === 'voice' && searchText) await ctx.speakResponse(searchText);
        dataLogger.logMessage(ctx.activeSessionId, 'JARVIS', fullResponse, ctx.method, ctx.targetModel);

        return { rawResult: { success: true, query: searchQuery, text: searchText }, handled: true };
    } catch (e: any) {
        ctx.updateMessages(ctx.activeSessionId, msgs => [...msgs,
            createMessage('JARVIS', `❌ 웹 검색 실패: ${e.message?.substring(0, 100) || '알 수 없는 오류'}`)
        ]);
        return { rawResult: { success: false, error: e.message }, handled: true };
    }
}
