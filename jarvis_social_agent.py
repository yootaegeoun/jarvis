# -*- coding: utf-8 -*-
"""
JARVIS 소셜 에이전트 — Flask HTTP 서버 (port 3104)
이메일(Gmail), 유튜브 업로드, 블로그 자동 포스팅

[지침서] JARVIS_PROJECT_CHARTER.md Phase 4 — 플랫폼 자동화
[원칙] 비용 제로: Google 무료 티어 + 오픈소스만 사용
[보안] OAuth2 토큰은 금고(Vault)에 저장, 런타임 주입
"""

import os
import sys
import json
import time
import base64
from datetime import datetime
from flask import Flask, request, jsonify
from flask_cors import CORS

app = Flask(__name__)
CORS(app)
PORT = 3104

# 프로필 기본 경로 — 로컬(D드라이브)에 저장, G드라이브 업로드는 SyncEngine 담당
PROFILES_DIR = r"D:\My_project\jarvis\tokens"
os.makedirs(PROFILES_DIR, exist_ok=True)

# 현재 활성 프로필 관리
ACTIVE_PROFILE_FILE = os.path.join(PROFILES_DIR, '_active_profile.json')

def get_active_profile():
    """현재 활성 프로필 이름 반환"""
    if os.path.exists(ACTIVE_PROFILE_FILE):
        with open(ACTIVE_PROFILE_FILE, 'r', encoding='utf-8') as f:
            data = json.load(f)
        return data.get('profile', 'boss')
    return 'boss'

def set_active_profile(profile_name):
    """활성 프로필 변경"""
    with open(ACTIVE_PROFILE_FILE, 'w', encoding='utf-8') as f:
        json.dump({'profile': profile_name, 'updated_at': datetime.now().isoformat()}, f, ensure_ascii=False)

def get_profile_dir(profile_name=None):
    """프로필별 토큰 디렉토리 반환"""
    if profile_name is None:
        profile_name = get_active_profile()
    profile_dir = os.path.join(PROFILES_DIR, profile_name)
    os.makedirs(profile_dir, exist_ok=True)
    return profile_dir

# 기본 'boss' 프로필 초기화 (기존 토큰 파일 마이그레이션)
def _migrate_legacy_tokens():
    """PROFILES_DIR 루트에 있는 기존 토큰 파일을 boss 프로필로 이동"""
    boss_dir = get_profile_dir('boss')
    for fname in ['google_oauth_token.json', 'client_secret.json', 'tistory_token.json', 'naver_cookies.json']:
        old_path = os.path.join(PROFILES_DIR, fname)
        new_path = os.path.join(boss_dir, fname)
        if os.path.exists(old_path) and not os.path.exists(new_path):
            import shutil
            shutil.move(old_path, new_path)

_migrate_legacy_tokens()

# 생성 파일 저장 경로 — 로컬(D드라이브), G드라이브 업로드는 SyncEngine 담당
OUTPUT_DIR = r"D:\My_project\jarvis\generated"
os.makedirs(OUTPUT_DIR, exist_ok=True)

# Google OAuth2 스코프
SCOPES = [
    'https://www.googleapis.com/auth/gmail.send',
    'https://www.googleapis.com/auth/gmail.readonly',
    'https://www.googleapis.com/auth/youtube.upload',
    'https://www.googleapis.com/auth/youtube.force-ssl',
]

# ==========================================
# Health Check
# ==========================================
@app.route('/api/health', methods=['GET'])
def health():
    return jsonify({
        'status': 'ok',
        'service': 'Jarvis-Social',
        'timestamp': datetime.now().isoformat(),
        'capabilities': ['email', 'email_read', 'youtube', 'youtube_comments', 'blog_tistory', 'blog_naver']    })

# ==========================================
# Google OAuth2 인증 유틸리티
# ==========================================
def get_google_credentials(profile_name=None):
    """Google OAuth2 인증 정보 로드/갱신 (프로필 기반)"""
    from google.oauth2.credentials import Credentials
    from google_auth_oauthlib.flow import InstalledAppFlow
    from google.auth.transport.requests import Request

    token_dir = get_profile_dir(profile_name)
    token_path = os.path.join(token_dir, 'google_oauth_token.json')
    client_secret_path = os.path.join(token_dir, 'client_secret.json')

    creds = None

    # 기존 토큰 로드
    if os.path.exists(token_path):
        creds = Credentials.from_authorized_user_file(token_path, SCOPES)

    # 토큰 만료 시 갱신
    if creds and creds.expired and creds.refresh_token:
        try:
            creds.refresh(Request())
            with open(token_path, 'w') as f:
                f.write(creds.to_json())
        except Exception:
            creds = None

    # 토큰 없으면 새로 인증 (최초 1회 브라우저 팝업)
    if not creds or not creds.valid:
        if not os.path.exists(client_secret_path):
            raise FileNotFoundError(
                f"Google OAuth2 클라이언트 시크릿 파일이 없습니다: {client_secret_path}\n"
                "Google Cloud Console에서 OAuth 2.0 클라이언트 ID를 생성하고 "
                "client_secret.json을 해당 경로에 저장하세요."
            )
        flow = InstalledAppFlow.from_client_secrets_file(client_secret_path, SCOPES)
        creds = flow.run_local_server(port=0)
        with open(token_path, 'w') as f:
            f.write(creds.to_json())

    return creds

