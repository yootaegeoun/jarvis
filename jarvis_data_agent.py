"""
JARVIS Data Agent — 대화/스냅샷/분석 데이터 저장 서비스
포트: 3101
저장 경로: G:/내 드라이브/My_project/jarvis/data/

API:
  POST /api/chat/save       — 대화 메시지 저장
  POST /api/snapshot/save   — 카메라 스냅샷 저장
  POST /api/analysis/save   — AI 분석 결과 저장
  POST /api/video/save      — 동영상 저장
  POST /api/sessions/backup — 세션 데이터 서버 백업
  GET  /api/health          — Health Check
"""

from flask import Flask, request, jsonify
from flask_cors import CORS
from datetime import datetime
import os, json, base64, uuid, sqlite3

# ─── 설정 ───
PORT = 3101
DATA_ROOT = 'G:/내 드라이브/My_project/jarvis/data'
CHAT_DIR = os.path.join(DATA_ROOT, 'chat')
SNAPSHOT_DIR = os.path.join(DATA_ROOT, 'snapshots')
ANALYSIS_DIR = os.path.join(DATA_ROOT, 'analysis')
VIDEO_DIR = os.path.join(DATA_ROOT, 'video')
SESSION_DIR = os.path.join(DATA_ROOT, 'sessions')

# 필요한 디렉토리 생성
for d in [CHAT_DIR, SNAPSHOT_DIR, ANALYSIS_DIR, VIDEO_DIR, SESSION_DIR]:
    os.makedirs(d, exist_ok=True)

MEMORY_DB = os.path.join(DATA_ROOT, 'jarvis_memory.db')

def init_db():
    conn = sqlite3.connect(MEMORY_DB)
    c = conn.cursor()
    c.execute('''
        CREATE TABLE IF NOT EXISTS chat_memories (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            session_id TEXT,
            sender TEXT,
            text TEXT,
            timestamp DATETIME,
            importance INTEGER DEFAULT 1
        )
    ''')
    c.execute('''
        CREATE TABLE IF NOT EXISTS user_preferences (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            category TEXT,
            preference_key TEXT UNIQUE,
            preference_value TEXT,
            updated_at DATETIME
        )
    ''')
    conn.commit()
    conn.close()

init_db()

app = Flask(__name__)
CORS(app)


# ─── Health Check ───
@app.route('/api/health', methods=['GET'])
def health():
    return jsonify({
        'status': 'ok',
        'service': 'Jarvis-Data',
        'port': PORT,
        'data_root': DATA_ROOT,
        'timestamp': datetime.now().isoformat()
    })


# ─── 1. 대화 메시지 저장 ───
@app.route('/api/chat/save', methods=['POST'])
def save_chat():
    try:
        data = request.json
        session_id = data.get('sessionId', 'unknown')
        sender = data.get('sender', 'USER')
        text = data.get('text', '')
        method = data.get('method', 'text')
        model = data.get('model', '')
        tokens = data.get('tokens', 0)
        timestamp = data.get('timestamp', datetime.now().isoformat())

        # 세션별 폴더에 JSONL 형식으로 append
        session_dir = os.path.join(CHAT_DIR, session_id)
        os.makedirs(session_dir, exist_ok=True)

        today = datetime.now().strftime('%Y-%m-%d')
        chat_file = os.path.join(session_dir, f'{today}.jsonl')

        entry = {
            'timestamp': timestamp,
            'sender': sender,
            'text': text,
            'method': method,
            'model': model,
            'tokens': tokens
        }

        with open(chat_file, 'a', encoding='utf-8') as f:
            f.write(json.dumps(entry, ensure_ascii=False) + '\n')

        # SQLite DB에도 저장 (단기 컨텍스트 메모리용)
        try:
            conn = sqlite3.connect(MEMORY_DB)
            c = conn.cursor()
            c.execute('INSERT INTO chat_memories (session_id, sender, text, timestamp) VALUES (?, ?, ?, ?)',
                      (session_id, sender, text, timestamp))
            conn.commit()
            conn.close()
        except Exception as db_e:
            print(f"[Jarvis-Data] DB 저장 오류: {db_e}")

        return jsonify({'success': True, 'message': '대화 저장 완료'})

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500


