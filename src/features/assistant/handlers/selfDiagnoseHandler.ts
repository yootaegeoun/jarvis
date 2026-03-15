/**
 * Self-Diagnose / Self-Repair FC 핸들러
 * 자비스가 자가 진단하고 서비스를 복구하는 기능
 */

import { HandlerContext, createMessage, FCResult } from './types';
import { callPcAgent } from '../../../services/pcControl';
import { dataLogger } from '../../../services/dataLogger';

// 서비스 포트 매핑
const SERVICE_PORTS: Record<string, number> = {
    'Jarvis-Engine': 3100,
    'Jarvis-Data': 3101,
    'Jarvis-PC': 3102,
    'Jarvis-Content': 3103,
    'Jarvis-Social': 3104,
    'Jarvis-Home': 3105,
    'Jarvis-Web': 3106,
    'Jarvis-TTS': 3010,
    'Jarvis-VoiceID': 3107,
};

/**
 * 자가진단 실행
 */
async function runDiagnosis(scope: string): Promise<string> {
    const results: string[] = [];
    results.push('## 🔍 JARVIS 자가진단 보고서\n');

    // 1. PM2 서비스 상태 체크
    if (scope === 'full' || scope === 'services') {
        results.push('### 📡 서비스 상태');
        try {
            const pm2Result = await callPcAgent('pc_terminal', {
                command: 'pm2 jlist',
                cwd: 'D:\\My_project\\jarvis'
            });
            if (pm2Result.success && pm2Result.data) {
                const rawOutput = pm2Result.data?.output || pm2Result.data?.stdout || JSON.stringify(pm2Result.data);
                try {
                    const processes = JSON.parse(typeof rawOutput === 'string' ? rawOutput : JSON.stringify(rawOutput));
                    if (Array.isArray(processes)) {
                        let onlineCount = 0;
                        let stoppedCount = 0;
                        for (const proc of processes) {
                            const status = proc.pm2_env?.status || 'unknown';
                            const name = proc.name || 'unknown';
                            const mem = proc.monit?.memory
                                ? `${(proc.monit.memory / 1024 / 1024).toFixed(1)}MB`
                                : '-';
                            const icon = status === 'online' ? '✅' : '❌';
                            results.push(`- ${icon} **${name}**: ${status} (${mem})`);
                            if (status === 'online') onlineCount++;
                            else stoppedCount++;
                        }
                        results.push(`\n> 총 ${processes.length}개 서비스 | ✅ ${onlineCount}개 정상 | ❌ ${stoppedCount}개 비정상\n`);
                    }
                } catch {
                    results.push(`- ⚠️ PM2 응답 파싱 불가: ${typeof rawOutput === 'string' ? rawOutput.substring(0, 200) : 'N/A'}`);
                }
            } else {
                results.push(`- ❌ PM2 상태 확인 실패: ${pm2Result.error || '알 수 없는 오류'}`);
            }
        } catch (e: any) {
            results.push(`- ❌ PM2 연결 실패: ${e.message}`);
        }
    }

    // 2. 포트 헬스체크
    if (scope === 'full' || scope === 'network') {
        results.push('### 🌐 포트 헬스체크');
        for (const [name, port] of Object.entries(SERVICE_PORTS)) {
            try {
                const controller = new AbortController();
                const timeout = setTimeout(() => controller.abort(), 3000);
                const res = await fetch(`http://localhost:${port}/`, {
                    signal: controller.signal,
                });
                clearTimeout(timeout);
                results.push(`- ✅ **${name}** (${port}): 응답 ${res.status}`);
            } catch {
                results.push(`- ❌ **${name}** (${port}): 응답 없음`);
            }
        }
        results.push('');
    }

    // 3. PC Agent API 연결 테스트
    if (scope === 'full' || scope === 'network') {
        results.push('### 🔌 API 연결 테스트');
        try {
            const sysResult = await callPcAgent('pc_system_info', { category: 'all' });
            if (sysResult.success) {
                const data = sysResult.data;
                results.push(`- ✅ PC Agent: 정상`);
                if (data?.cpu) results.push(`- 💻 CPU: ${data.cpu.percent || data.cpu.usage || '-'}%`);
                if (data?.memory) results.push(`- 🧠 메모리: ${data.memory.percent || data.memory.usage || '-'}%`);
                if (data?.disk) results.push(`- 💾 디스크: ${data.disk.percent || data.disk.usage || '-'}%`);
            } else {
                results.push(`- ❌ PC Agent: ${sysResult.error}`);
            }
        } catch (e: any) {
            results.push(`- ❌ PC Agent 연결 실패: ${e.message}`);
        }
    }

    // 4. TTS 테스트
    if (scope === 'full' || scope === 'tts') {
        results.push('### 🔊 TTS 서비스');
        try {
            const controller = new AbortController();
            const timeout = setTimeout(() => controller.abort(), 5000);
            const res = await fetch('http://localhost:3010/health', {
                signal: controller.signal,
            });
            clearTimeout(timeout);
            if (res.ok) {
                results.push('- ✅ TTS 서비스: 정상');
            } else {
                results.push(`- ⚠️ TTS 서비스: 응답 ${res.status}`);
            }
        } catch {
            results.push('- ❌ TTS 서비스: 연결 실패');
        }
    }

    // 5. Voice ID 테스트
    if (scope === 'full' || scope === 'stt') {
        results.push('### 🎤 Voice ID 서비스');
        try {
            const controller = new AbortController();
            const timeout = setTimeout(() => controller.abort(), 5000);
            const res = await fetch('http://localhost:3107/health', {
                signal: controller.signal,
            });
            clearTimeout(timeout);
            if (res.ok) {
                results.push('- ✅ Voice ID 서비스: 정상');
            } else {
                results.push(`- ⚠️ Voice ID 서비스: 응답 ${res.status}`);
            }
        } catch {
            results.push('- ❌ Voice ID 서비스: 연결 실패');
        }
    }

    results.push(`\n---\n*진단 시각: ${new Date().toLocaleString('ko-KR')}*`);
    return results.join('\n');
}