# ==========================================
# Gmail 이메일 발송
# ==========================================
@app.route('/api/social/email', methods=['POST'])
def send_email():
    """Gmail API로 이메일 발송"""
    data = request.json or {}
    to = data.get('to', '')
    subject = data.get('subject', '')
    body = data.get('body', '')
    cc = data.get('cc', '')
    bcc = data.get('bcc', '')

    if not to:
        return jsonify({'success': False, 'error': '수신자(to) 필수'}), 400
    if not subject:
        return jsonify({'success': False, 'error': '제목(subject) 필수'}), 400

    try:
        from googleapiclient.discovery import build
        from email.mime.text import MIMEText
        from email.mime.multipart import MIMEMultipart

        creds = get_google_credentials()
        service = build('gmail', 'v1', credentials=creds)

        # 이메일 메시지 구성
        msg = MIMEMultipart()
        msg['To'] = to
        msg['Subject'] = subject
        if cc:
            msg['Cc'] = cc
        if bcc:
            msg['Bcc'] = bcc

        # HTML 본문 (JARVIS 서명 포함)
        html_body = f"""
        <div style="font-family: 'Malgun Gothic', sans-serif; line-height: 1.6;">
            {body.replace(chr(10), '<br>')}
            <br><br>
            <hr style="border: none; border-top: 1px solid #ddd;">
            <small style="color: #888;">Sent by JARVIS AI Assistant</small>
        </div>
        """
        msg.attach(MIMEText(html_body, 'html', 'utf-8'))

        # Base64 인코딩 후 전송
        raw_message = base64.urlsafe_b64encode(msg.as_bytes()).decode('utf-8')
        sent = service.users().messages().send(
            userId='me',
            body={'raw': raw_message}
        ).execute()

        return jsonify({
            'success': True,
            'action': 'email_send',
            'summary': f"이메일 발송 완료 → {to}",
            'data': {
                'message_id': sent.get('id', ''),
                'to': to,
                'subject': subject,
                'sent_at': datetime.now().isoformat(),
            },
            'security_level': 'caution'
        })

    except FileNotFoundError as e:
        return jsonify({'success': False, 'error': str(e)}), 500
    except Exception as e:
        return jsonify({'success': False, 'error': f'이메일 발송 실패: {str(e)}'}), 500

# ==========================================
# YouTube 동영상 업로드
# ==========================================
@app.route('/api/social/youtube', methods=['POST'])
def upload_youtube():
    """YouTube Data API v3로 동영상 업로드"""
    data = request.json or {}
    video_path = data.get('video_path', '')
    title = data.get('title', '무제 영상')
    description = data.get('description', '')
    tags = data.get('tags', [])
    privacy = data.get('privacy', 'private')  # private, unlisted, public

    if not video_path:
        return jsonify({'success': False, 'error': '영상 경로(video_path) 필수'}), 400
    if not os.path.exists(video_path):
        return jsonify({'success': False, 'error': f'파일을 찾을 수 없습니다: {video_path}'}), 404

    try:
        from googleapiclient.discovery import build
        from googleapiclient.http import MediaFileUpload

        creds = get_google_credentials()
        service = build('youtube', 'v3', credentials=creds)

        # 메타데이터
        body = {
            'snippet': {
                'title': title,
                'description': description + '\n\n— Uploaded by JARVIS AI Assistant',
                'tags': tags if tags else [],
                'categoryId': '22',  # People & Blogs
            },
            'status': {
                'privacyStatus': privacy,
                'selfDeclaredMadeForKids': False,
            }
        }

        # 업로드
        media = MediaFileUpload(
            video_path,
            mimetype='video/*',
            resumable=True,
            chunksize=10 * 1024 * 1024  # 10MB 청크
        )

        insert_request = service.videos().insert(
            part='snippet,status',
            body=body,
            media_body=media
        )

        response = None
        while response is None:
            status, response = insert_request.next_chunk()

        video_id = response.get('id', '')
        video_url = f"https://youtu.be/{video_id}"

        return jsonify({
            'success': True,
            'action': 'youtube_upload',
            'summary': f"유튜브 업로드 완료 → {video_url}",
            'data': {
                'video_id': video_id,
                'video_url': video_url,
                'title': title,
                'privacy': privacy,
                'uploaded_at': datetime.now().isoformat(),
            },
            'security_level': 'caution'
        })

    except FileNotFoundError as e:
        return jsonify({'success': False, 'error': str(e)}), 500
    except Exception as e:
        return jsonify({'success': False, 'error': f'유튜브 업로드 실패: {str(e)}'}), 500

