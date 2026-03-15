/**
 * healthMonitor.ts — 자비스 자가 진단 시스템
 * 백엔드 서비스 상태를 주기적으로 체크하고, 이상 감지 시 보스에게 보고
 */

export interface ServiceStatus {
    name: string;
    port: number;
    url: string;
    status: 'online' | 'offline' | 'unknown';
    lastCheck: string;
    responseTime: number; // ms
    error?: string;
}

export interface SystemHealth {
    overall: 'healthy' | 'degraded' | 'critical';
    services: ServiceStatus[];
    lastFullCheck: string;
}

const SERVICES = [
    { name: 'Jarvis-Data',    port: 3101, url: 'http://127.0.0.1:3101/api/health' },
    { name: 'Jarvis-PC',      port: 3102, url: 'http://127.0.0.1:3102/api/health' },
    { name: 'Jarvis-Content', port: 3103, url: 'http://127.0.0.1:3103/api/health' },
    { name: 'Jarvis-Social',  port: 3104, url: 'http://127.0.0.1:3104/api/health' },
    { name: 'Jarvis-Home',    port: 3105, url: 'http://127.0.0.1:3105/api/health' },
    { name: 'Jarvis-Web',     port: 3106, url: 'http://127.0.0.1:3106/health' },
    { name: 'Jarvis-VoiceID', port: 3107, url: 'http://127.0.0.1:3107/health' },
    { name: 'Jarvis-TTS',     port: 3010, url: 'http://127.0.0.1:3010/health' },
];

let _health: SystemHealth = {
    overall: 'unknown' as any,
    services: [],
    lastFullCheck: '',
};

let _intervalId: ReturnType<typeof setInterval> | null = null;
let _listeners: Array<(health: SystemHealth) => void> = [];

/**
 * 단일 서비스 Health Check
 */
async function checkService(service: typeof SERVICES[0]): Promise<ServiceStatus> {
    const start = performance.now();
    try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 5000);

        const response = await fetch(service.url, { signal: controller.signal });
        clearTimeout(timeout);

        const elapsed = Math.round(performance.now() - start);

        if (response.ok) {
            return {
                name: service.name,
                port: service.port,
                url: service.url,
                status: 'online',
                lastCheck: new Date().toISOString(),
                responseTime: elapsed,
            };
        } else {
            return {
                name: service.name,
                port: service.port,
                url: service.url,
                status: 'offline',
                lastCheck: new Date().toISOString(),
                responseTime: elapsed,
                error: `HTTP ${response.status}`,
            };
        }
    } catch (err: any) {
        return {
            name: service.name,
            port: service.port,
            url: service.url,
            status: 'offline',
            lastCheck: new Date().toISOString(),
            responseTime: Math.round(performance.now() - start),
            error: err.name === 'AbortError' ? '응답 시간 초과 (5초)' : err.message,
        };
    }
}

// C5: 오프라인 연속 실패 카운터 (자동 복구용)
const _failCounts: Record<string, number> = {};
const _restartAttempts: Record<string, number> = {};
const AUTO_RESTART_THRESHOLD = 3;  // 3회 연속 실패 시 자동 재시작
const MAX_RESTART_ATTEMPTS = 3;    // 최대 재시도 횟수

/**
 * 전체 시스템 Health Check 실행
 */
export async function runHealthCheck(): Promise<SystemHealth> {
    const results = await Promise.all(SERVICES.map(checkService));

    const offlineCount = results.filter(s => s.status === 'offline').length;
    const overall: SystemHealth['overall'] =
        offlineCount === 0 ? 'healthy' :
        offlineCount < results.length ? 'degraded' : 'critical';

    _health = {
        overall,
        services: results,
        lastFullCheck: new Date().toISOString(),
    };

    // C5: 오프라인 서비스 자동 재시작
    for (const svc of results) {
        if (svc.status === 'offline') {
            _failCounts[svc.name] = (_failCounts[svc.name] || 0) + 1;
            const attempts = _restartAttempts[svc.name] || 0;

            if (_failCounts[svc.name] >= AUTO_RESTART_THRESHOLD && attempts < MAX_RESTART_ATTEMPTS) {
                console.log(`[HealthMonitor] ⚠️ ${svc.name} ${_failCounts[svc.name]}회 연속 실패 → 자동 재시작 시도 (${attempts + 1}/${MAX_RESTART_ATTEMPTS})`);
                _restartAttempts[svc.name] = attempts + 1;
                _failCounts[svc.name] = 0; // 카운터 리셋
                restartService(svc.name).then(res => {
                    console.log(`[HealthMonitor] ${svc.name} 재시작 결과: ${res.message}`);
                }).catch(() => {});
            }
        } else {
            // 온라인이면 카운터 리셋
            _failCounts[svc.name] = 0;
            _restartAttempts[svc.name] = 0;
        }
    }

    // 리스너에 알림
    _listeners.forEach(fn => fn(_health));

    return _health;
}

/**
 * 주기적 Health Check 시작 (기본 30초 간격)
 */
export function startHealthMonitor(intervalMs: number = 30000) {
    if (_intervalId) return; // 이미 실행 중
    
    // 즉시 1회 실행
    runHealthCheck();
    
    _intervalId = setInterval(() => {
        runHealthCheck();
    }, intervalMs);
    
    console.log(`[HealthMonitor] 자가 진단 시작 — ${intervalMs / 1000}초 간격`);
}

/**
 * Health Check 중지
 */
export function stopHealthMonitor() {
    if (_intervalId) {
        clearInterval(_intervalId);
        _intervalId = null;
        console.log('[HealthMonitor] 자가 진단 중지');
    }
}

/**
 * 현재 건강 상태 반환
 */
export function getHealth(): SystemHealth {
    return _health;
}

/**
 * 상태 변경 리스너 등록
 */
export function onHealthChange(listener: (health: SystemHealth) => void): () => void {
    _listeners.push(listener);
    return () => {
        _listeners = _listeners.filter(fn => fn !== listener);
    };
}

/**
 * 서비스 재시작 요청 (PC Agent를 통해 PM2 명령 실행)
 */
export async function restartService(serviceName: string): Promise<{
    success: boolean;
    message: string;
}> {
    try {
        const response = await fetch('http://127.0.0.1:3102/api/service/restart', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ service_name: serviceName }),
        });
        const data = await response.json();
        
        if (data.success) {
            // 재시작 후 3초 대기하고 재검사
            setTimeout(() => runHealthCheck(), 3000);
        }
        
        return {
            success: data.success,
            message: data.success
                ? `${serviceName} 재시작 완료`
                : `재시작 실패: ${data.error}`,
        };
    } catch (err: any) {
        return {
            success: false,
            message: `PC Agent 연결 불가 — ${err.message}`,
        };
    }
}