# ─── 메모리(기억력) 모듈 API ───
@app.route('/api/memory/query', methods=['GET'])
def query_memory():
    try:
        session_id = request.args.get('sessionId')
        limit = int(request.args.get('limit', 20))
        
        conn = sqlite3.connect(MEMORY_DB)
        conn.row_factory = sqlite3.Row
        c = conn.cursor()
        
        recent_chats = []
        if session_id:
            c.execute('''
                SELECT sender, text, timestamp 
                FROM chat_memories 
                WHERE session_id = ? 
                ORDER BY id DESC LIMIT ?
            ''', (session_id, limit))
            recent_chats = [dict(row) for row in c.fetchall()][::-1]  # 오래된 순으로 정렬
            
        c.execute('SELECT category, preference_key, preference_value FROM user_preferences')
        preferences = [dict(row) for row in c.fetchall()]
        
        conn.close()
        
        return jsonify({
            'success': True,
            'recent_context': recent_chats,
            'preferences': preferences
        })
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/memory/preferences', methods=['POST'])
def save_preference():
    try:
        data = request.json
        category = data.get('category', 'general')
        key = data.get('preference_key')
        value = data.get('preference_value')
        
        if not key or not value:
            return jsonify({'success': False, 'error': 'key와 value는 필수입니다.'}), 400
            
        conn = sqlite3.connect(MEMORY_DB)
        c = conn.cursor()
        c.execute('''
            INSERT INTO user_preferences (category, preference_key, preference_value, updated_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(preference_key) DO UPDATE SET
                preference_value=excluded.preference_value,
                updated_at=excluded.updated_at
        ''', (category, key, value, datetime.now().isoformat()))
        conn.commit()
        conn.close()
        
        return jsonify({'success': True, 'message': '선호도/지침 기억 완료'})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

# ─── 2. 카메라 스냅샷 저장 ───
@app.route('/api/snapshot/save', methods=['POST'])
def save_snapshot():
    try:
        data = request.json
        base64_data = data.get('base64', '')
        session_id = data.get('sessionId', 'unknown')

        if not base64_data:
            return jsonify({'success': False, 'error': '이미지 데이터 없음'}), 400

        # 세션별 폴더
        snap_dir = os.path.join(SNAPSHOT_DIR, session_id)
        os.makedirs(snap_dir, exist_ok=True)

        filename = f"{datetime.now().strftime('%Y%m%d_%H%M%S')}_{uuid.uuid4().hex[:6]}.jpg"
        filepath = os.path.join(snap_dir, filename)

        # base64 → 파일
        img_bytes = base64.b64decode(base64_data)
        with open(filepath, 'wb') as f:
            f.write(img_bytes)

        return jsonify({
            'success': True,
            'path': filepath,
            'message': '스냅샷 저장 완료'
        })

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500


# ─── 3. AI 분석 결과 저장 ───
@app.route('/api/analysis/save', methods=['POST'])
def save_analysis():
    try:
        data = request.json
        session_id = data.get('sessionId', 'unknown')
        query = data.get('query', '')
        response = data.get('response', '')
        model = data.get('model', '')
        has_snapshot = data.get('hasSnapshot', False)
        snapshot_path = data.get('snapshotPath', '')
        tokens = data.get('tokens', 0)

        # 세션별 폴더에 JSONL로 저장
        analysis_dir = os.path.join(ANALYSIS_DIR, session_id)
        os.makedirs(analysis_dir, exist_ok=True)

        today = datetime.now().strftime('%Y-%m-%d')
        analysis_file = os.path.join(analysis_dir, f'{today}.jsonl')

        entry = {
            'timestamp': datetime.now().isoformat(),
            'query': query,
            'response': response,
            'model': model,
            'hasSnapshot': has_snapshot,
            'snapshotPath': snapshot_path,
            'tokens': tokens
        }

        with open(analysis_file, 'a', encoding='utf-8') as f:
            f.write(json.dumps(entry, ensure_ascii=False) + '\n')

        return jsonify({'success': True, 'message': '분석 결과 저장 완료'})

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500


# ─── 4. 동영상 저장 ───
@app.route('/api/video/save', methods=['POST'])
def save_video():
    try:
        data = request.json
        base64_data = data.get('base64', '')
        session_id = data.get('sessionId', 'unknown')

        if not base64_data:
            return jsonify({'success': False, 'error': '동영상 데이터 없음'}), 400

        vid_dir = os.path.join(VIDEO_DIR, session_id)
        os.makedirs(vid_dir, exist_ok=True)

        filename = f"{datetime.now().strftime('%Y%m%d_%H%M%S')}_{uuid.uuid4().hex[:6]}.webm"
        filepath = os.path.join(vid_dir, filename)

        vid_bytes = base64.b64decode(base64_data)
        with open(filepath, 'wb') as f:
            f.write(vid_bytes)

        return jsonify({
            'success': True,
            'path': filepath,
            'message': '동영상 저장 완료'
        })

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500


# ─── 5. 세션 데이터 서버 백업 ───
@app.route('/api/sessions/backup', methods=['POST'])
def backup_sessions():
    try:
        data = request.json
        sessions = data.get('sessions', [])
        timestamp = data.get('timestamp', datetime.now().isoformat())

        # 의미 있는 세션만 확인 (메시지 2개 이상)
        meaningful = [s for s in sessions if len(s.get('messages', [])) > 1]
        if not meaningful:
            return jsonify({'success': True, 'skipped': True, 'message': '백업할 의미 있는 세션 없음'})

        backup_data = {
            'timestamp': timestamp,
            'session_count': len(sessions),
            'sessions': sessions
        }

        # 1) 최신 백업 (항상 덮어쓰기)
        latest_file = os.path.join(SESSION_DIR, 'sessions_latest.json')
        with open(latest_file, 'w', encoding='utf-8') as f:
            json.dump(backup_data, f, ensure_ascii=False, indent=2)

        # 2) 날짜별 백업 (히스토리)
        today = datetime.now().strftime('%Y-%m-%d')
        daily_file = os.path.join(SESSION_DIR, f'backup_{today}.json')
        with open(daily_file, 'w', encoding='utf-8') as f:
            json.dump(backup_data, f, ensure_ascii=False, indent=2)

        print(f'[Jarvis-Data] 세션 백업: {len(sessions)}개 ({len(meaningful)}개 활성)')
        return jsonify({
            'success': True,
            'message': f'세션 {len(sessions)}개 백업 완료',
            'path': latest_file
        })

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500