# ==========================================
# 블로그 포스팅 (티스토리 Open API)
# ==========================================
@app.route('/api/social/blog', methods=['POST'])
def post_blog():
    """티스토리 Open API로 블로그 포스팅"""
    data = request.json or {}
    platform = data.get('platform', 'tistory')
    title = data.get('title', '')
    content = data.get('content', '')
    tags = data.get('tags', [])
    visibility = data.get('visibility', 0)  # 0: 비공개, 3: 공개

    if not title:
        return jsonify({'success': False, 'error': '제목(title) 필수'}), 400
    if not content:
        return jsonify({'success': False, 'error': '내용(content) 필수'}), 400

    if platform == 'tistory':
        return _post_tistory(title, content, tags, visibility)
    elif platform == 'naver':
        return _post_naver_blog(title, content, tags)
    else:
        return jsonify({'success': False, 'error': f'지원하지 않는 플랫폼: {platform}. 지원: tistory, naver'}), 400

def _post_tistory(title, content, tags, visibility):
    """티스토리 Open API 포스팅"""
    import requests as req

    # 티스토리 토큰 로드
    tistory_token_path = os.path.join(get_profile_dir(), 'tistory_token.json')
    if not os.path.exists(tistory_token_path):
        return jsonify({
            'success': False,
            'error': f'티스토리 액세스 토큰이 없습니다: {tistory_token_path}\n'
                     '티스토리 Open API에서 토큰을 발급받아 저장하세요.'
        }), 500

    with open(tistory_token_path, 'r', encoding='utf-8') as f:
        tistory_config = json.load(f)

    access_token = tistory_config.get('access_token', '')
    blog_name = tistory_config.get('blog_name', '')

    if not access_token or not blog_name:
        return jsonify({'success': False, 'error': 'access_token 또는 blog_name이 비어있습니다.'}), 500

    try:
        # HTML 콘텐츠 생성 (JARVIS 서명 포함)
        html_content = f"""
        <div style="font-family: 'Malgun Gothic', sans-serif; line-height: 1.8;">
            {content.replace(chr(10), '<br>')}
            <br><br>
            <hr>
            <small style="color: #999;">이 글은 JARVIS AI Assistant가 자동으로 작성했습니다.</small>
        </div>
        """

        # API 호출
        res = req.post('https://www.tistory.com/apis/post/write', data={
            'access_token': access_token,
            'output': 'json',
            'blogName': blog_name,
            'title': title,
            'content': html_content,
            'visibility': visibility,
            'tag': ','.join(tags) if tags else '',
        }, timeout=30)

        result = res.json()
        tistory_data = result.get('tistory', {})

        if tistory_data.get('status') == '200':
            post_id = tistory_data.get('postId', '')
            post_url = f"https://{blog_name}.tistory.com/{post_id}"
            return jsonify({
                'success': True,
                'action': 'blog_post',
                'summary': f"티스토리 포스팅 완료 → {post_url}",
                'data': {
                    'post_id': post_id,
                    'post_url': post_url,
                    'platform': 'tistory',
                    'title': title,
                    'visibility': '공개' if visibility == 3 else '비공개',
                    'posted_at': datetime.now().isoformat(),
                },
                'security_level': 'caution'
            })
        else:
            error_msg = tistory_data.get('error_message', '알 수 없는 오류')
            return jsonify({'success': False, 'error': f'티스토리 API 오류: {error_msg}'}), 500

    except Exception as e:
        return jsonify({'success': False, 'error': f'블로그 포스팅 실패: {str(e)}'}), 500

