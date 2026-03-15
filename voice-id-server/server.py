"""
JARVIS 화자 인식 서버 — 포트 3107
librosa MFCC + 코사인 유사도 기반 다중 사용자 음성 검증

SpeechBrain/resemblyzer가 Python 3.14에서 호환 불가하여
순수 librosa + numpy로 화자 인식 구현

데이터 구조:
  G:/내 드라이브/My_project/jarvis/data/voiceprint/
  ├── 보스/
  │   ├── embedding.npy
  │   └── samples/
  ...

API:
  POST /enroll     — 사용자 음성 등록 { user, samples[] }
  POST /verify     — 음성 검증 { audio } → { user, similarity }
  POST /learn      — 추가 학습 { user, audio }
  GET  /status     — 등록 상태 (전체 사용자 목록)
  GET  /health     — 서버 상태
  POST /threshold  — 임계값 조정
"""

import os
import io
import time
import base64
import numpy as np
import librosa
from flask import Flask, request, jsonify
from flask_cors import CORS

app = Flask(__name__)
CORS(app)

# 데이터 저장 경로 (G: 드라이브)
DATA_ROOT = r"G:\내 드라이브\My_project\jarvis\data\voiceprint"

# 인식 임계값 (MFCC 코사인 유사도)
SIMILARITY_THRESHOLD = 0.85

# MFCC 설정
N_MFCC = 40          # MFCC 계수 개수 (높을수록 정밀)
SR = 16000            # 샘플링 레이트


def extract_embedding(audio_bytes: bytes) -> np.ndarray:
    """오디오 바이트에서 화자 임베딩(MFCC 평균 벡터) 추출"""
    # 바이트를 numpy 오디오로 변환
    audio_io = io.BytesIO(audio_bytes)
    y, sr = librosa.load(audio_io, sr=SR, mono=True)
    
    # 무음 제거
    y_trimmed, _ = librosa.effects.trim(y, top_db=30)
    if len(y_trimmed) < SR * 0.3:  # 0.3초 미만이면 원본 사용
        y_trimmed = y
    
    # MFCC 추출 + 델타 (1차 미분) → 총 80차원
    mfcc = librosa.feature.mfcc(y=y_trimmed, sr=sr, n_mfcc=N_MFCC)
    delta = librosa.feature.delta(mfcc)
    
    # 시간축 평균 → 고정 크기 벡터 (80,)
    features = np.concatenate([
        np.mean(mfcc, axis=1),
        np.mean(delta, axis=1),
    ])
    
    # L2 정규화
    norm = np.linalg.norm(features)
    if norm > 0:
        features = features / norm
    
    return features


def cosine_similarity(a: np.ndarray, b: np.ndarray) -> float:
    """코사인 유사도 계산"""
    return float(np.dot(a, b) / (np.linalg.norm(a) * np.linalg.norm(b) + 1e-8))


def user_dir(user: str) -> str:
    return os.path.join(DATA_ROOT, user)

def user_embedding_path(user: str) -> str:
    return os.path.join(user_dir(user), "embedding.npy")

def user_samples_dir(user: str) -> str:
    return os.path.join(user_dir(user), "samples")


def get_all_users():
    """등록된 모든 사용자 목록"""
    users = []
    if os.path.exists(DATA_ROOT):
        for name in os.listdir(DATA_ROOT):
            udir = os.path.join(DATA_ROOT, name)
            emb_path = os.path.join(udir, "embedding.npy")
            if os.path.isdir(udir) and not name.startswith("_") and os.path.exists(emb_path):
                samples_dir = os.path.join(udir, "samples")
                sample_count = len([f for f in os.listdir(samples_dir) if f.endswith(".wav")]) if os.path.exists(samples_dir) else 0
                users.append({"name": name, "sample_count": sample_count})
    return users


# ==========================================
# API Endpoints
# ==========================================

@app.route("/health", methods=["GET"])
def health():
    users = get_all_users()
    return jsonify({
        "status": "ok",
        "engine": "librosa-mfcc",
        "enrolled": len(users) > 0,
        "users": users,
    })


@app.route("/status", methods=["GET"])
def status():
    users = get_all_users()
    return jsonify({
        "enrolled": len(users) > 0,
        "users": users,
        "threshold": SIMILARITY_THRESHOLD,
    })


