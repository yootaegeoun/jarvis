/**
 * Team FC 핸들러 — 안티 위임 (N8N 웹훅 + agent_hub fallback)
 * delegate_to_anti
 */

import { HandlerContext, createMessage, FCResult } from './types';
import { dataLogger } from '../../../services/dataLogger';

export async function handleTeamFC(
    functionCall: { name: string; args: any },
    ctx: HandlerContext
): Promise<FCResult> {
    console.log(`[TeamHandler] 팀 연동 명령 감지: ${functionCall.name}`, functionCall.args);

    if (functionCall.name !== 'delegate_to_anti') return { handled: false };

    const taskContent = functionCall.args?.task || '';
    const project = functionCall.args?.project || 'general';
    const priority = functionCall.args?.priority || 'normal';
    const taskId = Date.now().toString();

    const taskPayload = {
        id: taskId,
        task: taskContent,
        project,
        priority,
        from: 'jarvis',
        createdAt: new Date().toISOString(),
        status: 'pending',
    };

    let delegated = false;

    // 1차: N8N 웹훅 시도
    try {
        const n8nRes = await fetch('http://127.0.0.1:5678/webhook/anti-task', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(taskPayload),
        });
        if (n8nRes.ok) {
            delegated = true;
            console.log(`[TeamHandler] N8N 웹훅으로 안티 태스크 전달 성공`);
        }
    } catch (e) {
        console.log(`[TeamHandler] N8N 웹훅 실패, fallback으로 전환`);
    }

    // 2차: fallback — PC Agent를 통해 agent_hub에 파일 저장
    if (!delegated) {
        try {
            const taskDir = 'G:\\내 드라이브\\My_project\\agent_hub\\anti_tasks';
            const taskFileName = `${taskId}_${project}.json`;
            const saveRes = await fetch('http://127.0.0.1:3102/api/file/manage', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'create',
                    source: `${taskDir}\\${taskFileName}`,
                    content: JSON.stringify(taskPayload, null, 2),
                }),
            });
            const saveResult = await saveRes.json();
            if (saveResult.success) {
                delegated = true;
                console.log(`[TeamHandler] Fallback: PC Agent로 태스크 파일 저장 성공`);
            }
        } catch (e: any) {
            console.error(`[TeamHandler] fallback 저장 실패:`, e.message);
        }
    }

    if (delegated) {
        const jarvisText = `✅ 안티에게 작업을 전달했습니다.\n📋 **작업**: ${taskContent}\n📁 **프로젝트**: ${project}\n⚡ **우선순위**: ${priority}\n\n안티가 다음 세션에서 이 작업을 확인하고 처리할 예정입니다.`;
        ctx.updateMessages(ctx.activeSessionId, msgs => [...msgs, createMessage('JARVIS', jarvisText)]);
        if (ctx.method === 'voice' && jarvisText) await ctx.speakResponse(jarvisText);
        dataLogger.logMessage(ctx.activeSessionId, 'JARVIS', jarvisText, ctx.method, ctx.targetModel);
    } else {
        const errorText = '❌ 안티에게 작업 전달에 실패했습니다. N8N 서버와 agent_hub 경로를 확인해주세요.';
        ctx.updateMessages(ctx.activeSessionId, msgs => [...msgs, createMessage('JARVIS', errorText)]);
    }

    return { rawResult: { delegated, taskId, project, priority }, handled: true };
}