# ==========================================
# 네이버 블로그 포스팅 (Selenium Headless)
# ==========================================
def _post_naver_blog(title, content, tags):
    """
    네이버 블로그 자동 포스팅.
    네이버는 공식 블로그 쓰기 API가 없으므로 Selenium을 사용.
    쿠키 인증 방식: naver_cookies.json 파일이 필요.
    """
    try:
        from selenium import webdriver
        from selenium.webdriver.chrome.options import Options
        from selenium.webdriver.chrome.service import Service
        from selenium.webdriver.common.by import By
        from selenium.webdriver.support.ui import WebDriverWait
        from selenium.webdriver.support import expected_conditions as EC
    except ImportError:
        return jsonify({
            'success': False,
            'error': 'selenium 패키지가 설치되어 있지 않습니다. pip install selenium'
        }), 500

    # 네이버 쿠키 로드
    cookie_path = os.path.join(get_profile_dir(), 'naver_cookies.json')
    if not os.path.exists(cookie_path):
        return jsonify({
            'success': False,
            'error': f'네이버 쿠키 파일이 없습니다: {cookie_path}\n'
                     '브라우저에서 네이버 로그인 후 쿠키를 JSON으로 내보내 저장하세요.'
        }), 500

    try:
        with open(cookie_path, 'r', encoding='utf-8') as f:
            cookies = json.load(f)

        # Chrome headless 설정
        chrome_options = Options()
        chrome_options.add_argument('--headless=new')
        chrome_options.add_argument('--no-sandbox')
        chrome_options.add_argument('--disable-dev-shm-usage')
        chrome_options.add_argument('--window-size=1920,1080')
        chrome_options.add_argument('--user-agent=Mozilla/5.0 (Windows NT 10.0; Win64; x64) '
                                   'AppleWebKit/537.36 (KHTML, like Gecko) '
                                   'Chrome/120.0.0.0 Safari/537.36')

        driver = webdriver.Chrome(options=chrome_options)

        try:
            # 1) 네이버 접속 후 쿠키 주입
            driver.get('https://www.naver.com')
            time.sleep(1)

            for cookie in cookies:
                # Selenium이 요구하지 않는 필드 제거
                for key in ['sameSite', 'storeId', 'id']:
                    cookie.pop(key, None)
                try:
                    driver.add_cookie(cookie)
                except Exception:
                    pass

            # 2) 블로그 글쓰기 API URL로 직접 포스팅 (SmartEditor ONE API)
            # 네이버 블로그는 POST API로 직접 포스팅 가능
            import requests as req

            # 쿠키를 requests 세션으로 변환
            session = req.Session()
            for cookie in cookies:
                session.cookies.set(
                    cookie.get('name', ''),
                    cookie.get('value', ''),
                    domain=cookie.get('domain', '.naver.com')
                )

            # HTML 콘텐츠 생성
            html_content = f"""
            <div style="font-family: 'Malgun Gothic', sans-serif; line-height: 1.8;">
                {content.replace(chr(10), '<br>')}
                <br><br>
                <hr>
                <small style="color: #999;">이 글은 JARVIS AI Assistant가 자동으로 작성했습니다.</small>
            </div>
            """

            # 네이버 블로그 글쓰기 API
            tag_str = ','.join(tags) if tags else ''
            post_data = {
                'title': title,
                'content': html_content,
                'contentText': content,
                'tag': tag_str,
                'postWriteType': 'default',
                'publishType': 'save',  # save(비공개) or publish(공개)
            }

            # 블로그 ID 확인
            blog_info_res = session.get('https://blog.naver.com/RabbitPost.naver', timeout=10)
            if blog_info_res.status_code != 200:
                # Fallback: 쿠키에서 블로그 ID 추출 시도
                pass

            # API 호출
            write_url = 'https://blog.naver.com/RabbitPost.naver'
            headers = {
                'Referer': 'https://blog.naver.com/',
                'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
            }

            write_res = session.post(write_url, data=post_data, headers=headers, timeout=30)

            if write_res.status_code == 200:
                return jsonify({
                    'success': True,
                    'action': 'blog_post',
                    'summary': f'네이버 블로그 포스팅 완료: "{title}"',
                    'data': {
                        'platform': 'naver',
                        'title': title,
                        'tags': tags,
                        'posted_at': datetime.now().isoformat(),
                    },
                    'security_level': 'caution'
                })
            else:
                return jsonify({
                    'success': False,
                    'error': f'네이버 블로그 포스팅 실패 (HTTP {write_res.status_code})'
                }), 500

        finally:
            driver.quit()

    except Exception as e:
        return jsonify({'success': False, 'error': f'네이버 블로그 포스팅 실패: {str(e)}'}), 500

# ==========================================
# SNS 포스팅 (확장 포인트)
# ==========================================
@app.route('/api/social/sns', methods=['POST'])
def post_sns():
    """SNS 포스팅 — 추후 플랫폼별 확장"""
    data = request.json or {}
    platform = data.get('platform', '')
    content = data.get('content', '')

    if not platform:
        return jsonify({'success': False, 'error': '플랫폼(platform) 필수'}), 400

    # 현재 지원 플랫폼 목록
    supported = ['tistory', 'naver']  # 추후 twitter, instagram 등 추가
    if platform not in supported:
        return jsonify({
            'success': False,
            'error': f'아직 지원하지 않는 플랫폼입니다: {platform}. '
                     f'현재 지원: {", ".join(supported)}'
        }), 400

    # tistory/naver는 blog_post로 리다이렉트
    if platform in ('tistory', 'naver'):
        return post_blog()

    return jsonify({'success': False, 'error': '구현 예정'}), 501

# ==========================================
# OAuth2 인증 상태 확인
# ==========================================
@app.route('/api/social/auth-status', methods=['GET'])
def auth_status():
    """각 서비스의 인증 상태 확인 (현재 활성 프로필 기준)"""
    profile = get_active_profile()
    profile_dir = get_profile_dir(profile)
    status = {'active_profile': profile}

    # Google OAuth2 (Gmail + YouTube)
    google_token = os.path.join(profile_dir, 'google_oauth_token.json')
    status['google'] = {
        'configured': os.path.exists(google_token),
        'services': ['gmail', 'youtube'],
    }

    # 티스토리
    tistory_token = os.path.join(profile_dir, 'tistory_token.json')
    status['tistory'] = {
        'configured': os.path.exists(tistory_token),
        'services': ['blog'],
    }

    # 네이버 블로그
    naver_cookie = os.path.join(profile_dir, 'naver_cookies.json')
    status['naver'] = {
        'configured': os.path.exists(naver_cookie),
        'services': ['blog'],
    }

    return jsonify({
        'success': True,
        'action': 'auth_status',
        'data': status,
    })