/**
 * 자가복구 실행
 */
async function runRepair(action: string, target?: string): Promise<string> {
    const results: string[] = [];
    results.push('## 🔧 JARVIS 자가복구\n');

    if (action === 'restart_service' && target) {
        results.push(`### ${target} 재시작 중...`);
        try {
            const result = await callPcAgent('pc_terminal', {
                command: `pm2 restart ${target}`,
                cwd: 'D:\\My_project\\jarvis'
            });
            if (result.success) {
                results.push(`- ✅ **${target}** 재시작 성공`);
            } else {
                results.push(`- ❌ 재시작 실패: ${result.error}`);
            }
        } catch (e: any) {
            results.push(`- ❌ 실행 실패: ${e.message}`);
        }
    } else if (action === 'restart_all') {
        results.push('### 전체 서비스 재시작 중...');
        try {
            const result = await callPcAgent('pc_terminal', {
                command: 'pm2 restart all',
                cwd: 'D:\\My_project\\jarvis'
            });
            if (result.success) {
                results.push('- ✅ 전체 서비스 재시작 성공');
            } else {
                results.push(`- ❌ 전체 재시작 실패: ${result.error}`);
            }
        } catch (e: any) {
            results.push(`- ❌ 실행 실패: ${e.message}`);
        }
    } else if (action === 'rebuild') {
        results.push('### Jarvis-Engine 재빌드 중...');
        try {
            const buildResult = await callPcAgent('pc_terminal', {
                command: 'npx vite build',
                cwd: 'D:\\My_project\\jarvis'
            });
            if (buildResult.success) {
                results.push('- ✅ 빌드 성공');
                const restartResult = await callPcAgent('pc_terminal', {
                    command: 'pm2 restart Jarvis-Engine',
                    cwd: 'D:\\My_project\\jarvis'
                });
                if (restartResult.success) {
                    results.push('- ✅ Jarvis-Engine 재시작 성공');
                } else {
                    results.push(`- ❌ 재시작 실패: ${restartResult.error}`);
                }
            } else {
                results.push(`- ❌ 빌드 실패: ${buildResult.error}`);
            }
        } catch (e: any) {
            results.push(`- ❌ 실행 실패: ${e.message}`);
        }
    }

    results.push(`\n---\n*복구 시각: ${new Date().toLocaleString('ko-KR')}*`);
    return results.join('\n');
}

/**
 * FC 핸들러 — self_diagnose / self_repair
 */
export async function handleSelfFC(
    functionCall: { name: string; args: any },
    ctx: HandlerContext
): Promise<FCResult> {
    console.log(`[SelfHandler] 자가 명령 감지: ${functionCall.name}`, functionCall.args);

    let reportText = '';

    if (functionCall.name === 'self_diagnose') {
        const scope = functionCall.args?.scope || 'full';
        reportText = await runDiagnosis(scope);
    } else if (functionCall.name === 'self_repair') {
        const action = functionCall.args?.action || 'restart_service';
        const target = functionCall.args?.target;
        reportText = await runRepair(action, target);
    } else {
        return { handled: false };
    }

    ctx.updateMessages(ctx.activeSessionId, msgs => [
        ...msgs,
        createMessage('JARVIS', reportText),
    ]);

    if (ctx.method === 'voice') {
        // 음성 응답은 간결하게
        const shortReport = functionCall.name === 'self_diagnose'
            ? '자가 진단 완료. 화면에 상세 결과를 표시했습니다.'
            : '자가 복구 완료. 화면에 결과를 표시했습니다.';
        await ctx.speakResponse(shortReport);
    }

    dataLogger.logMessage(ctx.activeSessionId, 'JARVIS', reportText, ctx.method, ctx.targetModel);

    return { rawResult: { report: reportText }, handled: true };
}