@app.route("/enroll", methods=["POST"])
def enroll():
    """사용자 음성 등록 — base64 WAV 샘플"""
    data = request.get_json()
    user = data.get("user", "보스")
    samples = data.get("samples", [])

    if len(samples) < 1:
        return jsonify({"error": "최소 1개 이상의 음성 샘플이 필요합니다."}), 400

    samples_path = user_samples_dir(user)
    os.makedirs(samples_path, exist_ok=True)

    embeddings = []
    for i, sample_b64 in enumerate(samples):
        audio_bytes = base64.b64decode(sample_b64)
        wav_path = os.path.join(samples_path, f"sample_{i}.wav")
        with open(wav_path, "wb") as f:
            f.write(audio_bytes)
        
        try:
            emb = extract_embedding(audio_bytes)
            embeddings.append(emb)
            print(f"[VoiceID] {user} 샘플 {i+1}/{len(samples)} 완료")
        except Exception as e:
            print(f"[VoiceID] {user} 샘플 {i} 실패: {e}")

    if len(embeddings) == 0:
        return jsonify({"error": "유효한 음성 샘플이 없습니다."}), 400

    # 평균 임베딩 저장
    embedding = np.mean(embeddings, axis=0)
    embedding = embedding / (np.linalg.norm(embedding) + 1e-8)  # 재정규화
    np.save(user_embedding_path(user), embedding)

    print(f"[VoiceID] ✅ {user} voiceprint 저장 완료 ({len(embeddings)}개)")
    return jsonify({
        "success": True,
        "user": user,
        "samples_processed": len(embeddings),
        "message": f"{user} 음성 등록 완료 ({len(embeddings)}개 샘플)",
    })


@app.route("/verify", methods=["POST"])
def verify():
    """음성 검증 — base64 WAV로 등록된 사용자와 비교"""
    data = request.get_json()
    audio_b64 = data.get("audio", "")

    if not audio_b64:
        return jsonify({"error": "오디오 데이터 없음", "user": None}), 400

    users = get_all_users()
    if not users:
        # 등록된 사용자 없으면 모든 음성 허용 (초기 상태)
        return jsonify({
            "user": "unknown",
            "similarity": 0,
            "threshold": SIMILARITY_THRESHOLD,
            "recognized": True,
            "message": "등록된 사용자 없음 — 모든 음성 허용",
        })

    try:
        audio_bytes = base64.b64decode(audio_b64)
        input_embedding = extract_embedding(audio_bytes)

        best_user = None
        best_similarity = -1

        for u in users:
            emb = np.load(user_embedding_path(u["name"]))
            sim = cosine_similarity(input_embedding, emb)
            print(f"[VoiceID] {u['name']}: {sim:.4f}")
            if sim > best_similarity:
                best_similarity = sim
                best_user = u["name"]

        recognized = best_similarity >= SIMILARITY_THRESHOLD

        print(f"[VoiceID] 결과: {best_user} ({best_similarity:.4f}) | {'✅' if recognized else '❌'}")

        return jsonify({
            "user": best_user if recognized else None,
            "similarity": round(best_similarity, 4),
            "threshold": SIMILARITY_THRESHOLD,
            "recognized": recognized,
        })

    except Exception as e:
        print(f"[VoiceID] 검증 실패: {e}")
        return jsonify({"user": None, "error": str(e)}), 500


@app.route("/learn", methods=["POST"])
def learn():
    """추가 학습 — 확인된 사용자 음성으로 voiceprint 강화"""
    data = request.get_json()
    user = data.get("user", "보스")
    audio_b64 = data.get("audio", "")

    if not os.path.exists(user_embedding_path(user)):
        return jsonify({"error": f"{user} 초기 등록이 필요합니다."}), 400

    if not audio_b64:
        return jsonify({"error": "오디오 데이터 없음"}), 400

    samples_path = user_samples_dir(user)
    os.makedirs(samples_path, exist_ok=True)

    try:
        audio_bytes = base64.b64decode(audio_b64)
        sample_path = os.path.join(samples_path, f"learn_{int(time.time())}.wav")
        with open(sample_path, "wb") as f:
            f.write(audio_bytes)

        new_emb = extract_embedding(audio_bytes)
        old_emb = np.load(user_embedding_path(user))

        # 가중 평균: 기존 85% + 신규 15%
        updated = old_emb * 0.85 + new_emb * 0.15
        updated = updated / (np.linalg.norm(updated) + 1e-8)
        np.save(user_embedding_path(user), updated)

        sample_count = len([f for f in os.listdir(samples_path) if f.endswith(".wav")])
        print(f"[VoiceID] 📚 {user} 추가 학습 — 총 {sample_count}개")

        return jsonify({"success": True, "user": user, "sample_count": sample_count})

    except Exception as e:
        print(f"[VoiceID] 추가 학습 실패: {e}")
        return jsonify({"error": str(e)}), 500


@app.route("/threshold", methods=["POST"])
def set_threshold():
    global SIMILARITY_THRESHOLD
    data = request.get_json()
    SIMILARITY_THRESHOLD = data.get("threshold", 0.85)
    return jsonify({"threshold": SIMILARITY_THRESHOLD})


if __name__ == "__main__":
    os.makedirs(DATA_ROOT, exist_ok=True)
    users = get_all_users()
    PORT = 3107
    print(f"[VoiceID] 🎤 JARVIS 화자 인식 서버 — 포트 {PORT}")
    print(f"[VoiceID] 엔진: librosa MFCC (40차 + 델타)")
    print(f"[VoiceID] 저장: {DATA_ROOT}")
    print(f"[VoiceID] 등록 사용자: {[u['name'] for u in users] if users else '없음'}")
    print(f"[VoiceID] 임계값: {SIMILARITY_THRESHOLD}")
    app.run(host="0.0.0.0", port=PORT, debug=False)