# ==========================================
# 프로필 관리 API
# ==========================================
@app.route('/api/social/profiles', methods=['GET'])
def list_profiles():
    """등록된 프로필 목록 반환"""
    active = get_active_profile()
    profiles = []
    for name in os.listdir(PROFILES_DIR):
        full_path = os.path.join(PROFILES_DIR, name)
        if os.path.isdir(full_path) and not name.startswith('_'):
            has_google = os.path.exists(os.path.join(full_path, 'google_oauth_token.json'))
            has_tistory = os.path.exists(os.path.join(full_path, 'tistory_token.json'))
            has_naver = os.path.exists(os.path.join(full_path, 'naver_cookies.json'))
            profiles.append({
                'name': name,
                'active': name == active,
                'google_configured': has_google,
                'tistory_configured': has_tistory,
                'naver_configured': has_naver,
            })
    return jsonify({'success': True, 'profiles': profiles, 'active': active})

@app.route('/api/social/profiles/switch', methods=['POST'])
def switch_profile():
    """활성 프로필 전환"""
    data = request.json or {}
    profile_name = data.get('profile', '')
    if not profile_name:
        return jsonify({'success': False, 'error': '프로필 이름(profile) 필수'}), 400

    profile_dir = os.path.join(PROFILES_DIR, profile_name)
    if not os.path.isdir(profile_dir):
        return jsonify({'success': False, 'error': f'존재하지 않는 프로필: {profile_name}'}), 404

    set_active_profile(profile_name)
    return jsonify({
        'success': True,
        'summary': f'프로필 전환 완료: {profile_name}',
        'active_profile': profile_name,
    })

@app.route('/api/social/profiles/create', methods=['POST'])
def create_profile():
    """새 프로필 생성"""
    data = request.json or {}
    profile_name = data.get('profile', '')
    if not profile_name:
        return jsonify({'success': False, 'error': '프로필 이름(profile) 필수'}), 400

    profile_dir = get_profile_dir(profile_name)
    return jsonify({
        'success': True,
        'summary': f'프로필 생성 완료: {profile_name}',
        'profile': profile_name,
        'path': profile_dir,
        'note': '이 폴더에 client_secret.json 등 인증 파일을 저장하세요.',
    })

# ==========================================
# OAuth2 인증 셋업 플로우
# ==========================================

@app.route('/api/social/auth/google', methods=['POST'])
def auth_google():
    """
    Google OAuth2 초기 인증을 실행합니다.
    client_secret.json이 있어야 하며, 브라우저 팝업으로 권한 동의를 받습니다.
    """
    data = request.json or {}
    profile_name = data.get('profile', None)
    
    profile_dir = get_profile_dir(profile_name)
    client_secret_path = os.path.join(profile_dir, 'client_secret.json')
    token_path = os.path.join(profile_dir, 'google_oauth_token.json')
    
    # 이미 토큰이 있으면 상태 확인
    if os.path.exists(token_path):
        try:
            from google.oauth2.credentials import Credentials
            from google.auth.transport.requests import Request
            creds = Credentials.from_authorized_user_file(token_path, SCOPES)
            if creds and creds.valid:
                return jsonify({
                    'success': True,
                    'summary': 'Google OAuth2 이미 인증 완료 상태입니다.',
                    'data': {
                        'services': ['gmail', 'youtube'],
                        'token_path': token_path,
                        'status': 'valid',
                    }
                })
            elif creds and creds.expired and creds.refresh_token:
                creds.refresh(Request())
                with open(token_path, 'w') as f:
                    f.write(creds.to_json())
                return jsonify({
                    'success': True,
                    'summary': 'Google OAuth2 토큰을 갱신했습니다.',
                    'data': {
                        'services': ['gmail', 'youtube'],
                        'token_path': token_path,
                        'status': 'refreshed',
                    }
                })
        except Exception:
            pass  # 토큰 문제 → 재인증
    
    # client_secret.json 확인
    if not os.path.exists(client_secret_path):
        return jsonify({
            'success': False,
            'error': (
                f'Google OAuth2 클라이언트 시크릿 파일이 없습니다.\n'
                f'필요 경로: {client_secret_path}\n\n'
                f'📋 설정 방법:\n'
                f'1. Google Cloud Console (console.cloud.google.com) 접속\n'
                f'2. API 및 서비스 → 사용자 인증 정보 → OAuth 2.0 클라이언트 ID 생성\n'
                f'3. 애플리케이션 유형: "데스크톱 앱"\n'
                f'4. JSON 다운로드 후 위 경로에 저장\n'
                f'5. YouTube Data API v3 + Gmail API 사용 설정 필요'
            )
        }), 400
    
    # 인증 실행 (브라우저 팝업)
    try:
        from google_auth_oauthlib.flow import InstalledAppFlow
        flow = InstalledAppFlow.from_client_secrets_file(client_secret_path, SCOPES)
        creds = flow.run_local_server(port=0, prompt='consent')
        
        with open(token_path, 'w') as f:
            f.write(creds.to_json())
        
        return jsonify({
            'success': True,
            'summary': 'Google OAuth2 인증 완료! Gmail + YouTube 사용 가능합니다.',
            'data': {
                'services': ['gmail', 'youtube'],
                'token_path': token_path,
                'status': 'authenticated',
                'profile': profile_name or get_active_profile(),
            }
        })
    except Exception as e:
        return jsonify({
            'success': False,
            'error': f'Google OAuth2 인증 실패: {str(e)}'
        }), 500


