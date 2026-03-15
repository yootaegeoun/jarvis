/**
 * JARVIS 데이터 저장 엔진
 * - 로컬(D드라이브)에 즉시 저장 → SyncEngine이 G드라이브로 자동 업로드
 * - 최소 용량 전략: JSONL, JPEG 압축, compact JSON
 */
import fs from 'fs';
import path from 'path';
import { enqueue } from './syncEngine.js';

// 저장 루트 경로 — 항상 D드라이브(로컬) 우선 저장
export const DATA_ROOT = 'D:\\My_project\\jarvis\\data';

/** 오늘 날짜 문자열 (YYYY-MM-DD) */
function today(): string {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** 타임스탬프 ID */
function tsId(): string {
    return Date.now().toString(36);
}

/** 디렉토리가 없으면 생성 */
function ensureDir(dirPath: string): void {
    if (!fs.existsSync(dirPath)) {
        fs.mkdirSync(dirPath, { recursive: true });
    }
}

// ======= 대화 저장 =======

interface ChatMessage {
    sessionId: string;
    sender: 'USER' | 'JARVIS';
    text: string;
    method?: 'text' | 'voice';
    timestamp: string;
    model?: string;
    tokens?: number;
}

export function saveChat(msg: ChatMessage): string {
    const dir = path.join(DATA_ROOT, 'chats', today());
    ensureDir(dir);

    const filePath = path.join(dir, `session_${msg.sessionId}.jsonl`);
    const line = JSON.stringify({
        t: msg.timestamp,
        s: msg.sender,
        m: msg.method || 'text',
        txt: msg.text,
        model: msg.model,
        tok: msg.tokens
    }) + '\n';

    fs.appendFileSync(filePath, line, 'utf-8');

    // 싱크 큐에 등록 (append 파일이므로 매번 등록 → 엔진이 중복 방지)
    enqueue(filePath, 'chat');

    return filePath;
}

// ======= 스냅샷 저장 =======

export async function saveSnapshot(base64Data: string, sessionId: string): Promise<string> {
    const dir = path.join(DATA_ROOT, 'snapshots', today());
    ensureDir(dir);

    const fileName = `snap_${sessionId}_${tsId()}.jpg`;
    const filePath = path.join(dir, fileName);

    // sharp가 설치되어 있으면 압축, 없으면 raw 저장
    try {
        const sharp = (await import('sharp')).default;
        const buf = Buffer.from(base64Data, 'base64');
        await sharp(buf)
            .resize({ width: 800, withoutEnlargement: true })
            .jpeg({ quality: 75 })
            .toFile(filePath);
    } catch {
        // sharp 미사용 시 raw base64 → buffer 저장
        const buf = Buffer.from(base64Data, 'base64');
        fs.writeFileSync(filePath, buf);
    }

    // 싱크 큐에 등록
    enqueue(filePath, 'snapshot');

    return filePath;
}

// ======= 분석 결과 저장 =======

interface AnalysisData {
    sessionId: string;
    query: string;
    response: string;
    model?: string;
    hasSnapshot?: boolean;
    snapshotPath?: string;
    tokens?: number;
}

export function saveAnalysis(data: AnalysisData): string {
    const dir = path.join(DATA_ROOT, 'analysis', today());
    ensureDir(dir);

    const fileName = `analysis_${data.sessionId}_${tsId()}.json`;
    const filePath = path.join(dir, fileName);

    fs.writeFileSync(filePath, JSON.stringify({
        timestamp: new Date().toISOString(),
        sessionId: data.sessionId,
        query: data.query,
        response: data.response,
        model: data.model,
        hasSnapshot: data.hasSnapshot || false,
        snapshotPath: data.snapshotPath,
        tokens: data.tokens
    }, null, 0), 'utf-8'); // compact JSON (용량 최소화)

    // 싱크 큐에 등록
    enqueue(filePath, 'analysis');

    return filePath;
}

// ======= 동영상 저장 =======

export function saveVideo(base64Data: string, sessionId: string): string {
    const dir = path.join(DATA_ROOT, 'videos', today());
    ensureDir(dir);

    const fileName = `vid_${sessionId}_${tsId()}.webm`;
    const filePath = path.join(dir, fileName);

    const buf = Buffer.from(base64Data, 'base64');
    fs.writeFileSync(filePath, buf);

    console.log(`[Storage] 동영상 저장: ${filePath} (${(buf.length / 1024 / 1024).toFixed(1)}MB)`);

    // 싱크 큐에 등록
    enqueue(filePath, 'video');

    return filePath;
}

// ======= 대화 이력 조회 =======

export function getChatHistory(sessionId: string, date?: string): any[] {
    const targetDate = date || today();
    const filePath = path.join(DATA_ROOT, 'chats', targetDate, `session_${sessionId}.jsonl`);

    if (!fs.existsSync(filePath)) return [];

    const lines = fs.readFileSync(filePath, 'utf-8').split('\n').filter(l => l.trim());
    return lines.map(l => {
        try { return JSON.parse(l); } catch { return null; }
    }).filter(Boolean);
}

/** 저장소 상태 확인 */
export function getStorageInfo(): object {
    ensureDir(DATA_ROOT);
    const dirs = ['chats', 'snapshots', 'analysis', 'videos'];
    const info: any = { root: DATA_ROOT, dirs: {} };

    for (const d of dirs) {
        const p = path.join(DATA_ROOT, d);
        info.dirs[d] = fs.existsSync(p) ? 'exists' : 'empty';
    }

    return info;
}
