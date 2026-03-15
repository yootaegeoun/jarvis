/**
 * PC FC 핸들러 — PC 제어 (Port 3102)
 * pc_file_search, pc_file_manage, pc_file_organize, pc_system_info,
 * pc_app_control, pc_cleanup, pc_power, app_install
 */

import { HandlerContext, createMessage, FCResult } from './types';
import { callPcAgent } from '../../../services/pcControl';
import { geminiClient } from '../../../services/ai/geminiClient';
import { dataLogger } from '../../../services/dataLogger';
import { Message } from '../../../types';
import { ApprovalRequest, OrchestratorCallbacks } from '../commandOrchestrator';

export async function handlePcFC(
    functionCall: { name: string; args: any },
    ctx: HandlerContext,
    callbacks: OrchestratorCallbacks,
    setPendingApproval: (approval: ApprovalRequest | null) => void,
    setPendingCallbacks: (cbs: OrchestratorCallbacks | null) => void,
): Promise<FCResult> {
    console.log(`[PcHandler] PC 명령 감지: ${functionCall.name}`, functionCall.args);

    const pcResult = await callPcAgent(functionCall.name, functionCall.args);

    if ((pcResult as any).needs_approval) {
        const approval: ApprovalRequest = {
            toolName: functionCall.name,
            args: (pcResult as any).original_args,
            message: (pcResult as any).approval_message,
            previewData: pcResult.data,
            sessionId: ctx.activeSessionId,
        };
        setPendingApproval(approval);
        setPendingCallbacks(callbacks);

        const previewText = `⚠️ ${(pcResult as any).approval_message}\n\n[미리보기] ${pcResult.summary}\n\n승인하시겠습니까?`;
        ctx.updateMessages(ctx.activeSessionId, msgs => [...msgs, createMessage('JARVIS', previewText, {
            pcResult: pcResult,
            needsApproval: true,
        })]);

        if (callbacks.showApproval) {
            callbacks.showApproval(approval);
        }

        if (ctx.method === 'voice') {
            await ctx.speakResponse((pcResult as any).approval_message + ' 승인하시겠습니까?');
        }
    } else if (pcResult.success) {
        let jarvisText = '';
        if (functionCall.name === 'analyze_local_image' && pcResult.data?.base64) {
            const prompt = functionCall.args.prompt || '이 이미지에 대해 자세히 설명해주세요.';
            const mimeType = pcResult.data.mime_type || 'image/jpeg';
            
            try {
                const response = await geminiClient.generateContent(
                    ctx.targetModel,
                    [{ role: 'user', parts: [{ text: prompt }, { inlineData: { data: pcResult.data.base64, mimeType } }] }],
                    '당신은 JARVIS입니다. 주어진 이미지를 시각적으로 분석하여 보스에게 전문적이고 명확하게 보고하세요. 존댓말을 사용하세요.'
                );
                jarvisText = response.text || '이미지 분석을 완료했습니다.';
            } catch (e) {
                console.error('[PcHandler] 로컬 이미지 분석 중 오류:', e);
                jarvisText = '이미지를 분석하는 도중 오류가 발생했습니다.';
            }
        } else {
            const summaryResponse = await geminiClient.generateContent(
                ctx.targetModel,
                [{ role: 'user', parts: [{ text: `사용자가 "${ctx.text}"라고 요청했고, 다음 결과가 나왔습니다. 보스에게 자연스럽게 보고하세요:\n${JSON.stringify(pcResult.data || pcResult.summary)}` }] }],
                '당신은 JARVIS입니다. PC 제어 결과를 보스에게 간결하고 명확하게 보고하세요. 존댓말을 사용하세요.'
            );
            jarvisText = summaryResponse.text || pcResult.summary || '작업이 완료되었습니다.';
        }

        ctx.updateMessages(ctx.activeSessionId, msgs => {
            // Remove heavy base64 data to avoid context window explosion
            const cleanResult = { ...pcResult };
            if (cleanResult.data && cleanResult.data.base64) {
                delete cleanResult.data.base64;
            }
            return [...msgs, createMessage('JARVIS', jarvisText, { pcResult: cleanResult })];
        });

        if (ctx.method === 'voice' && jarvisText) await ctx.speakResponse(jarvisText);
        dataLogger.logMessage(ctx.activeSessionId, 'JARVIS', jarvisText, ctx.method, ctx.targetModel);
        dataLogger.logAnalysis(ctx.activeSessionId, ctx.text || '', jarvisText, ctx.targetModel, false, undefined);
    } else {
        const fallbackError = pcResult.error || '알 수 없는 이유로 작업에 실패했습니다.';
        let jarvisText = `❌ ${fallbackError}`;
        try {
            const errorSummary = await geminiClient.generateContent(
                ctx.targetModel,
                [{ role: 'user', parts: [{ text: `사용자가 "${ctx.text}"라고 지시했으나 다음 에러가 발생했습니다:\n${fallbackError}\n\n이 상황을 비서 JARVIS로서 보스에게 차분하고 정중하게 보고하고, 대안이 있다면 제시하세요.` }] }],
                '당신은 JARVIS입니다. 치명적 오류나 작업 실패를 보스에게 보고해야 합니다. 변명하지 말고 간결하고 전문적인 비서 톤을 유지하세요.'
            );
            jarvisText = `❌ ${errorSummary.text || fallbackError}`;
        } catch (e) {
            console.error('[PcHandler] 에러 요약 실패:', e);
        }

        ctx.updateMessages(ctx.activeSessionId, msgs => [...msgs, createMessage('JARVIS', jarvisText)]);
        if (ctx.method === 'voice') {
            await ctx.speakResponse(jarvisText.replace('❌ ', '').trim());
        }
    }

    return { rawResult: pcResult, handled: true };
}