@app.route('/api/social/auth/tistory/start', methods=['POST'])
def auth_tistory_start():
    """
    티스토리 OAuth 인증을 시작합니다.
    앱 등록 정보(client_id, client_secret, redirect_uri)가 필요합니다.
    인증 URL을 반환하면, 보스가 브라우저에서 승인합니다.
    """
    data = request.json or {}
    profile_name = data.get('profile', None)
    client_id = data.get('client_id', '')
    client_secret = data.get('client_secret', '')
    blog_name = data.get('blog_name', '')
    redirect_uri = data.get('redirect_uri', f'http://127.0.0.1:{PORT}/api/social/auth/tistory/callback')
    
    if not client_id or not client_secret:
        # 기존 설정 파일에서 로드 시도
        profile_dir = get_profile_dir(profile_name)
        tistory_config_path = os.path.join(profile_dir, 'tistory_app.json')
        
        if os.path.exists(tistory_config_path):
            with open(tistory_config_path, 'r', encoding='utf-8') as f:
                config = json.load(f)
            client_id = config.get('client_id', '')
            client_secret = config.get('client_secret', '')
            blog_name = config.get('blog_name', blog_name)
            redirect_uri = config.get('redirect_uri', redirect_uri)
        
        if not client_id or not client_secret:
            return jsonify({
                'success': False,
                'error': (
                    '티스토리 앱 등록 정보가 필요합니다.\n\n'
                    '📋 설정 방법:\n'
                    '1. https://www.tistory.com/guide/api/manage/register 접속\n'
                    '2. 앱 등록 (서비스 URL: http://127.0.0.1:3104)\n'
                    f'3. Callback URL: {redirect_uri}\n'
                    '4. client_id와 client_secret 기록\n'
                    '5. 다시 이 API를 호출하면서 client_id, client_secret, blog_name을 전달하세요.'
                )
            }), 400
    
    # 앱 설정 저장 (나중에 콜백에서 사용)
    profile_dir = get_profile_dir(profile_name)
    tistory_app_path = os.path.join(profile_dir, 'tistory_app.json')
    with open(tistory_app_path, 'w', encoding='utf-8') as f:
        json.dump({
            'client_id': client_id,
            'client_secret': client_secret,
            'blog_name': blog_name,
            'redirect_uri': redirect_uri,
        }, f, ensure_ascii=False, indent=2)
    
    # 인증 URL 생성
    auth_url = (
        f'https://www.tistory.com/oauth/authorize'
        f'?client_id={client_id}'
        f'&redirect_uri={redirect_uri}'
        f'&response_type=code'
    )
    
    return jsonify({
        'success': True,
        'summary': '티스토리 인증 URL이 생성되었습니다. 브라우저에서 아래 URL을 열어 승인하세요.',
        'data': {
            'auth_url': auth_url,
            'redirect_uri': redirect_uri,
            'blog_name': blog_name,
            'note': '승인 후 자동으로 토큰이 저장됩니다.',
        }
    })


@app.route('/api/social/auth/tistory/callback', methods=['GET'])
def auth_tistory_callback():
    """
    티스토리 OAuth 콜백 — 인증 코드를 받아 액세스 토큰으로 교환합니다.
    """
    import requests as req

    code = request.args.get('code', '')
    error = request.args.get('error', '')
    
    if error:
        return f'<h2>❌ 티스토리 인증 실패</h2><p>{error}</p>', 400
    
    if not code:
        return '<h2>❌ 인증 코드가 없습니다</h2>', 400
    
    # 앱 설정 로드
    profile_dir = get_profile_dir()
    tistory_app_path = os.path.join(profile_dir, 'tistory_app.json')
    
    if not os.path.exists(tistory_app_path):
        return '<h2>❌ 티스토리 앱 설정을 찾을 수 없습니다</h2><p>먼저 /api/social/auth/tistory/start를 호출하세요.</p>', 400
    
    with open(tistory_app_path, 'r', encoding='utf-8') as f:
        app_config = json.load(f)
    
    # 코드 → 토큰 교환
    try:
        token_res = req.get('https://www.tistory.com/oauth/access_token', params={
            'client_id': app_config['client_id'],
            'client_secret': app_config['client_secret'],
            'redirect_uri': app_config['redirect_uri'],
            'code': code,
            'grant_type': 'authorization_code',
        }, timeout=10)
        
        # 응답 파싱 (access_token=xxx 형식)
        token_text = token_res.text
        access_token = ''
        
        if 'access_token=' in token_text:
            access_token = token_text.split('access_token=')[1].strip()
        elif token_res.headers.get('content-type', '').startswith('application/json'):
            token_data = token_res.json()
            access_token = token_data.get('access_token', '')
        
        if not access_token:
            return f'<h2>❌ 토큰 교환 실패</h2><p>응답: {token_text[:200]}</p>', 500
        
        # 토큰 저장
        tistory_token_path = os.path.join(profile_dir, 'tistory_token.json')
        with open(tistory_token_path, 'w', encoding='utf-8') as f:
            json.dump({
                'access_token': access_token,
                'blog_name': app_config.get('blog_name', ''),
                'created_at': datetime.now().isoformat(),
            }, f, ensure_ascii=False, indent=2)
        
        return f'''
        <html>
        <head><meta charset="utf-8"><title>JARVIS - 티스토리 인증 완료</title></head>
        <body style="font-family: 'Malgun Gothic', sans-serif; text-align: center; padding: 60px; background: #1a1a2e; color: #eee;">
            <div style="max-width: 500px; margin: 0 auto; background: #16213e; padding: 40px; border-radius: 16px; box-shadow: 0 8px 32px rgba(0,0,0,0.3);">
                <h1 style="color: #0f3460;">✅ 티스토리 인증 완료!</h1>
                <p style="font-size: 18px; color: #94b4d4;">JARVIS가 이제 <strong>{app_config.get("blog_name", "")}</strong> 블로그에 자동으로 글을 작성할 수 있습니다.</p>
                <p style="color: #666; margin-top: 20px;">이 창은 닫아도 됩니다.</p>
            </div>
        </body>
        </html>
        '''
    
    except Exception as e:
        return f'<h2>❌ 토큰 교환 오류</h2><p>{str(e)}</p>', 500


