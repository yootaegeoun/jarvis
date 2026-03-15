/**
 * JARVIS 데이터 API 서버
 * - port 3101
 * - 로컬(D드라이브)에 즉시 저장 → SyncEngine이 G드라이브로 자동 업로드
 * - 모바일/데스크탑 어디서든 동일하게 호출 가능
 */
import express from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import { saveChat, saveSnapshot, saveAnalysis, saveVideo, getChatHistory, getStorageInfo, DATA_ROOT } from './storage.js';
import { enqueue } from './syncEngine.js';
import * as syncEngine from './syncEngine.js';

const app = express();
const PORT = 3101;

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' })); // 동영상 base64 전송을 위해 크게 설정

// ======= Health Check =======
app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'Jarvis-Data', timestamp: new Date().toISOString() });
});

// ======= 저장소 상태 =======
app.get('/api/storage/info', (_req, res) => {
    try {
        const info = getStorageInfo();
        res.json(info);
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

// ======= 싱크 상태 API =======
app.get('/api/sync/status', async (_req, res) => {
    try {
        const status = await syncEngine.getStatus();
        res.json(status);
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

// ======= 수동 싱크 트리거 =======
app.post('/api/sync/trigger', async (_req, res) => {
    try {
        const result = await syncEngine.triggerSync();
        res.json(result);
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

// ======= 실패 항목 재시도 =======
app.post('/api/sync/retry-failed', (_req, res) => {
    try {
        const count = syncEngine.retryFailed();
        res.json({ ok: true, retriedCount: count });
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

// ======= 대화 저장 =======
app.post('/api/chat/save', (req, res) => {
    try {
        const { sessionId, sender, text, method, timestamp, model, tokens } = req.body;
        if (!sessionId || !sender || !text) {
            return res.status(400).json({ error: 'sessionId, sender, text 필수' });
        }
        const filePath = saveChat({ sessionId, sender, text, method, timestamp, model, tokens });
        console.log(`[Data] 대화 저장: ${sender} → ${filePath}`);
        res.json({ ok: true, path: filePath });
    } catch (err: any) {
        console.error('[Data] 대화 저장 실패:', err.message);
        res.status(500).json({ error: err.message });
    }
});

// ======= 스냅샷 저장 =======
app.post('/api/snapshot/save', async (req, res) => {
    try {
        const { base64, sessionId } = req.body;
        if (!base64 || !sessionId) {
            return res.status(400).json({ error: 'base64, sessionId 필수' });
        }
        const filePath = await saveSnapshot(base64, sessionId);
        console.log(`[Data] 스냅샷 저장: ${filePath}`);
        res.json({ ok: true, path: filePath });
    } catch (err: any) {
        console.error('[Data] 스냅샷 저장 실패:', err.message);
        res.status(500).json({ error: err.message });
    }
});

// ======= 분석 저장 =======
app.post('/api/analysis/save', (req, res) => {
    try {
        const { sessionId, query, response, model, hasSnapshot, snapshotPath, tokens } = req.body;
        if (!sessionId || !query) {
            return res.status(400).json({ error: 'sessionId, query 필수' });
        }
        const filePath = saveAnalysis({ sessionId, query, response, model, hasSnapshot, snapshotPath, tokens });
        console.log(`[Data] 분석 저장: ${filePath}`);
        res.json({ ok: true, path: filePath });
    } catch (err: any) {
        console.error('[Data] 분석 저장 실패:', err.message);
        res.status(500).json({ error: err.message });
    }
});

// ======= 동영상 저장 =======
app.post('/api/video/save', (req, res) => {
    try {
        const { base64, sessionId } = req.body;
        if (!base64 || !sessionId) {
            return res.status(400).json({ error: 'base64, sessionId 필수' });
        }
        const filePath = saveVideo(base64, sessionId);
        console.log(`[Data] 동영상 저장: ${filePath}`);
        res.json({ ok: true, path: filePath });
    } catch (err: any) {
        console.error('[Data] 동영상 저장 실패:', err.message);
        res.status(500).json({ error: err.message });
    }
});

// ======= 대화 이력 조회 =======
app.get('/api/chat/history/:sessionId', (req, res) => {
    try {
        const { sessionId } = req.params;
        const { date } = req.query;
        const history = getChatHistory(sessionId, date as string | undefined);
        res.json({ ok: true, count: history.length, messages: history });
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

// ======= 세션 백업 (localStorage 유실 대비) =======
app.post('/api/sessions/backup', (req, res) => {
    try {
        const { sessions, timestamp } = req.body;
        if (!sessions) return res.status(400).json({ error: 'sessions 필수' });
        const backupDir = path.join(DATA_ROOT, 'sessions');
        if (!fs.existsSync(backupDir)) fs.mkdirSync(backupDir, { recursive: true });
        const filePath = path.join(backupDir, 'sessions_backup.json');
        fs.writeFileSync(filePath, JSON.stringify({ sessions, timestamp, backedUpAt: new Date().toISOString() }, null, 2));
        enqueue(filePath, 'chat');
        res.json({ ok: true });
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

// ======= 서버 시작 =======
app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Jarvis-Data] API 서버 기동 — http://0.0.0.0:${PORT}`);
    console.log(`[Jarvis-Data] 저장소:`, getStorageInfo());

    // 싱크 엔진 시작
    syncEngine.start();
});