# ─── 6. 세션 복원 (localStorage 유실 시 폴백) ───
@app.route('/api/sessions/restore', methods=['GET'])
def restore_sessions():
    try:
        # 1. 최신 백업 파일 확인
        latest_file = os.path.join(SESSION_DIR, 'sessions_latest.json')
        if os.path.exists(latest_file):
            with open(latest_file, 'r', encoding='utf-8') as f:
                data = json.load(f)
            sessions = data.get('sessions', [])
            # 의미 있는 세션만 필터링 (메시지 2개 이상)
            meaningful = [s for s in sessions if len(s.get('messages', [])) > 1]
            if meaningful:
                print(f'[Jarvis-Data] 세션 복원: {len(meaningful)}개 (latest 백업)')
                return jsonify({
                    'success': True,
                    'source': 'backup',
                    'sessions': meaningful,
                    'timestamp': data.get('timestamp', '')
                })

        # 2. 날짜별 백업에서 가장 최신 파일 검색
        if os.path.exists(SESSION_DIR):
            backup_files = sorted(
                [f for f in os.listdir(SESSION_DIR) if f.startswith('backup_') and f.endswith('.json')],
                reverse=True
            )
            for bf in backup_files:
                try:
                    with open(os.path.join(SESSION_DIR, bf), 'r', encoding='utf-8') as f:
                        data = json.load(f)
                    sessions = data.get('sessions', [])
                    meaningful = [s for s in sessions if len(s.get('messages', [])) > 1]
                    if meaningful:
                        print(f'[Jarvis-Data] 세션 복원: {bf} — {len(meaningful)}개')
                        return jsonify({
                            'success': True,
                            'source': 'daily_backup',
                            'sessions': meaningful,
                            'timestamp': data.get('timestamp', '')
                        })
                except Exception:
                    continue

        # 3. 채팅 기록에서 세션 재구성
        if os.path.exists(CHAT_DIR):
            reconstructed = []
            session_dirs = sorted(os.listdir(CHAT_DIR), reverse=True)
            for sid in session_dirs:
                sdir = os.path.join(CHAT_DIR, sid)
                if not os.path.isdir(sdir):
                    continue
                messages = []
                for chatfile in sorted(os.listdir(sdir)):
                    if not chatfile.endswith('.jsonl'):
                        continue
                    with open(os.path.join(sdir, chatfile), 'r', encoding='utf-8') as f:
                        for i, line in enumerate(f):
                            line = line.strip()
                            if not line:
                                continue
                            try:
                                msg = json.loads(line)
                                messages.append({
                                    'id': f'restored_{sid}_{i}',
                                    'sender': msg.get('sender', 'JARVIS'),
                                    'text': msg.get('text', ''),
                                    'timestamp': msg.get('timestamp', '')
                                })
                            except Exception:
                                continue
                if messages:
                    first_user = next((m for m in messages if m['sender'] == 'USER'), None)
                    title = (first_user['text'][:15] if first_user else sid)
                    reconstructed.append({
                        'id': sid,
                        'title': title,
                        'messages': messages
                    })

            if reconstructed:
                print(f'[Jarvis-Data] 세션 재구성: {len(reconstructed)}개 (채팅 기록)')
                return jsonify({
                    'success': True,
                    'source': 'chat_reconstruction',
                    'sessions': reconstructed
                })

        # 4. 아무것도 없음
        return jsonify({'success': False, 'sessions': [], 'message': '복원 가능한 세션 없음'})

    except Exception as e:
        print(f'[Jarvis-Data] 세션 복원 실패: {e}')
        return jsonify({'success': False, 'error': str(e)}), 500


# ─── 서버 시작 ───
if __name__ == '__main__':
    print(f'[Jarvis-Data] 📊 데이터 저장 서비스 — 포트 {PORT}')
    print(f'[Jarvis-Data] 저장 경로: {DATA_ROOT}')
    print(f'[Jarvis-Data] 엔드포인트:')
    print(f'     POST /api/chat/save       — 대화 저장')
    print(f'     POST /api/snapshot/save   — 스냅샷 저장')
    print(f'     POST /api/analysis/save   — 분석 저장')
    print(f'     POST /api/video/save      — 동영상 저장')
    print(f'     POST /api/sessions/backup — 세션 백업')
    print(f'     GET  /api/sessions/restore — 세션 복원')
    print(f'     GET  /api/health          — 상태 확인')
    app.run(host='0.0.0.0', port=PORT)