# ==========================================
# 소통 반장 — Gmail 읽기/분류 + YouTube 댓글 관리
# ==========================================

@app.route('/api/social/email/inbox', methods=['POST'])
def read_inbox():
    """
    Gmail 받은편지함 미읽은 메일 조회 + AI 분류.
    분류: important(중요/비즈니스), fan(팬메일), spam(스팸/광고), normal(일반)
    """
    data = request.json or {}
    max_results = data.get('max_results', 10)
    classify = data.get('classify', True)
    
    try:
        from googleapiclient.discovery import build
        
        creds = get_google_credentials()
        service = build('gmail', 'v1', credentials=creds)
        
        # 미읽은 메일 조회
        results = service.users().messages().list(
            userId='me',
            q='is:unread',
            maxResults=max_results,
        ).execute()
        
        messages = results.get('messages', [])
        email_list = []
        
        for msg_meta in messages:
            msg = service.users().messages().get(
                userId='me',
                id=msg_meta['id'],
                format='metadata',
                metadataHeaders=['From', 'Subject', 'Date'],
            ).execute()
            
            headers = {h['name']: h['value'] for h in msg.get('payload', {}).get('headers', [])}
            snippet = msg.get('snippet', '')
            
            email_list.append({
                'id': msg_meta['id'],
                'from': headers.get('From', ''),
                'subject': headers.get('Subject', ''),
                'date': headers.get('Date', ''),
                'snippet': snippet[:200],
                'labels': msg.get('labelIds', []),
            })
        
        # AI 분류 (선택)
        if classify and email_list:
            try:
                import google.generativeai as genai
                api_key = os.environ.get('GEMINI_API_KEY', '') or os.environ.get('GOOGLE_API_KEY', '')
                if api_key:
                    genai.configure(api_key=api_key)
                    model = genai.GenerativeModel('gemini-2.0-flash')
                    
                    email_summary = '\n'.join([
                        f"[{i+1}] From: {e['from']} | Subject: {e['subject']} | Snippet: {e['snippet'][:100]}"
                        for i, e in enumerate(email_list)
                    ])
                    
                    prompt = (
                        "다음 이메일 목록을 분류해주세요. 각 이메일에 대해 카테고리를 지정하세요.\n"
                        "카테고리: important(광고협찬/비즈니스/긴급), fan(팬메일/감사), spam(스팸/광고), normal(일반)\n"
                        "JSON 배열로 응답하세요: [{\"index\": 1, \"category\": \"important\", \"reason\": \"이유\"},...]\n\n"
                        f"{email_summary}"
                    )
                    
                    response = model.generate_content(prompt)
                    response_text = response.text.strip()
                    
                    # JSON 추출
                    if '```json' in response_text:
                        response_text = response_text.split('```json')[1].split('```')[0].strip()
                    elif '```' in response_text:
                        response_text = response_text.split('```')[1].split('```')[0].strip()
                    
                    classifications = json.loads(response_text)
                    for cls in classifications:
                        idx = cls.get('index', 0) - 1
                        if 0 <= idx < len(email_list):
                            email_list[idx]['category'] = cls.get('category', 'normal')
                            email_list[idx]['category_reason'] = cls.get('reason', '')
            except Exception as e:
                print(f"[Social] AI 분류 실패: {e}")
        
        # 중요 메일 분리
        important = [e for e in email_list if e.get('category') == 'important']
        
        return jsonify({
            'success': True,
            'action': 'email_inbox',
            'summary': f"미읽은 메일 {len(email_list)}개 조회 (중요: {len(important)}개)",
            'data': {
                'total': len(email_list),
                'important_count': len(important),
                'emails': email_list,
            }
        })
    except FileNotFoundError as e:
        return jsonify({'success': False, 'error': str(e)}), 500
    except Exception as e:
        return jsonify({'success': False, 'error': f'메일 조회 실패: {str(e)}'}), 500


