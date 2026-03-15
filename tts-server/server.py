"""
JARVIS TTS 서버 — 하이브리드 엔진
  1차: Edge TTS (Microsoft Neural, 최고 품질)
  2차: gTTS (Google Translate TTS, 안정적 fallback)

POST /tts  → MP3 오디오 반환
GET  /health → 상태 확인
"""

import asyncio
import io
import json
import re
import traceback
from http.server import HTTPServer, BaseHTTPRequestHandler

PORT = 3010
DEFAULT_VOICE = "ko-KR-SunHiNeural"

# ── 텍스트 정규화 ──────────────────────────────────────────────
def clean_text_for_speech(text: str) -> str:
    """마크다운/기호 제거하여 읽기 자연스럽게"""
    text = re.sub(r'```[\s\S]*?```', '', text)
    text = re.sub(r'`([^`]+)`', r'\1', text)
    text = re.sub(r'\*\*([^*]+)\*\*', r'\1', text)
    text = re.sub(r'\*([^*]+)\*', r'\1', text)
    text = re.sub(r'#{1,6}\s*', '', text)
    text = re.sub(r'>\s*', '', text)
    text = re.sub(r'^[-*+]\s+', '', text, flags=re.MULTILINE)
    text = re.sub(r'^\d+\.\s+', '', text, flags=re.MULTILINE)
    text = re.sub(r'\[([^\]]+)\]\([^)]+\)', r'\1', text)
    text = re.sub(r'[~_|\\]', '', text)
    text = re.sub(r'\n{2,}', '. ', text)
    text = re.sub(r'\n', ', ', text)
    text = re.sub(r'[*#>`]', '', text)
    text = re.sub(r'\s{2,}', ' ', text)
    # 공백 정리 (이모지는 TTS가 무시하므로 별도 처리 불필요)
    text = re.sub(r'\s{2,}', ' ', text)
    return text.strip()


# ── 엔진 1: Edge TTS (최고 품질) ──────────────────────────────
def _edge_tts_generate(text: str, voice: str, rate: str) -> bytes:
    """동기 래퍼: asyncio.run()으로 edge_tts 호출 (타임아웃 8초)"""
    import edge_tts

    async def _run():
        communicate = edge_tts.Communicate(text, voice, rate=rate)
        buffer = io.BytesIO()
        async for chunk in communicate.stream():
            if chunk["type"] == "audio":
                buffer.write(chunk["data"])
        data = buffer.getvalue()
        if len(data) == 0:
            raise RuntimeError("Edge TTS returned empty audio")
        return data

    return asyncio.run(asyncio.wait_for(_run(), timeout=8.0))


# ── 엔진 2: gTTS (안정적 fallback) ────────────────────────────
def _gtts_generate(text: str) -> bytes:
    """gTTS: Google Translate TTS API (동기)"""
    from gtts import gTTS
    tts = gTTS(text=text, lang='ko', slow=False)
    buffer = io.BytesIO()
    tts.write_to_fp(buffer)
    data = buffer.getvalue()
    if len(data) == 0:
        raise RuntimeError("gTTS returned empty audio")
    return data


# ── HTTP 핸들러 ────────────────────────────────────────────────
class TTSHandler(BaseHTTPRequestHandler):

    def do_POST(self):
        if self.path == '/tts':
            content_length = int(self.headers.get('Content-Length', 0))
            body = self.rfile.read(content_length)

            try:
                data = json.loads(body)
                text = data.get('text', '')
                voice = data.get('voice', DEFAULT_VOICE)
                rate = data.get('rate', '+10%')

                if not text:
                    self.send_error(400, 'text required')
                    return

                clean = clean_text_for_speech(text)
                if not clean:
                    self.send_error(400, 'text is empty after cleaning')
                    return

                # 너무 긴 텍스트 제한
                if len(clean) > 800:
                    clean = clean[:800] + '...'

                audio_data = None
                engine_used = None

                # 1) Edge TTS 시도 (최고 품질 — Microsoft Neural)
                try:
                    audio_data = _edge_tts_generate(clean, voice, rate)
                    engine_used = 'edge_tts'
                except Exception as e:
                    print(f"[TTS] ⚠️ Edge TTS 실패, gTTS로 Fallback 시도: {type(e).__name__}: {e}")
                    traceback.print_exc()

                # 2) gTTS fallback (안정적 — Google API)
                if audio_data is None:
                    try:
                        audio_data = _gtts_generate(clean)
                        engine_used = 'gTTS'
                    except Exception as e:
                        print(f"[TTS] ❌ gTTS도 실패: {e}")

                if audio_data is None or len(audio_data) == 0:
                    self.send_response(500)
                    self.send_header('Content-Type', 'application/json')
                    self.send_header('Access-Control-Allow-Origin', '*')
                    self.end_headers()
                    self.wfile.write(json.dumps({'error': 'All TTS engines failed'}).encode())
                    return

                print(f"[TTS] ✅ {engine_used} → {len(audio_data)} bytes")

                self.send_response(200)
                self.send_header('Content-Type', 'audio/mpeg')
                self.send_header('Content-Length', str(len(audio_data)))
                self.send_header('Access-Control-Allow-Origin', '*')
                self.end_headers()
                self.wfile.write(audio_data)

            except Exception as e:
                traceback.print_exc()
                self.send_response(500)
                self.send_header('Content-Type', 'application/json')
                self.send_header('Access-Control-Allow-Origin', '*')
                self.end_headers()
                self.wfile.write(json.dumps({'error': str(e)}).encode())
        else:
            self.send_error(404)

    def do_GET(self):
        if self.path == '/health':
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Access-Control-Allow-Origin', '*')
            self.end_headers()
            self.wfile.write(json.dumps({
                'status': 'ok',
                'engines': ['edge_tts', 'gTTS'],
                'voice': DEFAULT_VOICE,
            }).encode())
        elif self.path == '/voices':
            try:
                import edge_tts
                voices = asyncio.run(edge_tts.list_voices())
                ko_voices = [v for v in voices if v['Locale'].startswith('ko')]
            except Exception:
                ko_voices = [{'ShortName': 'gTTS-ko', 'note': 'Google TTS fallback only'}]
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Access-Control-Allow-Origin', '*')
            self.end_headers()
            self.wfile.write(json.dumps(ko_voices).encode())
        else:
            self.send_error(404)

    def do_OPTIONS(self):
        """CORS preflight"""
        self.send_response(204)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'POST, GET, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        self.end_headers()

    def log_message(self, format, *args):
        print(f"[TTS Server] {args[0]}")


# ── 메인 ──────────────────────────────────────────────────────
if __name__ == '__main__':
    server = HTTPServer(('0.0.0.0', PORT), TTSHandler)
    print(f"🔊 JARVIS TTS Server (Hybrid) — port {PORT}")
    print(f"   1st: Edge TTS ({DEFAULT_VOICE})")
    print(f"   2nd: gTTS (Google Translate)")
    print(f"   Health: http://localhost:{PORT}/health")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n[TTS Server] 종료")
        server.server_close()
