/**
 * JARVIS 데이터 로거 — 프론트엔드에서 백엔드 API로 자동 전송
 * 모든 대화/스냅샷/분석을 비동기로 저장 (UI 블로킹 없음)
 */

const DATA_API = 'http://127.0.0.1:3101/api';

/** 대화 메시지 저장 */
async function logMessage(
    sessionId: string,
    sender: 'USER' | 'JARVIS',
    text: string,
    method?: 'text' | 'voice',
    model?: string,
    tokens?: number
): Promise<void> {
    try {
        await fetch(`${DATA_API}/chat/save`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                sessionId,
                sender,
                text,
                method: method || 'text',
                timestamp: new Date().toISOString(),
                model,
                tokens
            })
        });
    } catch (err) {
        console.warn('[DataLogger] 대화 저장 실패 (서버 연결 불가):', err);
    }
}

/** 카메라 스냅샷 저장 */
async function logSnapshot(base64: string, sessionId: string): Promise<string | null> {
    try {
        const res = await fetch(`${DATA_API}/snapshot/save`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ base64, sessionId })
        });
        const data = await res.json();
        return data.path || null;
    } catch (err) {
        console.warn('[DataLogger] 스냅샷 저장 실패:', err);
        return null;
    }
}

/** AI 분석 결과 저장 */
async function logAnalysis(
    sessionId: string,
    query: string,
    response: string,
    model?: string,
    hasSnapshot?: boolean,
    snapshotPath?: string,
    tokens?: number
): Promise<void> {
    try {
        await fetch(`${DATA_API}/analysis/save`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ sessionId, query, response, model, hasSnapshot, snapshotPath, tokens })
        });
    } catch (err) {
        console.warn('[DataLogger] 분석 저장 실패:', err);
    }
}

/** 동영상 저장 */
async function logVideo(base64: string, sessionId: string): Promise<string | null> {
    try {
        const res = await fetch(`${DATA_API}/video/save`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ base64, sessionId })
        });
        const data = await res.json();
        return data.path || null;
    } catch (err) {
        console.warn('[DataLogger] 동영상 저장 실패:', err);
        return null;
    }
}
/** 세션 데이터 서버 백업 (localStorage 유실 대비) */
async function backupSessions(sessions: any[]): Promise<void> {
    try {
        await fetch(`${DATA_API}/sessions/backup`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ sessions, timestamp: new Date().toISOString() })
        });
    } catch (err) {
        // 조용히 실패 — 메인 저장은 localStorage
    }
}

/** 서버에서 세션 복원 (localStorage 유실 시 폴백) */
async function restoreSessions(): Promise<{ sessions: any[]; source: string } | null> {
    try {
        const res = await fetch(`${DATA_API}/sessions/restore`, {
            signal: AbortSignal.timeout(3000),
        });
        const data = await res.json();
        if (data.success && data.sessions && data.sessions.length > 0) {
            console.log(`[DataLogger] 세션 복원 성공: ${data.sessions.length}개 (source: ${data.source})`);
            return { sessions: data.sessions, source: data.source };
        }
        return null;
    } catch (err) {
        console.warn('[DataLogger] 세션 복원 실패:', err);
        return null;
    }
}

export const dataLogger = {
    logMessage,
    logSnapshot,
    logAnalysis,
    logVideo,
    backupSessions,
    restoreSessions
};