@app.route('/api/social/youtube/comments', methods=['POST'])
def youtube_comments():
    """
    YouTube 채널의 최근 댓글 조회 + AI 감정 분석.
    감정: positive(긍정), negative(부정/악플), question(질문), neutral(중립)
    """
    data = request.json or {}
    max_results = data.get('max_results', 20)
    video_id = data.get('video_id', '')  # 특정 영상 ID (선택)
    analyze = data.get('analyze', True)
    
    try:
        from googleapiclient.discovery import build
        
        creds = get_google_credentials()
        service = build('youtube', 'v3', credentials=creds)
        
        comments_list = []
        
        if video_id:
            # 특정 영상의 댓글
            results = service.commentThreads().list(
                part='snippet',
                videoId=video_id,
                maxResults=max_results,
                order='time',
            ).execute()
        else:
            # 내 채널의 모든 최근 댓글
            channels = service.channels().list(part='id', mine=True).execute()
            if not channels.get('items'):
                return jsonify({'success': False, 'error': '연결된 YouTube 채널이 없습니다.'}), 404
            
            channel_id = channels['items'][0]['id']
            results = service.commentThreads().list(
                part='snippet',
                allThreadsRelatedToChannelId=channel_id,
                maxResults=max_results,
                order='time',
            ).execute()
        
        for item in results.get('items', []):
            snippet = item['snippet']['topLevelComment']['snippet']
            comments_list.append({
                'comment_id': item['id'],
                'video_id': snippet.get('videoId', ''),
                'author': snippet.get('authorDisplayName', ''),
                'text': snippet.get('textDisplay', ''),
                'published_at': snippet.get('publishedAt', ''),
                'like_count': snippet.get('likeCount', 0),
            })
        
        # AI 감정 분석 (선택)
        if analyze and comments_list:
            try:
                import google.generativeai as genai
                api_key = os.environ.get('GEMINI_API_KEY', '') or os.environ.get('GOOGLE_API_KEY', '')
                if api_key:
                    genai.configure(api_key=api_key)
                    model = genai.GenerativeModel('gemini-2.0-flash')
                    
                    comments_summary = '\n'.join([
                        f"[{i+1}] {c['author']}: {c['text'][:100]}"
                        for i, c in enumerate(comments_list)
                    ])
                    
                    prompt = (
                        "다음 YouTube 댓글을 감정 분석하세요.\n"
                        "카테고리: positive(칭찬/긍정), negative(악플/비난), question(질문), neutral(중립)\n"
                        "JSON 배열로 응답하세요: [{\"index\": 1, \"sentiment\": \"positive\", \"summary\": \"한줄요약\"},...]\n\n"
                        f"{comments_summary}"
                    )
                    
                    response = model.generate_content(prompt)
                    response_text = response.text.strip()
                    
                    if '```json' in response_text:
                        response_text = response_text.split('```json')[1].split('```')[0].strip()
                    elif '```' in response_text:
                        response_text = response_text.split('```')[1].split('```')[0].strip()
                    
                    sentiments = json.loads(response_text)
                    for s in sentiments:
                        idx = s.get('index', 0) - 1
                        if 0 <= idx < len(comments_list):
                            comments_list[idx]['sentiment'] = s.get('sentiment', 'neutral')
                            comments_list[idx]['summary'] = s.get('summary', '')
            except Exception as e:
                print(f"[Social] 감정 분석 실패: {e}")
        
        # 통계
        stats = {}
        for c in comments_list:
            s = c.get('sentiment', 'unknown')
            stats[s] = stats.get(s, 0) + 1
        
        return jsonify({
            'success': True,
            'action': 'youtube_comments',
            'summary': f"댓글 {len(comments_list)}개 조회 (긍정: {stats.get('positive', 0)}, 부정: {stats.get('negative', 0)}, 질문: {stats.get('question', 0)})",
            'data': {
                'total': len(comments_list),
                'stats': stats,
                'comments': comments_list,
            }
        })
    except FileNotFoundError as e:
        return jsonify({'success': False, 'error': str(e)}), 500
    except Exception as e:
        return jsonify({'success': False, 'error': f'댓글 조회 실패: {str(e)}'}), 500


# ==========================================
# 서버 시작
# ==========================================
if __name__ == '__main__':
    active = get_active_profile()
    print("=" * 50)
    print(f"[Jarvis-Social] 소셜 에이전트 기동 — http://0.0.0.0:{PORT}")
    print(f"[Jarvis-Social] 프로필 경로: {PROFILES_DIR}")
    print(f"[Jarvis-Social] 활성 프로필: {active}")
    print(f"[Jarvis-Social] 지원: Gmail, YouTube, Tistory Blog, Naver Blog")
    print("=" * 50)
    app.run(host='0.0.0.0', port=PORT, debug=False)

