/**
 * JARVIS 데이터 서버 (레거시) — 포트 3101
 * 대화/스냅샷/분석/동영상을 로컬(D드라이브)에 저장
 * G드라이브 업로드는 SyncEngine이 담당
 */

const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = 3101;

// 로컬(D드라이브) 데이터 경로 — G드라이브 업로드는 SyncEngine이 담당
const DATA_ROOT = 'D:\\My_project\\jarvis\\data';

app.use(cors());
app.use(express.json({ limit: '100mb' }));

// 폴더 보장
const ensureDir = (dir) => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
};

// ==========================================
// 대화 저장
// ==========================================
app.post('/api/chat/save', (req, res) => {
  try {
    const { sessionId, sender, text, method, timestamp, model, tokens } = req.body;
    const dateStr = new Date().toISOString().split('T')[0];
    const chatDir = path.join(DATA_ROOT, 'chats', dateStr);
    ensureDir(chatDir);

    const filePath = path.join(chatDir, `${sessionId}.jsonl`);
    const entry = JSON.stringify({ sender, text, method, timestamp, model, tokens }) + '\n';
    fs.appendFileSync(filePath, entry, 'utf-8');

    res.json({ success: true });
  } catch (err) {
    console.error('[DataServer] 대화 저장 실패:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 스냅샷 저장
// ==========================================
app.post('/api/snapshot/save', (req, res) => {
  try {
    const { base64, sessionId } = req.body;
    const dateStr = new Date().toISOString().split('T')[0];
    const snapDir = path.join(DATA_ROOT, 'snapshots', dateStr);
    ensureDir(snapDir);

    const filename = `${sessionId}_${Date.now()}.jpg`;
    const filePath = path.join(snapDir, filename);
    fs.writeFileSync(filePath, Buffer.from(base64, 'base64'));

    console.log(`[DataServer] 스냅샷 저장: ${filePath}`);
    res.json({ success: true, path: filePath });
  } catch (err) {
    console.error('[DataServer] 스냅샷 저장 실패:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// AI 분석 결과 저장
// ==========================================
app.post('/api/analysis/save', (req, res) => {
  try {
    const { sessionId, query, response, model, hasSnapshot, snapshotPath, tokens } = req.body;
    const dateStr = new Date().toISOString().split('T')[0];
    const analysisDir = path.join(DATA_ROOT, 'analysis', dateStr);
    ensureDir(analysisDir);

    const filePath = path.join(analysisDir, `${sessionId}.jsonl`);
    const entry = JSON.stringify({
      query, response, model, hasSnapshot, snapshotPath, tokens,
      timestamp: new Date().toISOString()
    }) + '\n';
    fs.appendFileSync(filePath, entry, 'utf-8');

    res.json({ success: true });
  } catch (err) {
    console.error('[DataServer] 분석 저장 실패:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 동영상 저장
// ==========================================
app.post('/api/video/save', (req, res) => {
  try {
    const { base64, sessionId } = req.body;
    const dateStr = new Date().toISOString().split('T')[0];
    const videoDir = path.join(DATA_ROOT, 'videos', dateStr);
    ensureDir(videoDir);

    const filename = `${sessionId}_${Date.now()}.webm`;
    const filePath = path.join(videoDir, filename);
    fs.writeFileSync(filePath, Buffer.from(base64, 'base64'));

    console.log(`[DataServer] 동영상 저장: ${filePath}`);
    res.json({ success: true, path: filePath });
  } catch (err) {
    console.error('[DataServer] 동영상 저장 실패:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 세션 백업 (프론트엔드 localStorage 유실 대비)
// ==========================================
app.post('/api/sessions/backup', (req, res) => {
  try {
    const { sessions, timestamp } = req.body;
    if (!sessions || !Array.isArray(sessions)) {
      return res.status(400).json({ success: false, error: 'sessions 배열이 필요합니다.' });
    }

    // 의미 있는 세션만 백업 (초기 세션 제외)
    const meaningfulSessions = sessions.filter(s => {
      return s.messages && s.messages.length > 1;
    });

    // 의미 있는 세션이 없으면 저장 스킵
    if (meaningfulSessions.length === 0) {
      return res.json({ success: true, skipped: true, message: '백업할 의미 있는 세션 없음' });
    }

    const backupDir = path.join(DATA_ROOT, 'backups');
    ensureDir(backupDir);

    // 최신 백업 파일 (항상 덮어쓰기)
    const latestPath = path.join(backupDir, 'sessions_latest.json');
    const backupData = {
      timestamp: timestamp || new Date().toISOString(),
      sessionCount: sessions.length,
      sessions,
    };
    fs.writeFileSync(latestPath, JSON.stringify(backupData, null, 2), 'utf-8');

    // 날짜별 백업 (히스토리)
    const dateStr = new Date().toISOString().split('T')[0];
    const dailyPath = path.join(backupDir, `sessions_${dateStr}.json`);
    fs.writeFileSync(dailyPath, JSON.stringify(backupData, null, 2), 'utf-8');

    console.log(`[DataServer] 세션 백업 저장: ${sessions.length}개 세션 (${meaningfulSessions.length}개 활성)`);
    res.json({ success: true, path: latestPath, count: sessions.length });
  } catch (err) {
    console.error('[DataServer] 세션 백업 실패:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 세션 복원 (localStorage 유실 시 최신 백업에서 복원)
// ==========================================
app.get('/api/sessions/restore', (req, res) => {
  try {
    const backupDir = path.join(DATA_ROOT, 'backups');
    const latestPath = path.join(backupDir, 'sessions_latest.json');

    // 1. 최신 백업 파일 확인
    if (fs.existsSync(latestPath)) {
      const data = JSON.parse(fs.readFileSync(latestPath, 'utf-8'));
      console.log(`[DataServer] 세션 복원: ${data.sessions?.length || 0}개 세션 (백업: ${data.timestamp})`);
      return res.json({
        success: true,
        source: 'backup',
        sessions: data.sessions || [],
        timestamp: data.timestamp,
      });
    }

    // 2. 날짜별 백업에서 가장 최신 파일 검색
    if (fs.existsSync(backupDir)) {
      const files = fs.readdirSync(backupDir)
        .filter(f => f.startsWith('sessions_') && f.endsWith('.json'))
        .sort()
        .reverse();

      if (files.length > 0) {
        const data = JSON.parse(fs.readFileSync(path.join(backupDir, files[0]), 'utf-8'));
        console.log(`[DataServer] 세션 복원 (날짜별): ${files[0]} — ${data.sessions?.length || 0}개`);
        return res.json({
          success: true,
          source: 'daily_backup',
          sessions: data.sessions || [],
          timestamp: data.timestamp,
        });
      }
    }

    // 3. 채팅 기록에서 세션 재구성
    const chatsDir = path.join(DATA_ROOT, 'chats');
    if (fs.existsSync(chatsDir)) {
      const dateDirs = fs.readdirSync(chatsDir)
        .filter(d => fs.statSync(path.join(chatsDir, d)).isDirectory())
        .sort()
        .reverse();

      const reconstructed = [];
      for (const dateDir of dateDirs) {
        const sessionFiles = fs.readdirSync(path.join(chatsDir, dateDir))
          .filter(f => f.endsWith('.jsonl'));

        for (const file of sessionFiles) {
          const sessionId = file.replace('.jsonl', '').replace('session_', '');
          const lines = fs.readFileSync(path.join(chatsDir, dateDir, file), 'utf-8')
            .split('\n')
            .filter(l => l.trim());

          const messages = lines.map((line, i) => {
            try {
              const msg = JSON.parse(line);
              return {
                id: `restored_${dateDir}_${i}`,
                sender: msg.sender || 'JARVIS',
                text: msg.text || '',
                timestamp: msg.timestamp || dateDir,
              };
            } catch { return null; }
          }).filter(Boolean);

          if (messages.length > 0) {
            reconstructed.push({
              id: sessionId,
              title: messages.find(m => m.sender === 'USER')?.text?.substring(0, 15) || `${dateDir} 대화`,
              messages,
            });
          }
        }
      }

      if (reconstructed.length > 0) {
        console.log(`[DataServer] 세션 재구성: ${reconstructed.length}개 세션 (채팅 기록)`);
        return res.json({
          success: true,
          source: 'chat_reconstruction',
          sessions: reconstructed,
        });
      }
    }

    // 4. 아무것도 없음
    res.json({ success: false, sessions: [], message: '복원 가능한 세션 없음' });
  } catch (err) {
    console.error('[DataServer] 세션 복원 실패:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

// Health check (both patterns for compatibility)
app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'Jarvis-Data', port: PORT, dataRoot: DATA_ROOT });
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'Jarvis-Data', port: PORT, dataRoot: DATA_ROOT });
});

app.listen(PORT, () => {
  console.log(`[DataServer] 🗄️ JARVIS 데이터 서버 시작 — 포트 ${PORT}`);
  console.log(`[DataServer] 저장 경로: ${DATA_ROOT}`);

  // 필수 디렉토리 초기화
  ['chats', 'analysis', 'snapshots', 'videos'].forEach(dir => {
    ensureDir(path.join(DATA_ROOT, dir));
  });
});
