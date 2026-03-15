/**
 * Home FC 핸들러 — 스마트홈 제어 (Port 3105)
 * smart_light, smart_device, smart_sensor, smart_routine
 */

import { HandlerContext, callApiAndReport, FCResult } from './types';

const HOME_API = 'http://127.0.0.1:3105';

const API_MAP: Record<string, string> = {
    smart_light: '/api/home/light',
    smart_device: '/api/home/device',
    smart_sensor: '/api/home/sensor',
    smart_routine: '/api/home/routine',
};

export async function handleHomeFC(
    functionCall: { name: string; args: any },
    ctx: HandlerContext
): Promise<FCResult> {
    console.log(`[HomeHandler] 스마트홈 명령 감지: ${functionCall.name}`, functionCall.args);

    const apiPath = API_MAP[functionCall.name];
    if (!apiPath) {
        console.warn(`[HomeHandler] 미지원 홈 도구: ${functionCall.name}`);
        return { handled: false };
    }

    return await callApiAndReport({
        ctx,
        apiUrl: `${HOME_API}${apiPath}`,
        apiBody: functionCall.args || {},
        summarySystemPrompt: '당신은 JARVIS입니다. 스마트홈 제어 결과를 보스에게 간결하고 명확하게 보고하세요.',
        errorPrefix: '스마트홈',
    });
}
