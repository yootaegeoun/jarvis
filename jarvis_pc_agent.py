# -*- coding: utf-8 -*-
"""
JARVIS PC 제어 에이전트 — Flask HTTP 서버 (port 3102)
파일 관리, 시스템 정보, 앱 제어, 시스템 정리

[지침서] JARVIS_PROJECT_CHARTER.md Phase 1 — 기초 체력
"""

import os
import sys
import glob
import shutil
import hashlib
import subprocess
import time
import json
import requests
from datetime import datetime, timedelta
from flask import Flask, request, jsonify
from flask_cors import CORS
import psutil

app = Flask(__name__)
CORS(app)
PORT = 3102

# ==========================================
# 절대 보호 경로 (헌법 준수)
# ==========================================
PROTECTED_PATHS = [
    "ANTI_AGENT_CHARTER.md",
    "IP_Fortress.env",
    "learned_lessons.md",
    os.path.normpath(r"C:\Windows"),
    os.path.normpath(r"C:\Program Files"),
    os.path.normpath(r"C:\Program Files (x86)"),
]

def is_protected(path: str) -> bool:
    """보호 경로 접근 여부 확인"""
    norm = os.path.normpath(os.path.abspath(path))
    for p in PROTECTED_PATHS:
        if p in norm or norm.startswith(p):
            return True
    return False

# ==========================================
# Health Check
# ==========================================
@app.route('/api/health', methods=['GET'])
def health():
    return jsonify({
        'status': 'ok',
        'service': 'Jarvis-PC',
        'timestamp': datetime.now().isoformat()
    })

# ==========================================
# 파일 검색
# ==========================================
@app.route('/api/file/search', methods=['POST'])
def file_search():
    data = request.json or {}
    query = data.get('query', '*')
    search_path = data.get('path', os.path.expanduser('~'))
    extension = data.get('extension', '')
    max_results = data.get('max_results', 50)

    if is_protected(search_path):
        return jsonify({'success': False, 'error': '보호된 경로에는 접근할 수 없습니다.'}), 403

    results = []
    pattern = f"**/*{query}*"
    if extension:
        pattern = f"**/*{query}*.{extension}"

    try:
        for match in glob.iglob(os.path.join(search_path, pattern), recursive=True):
            if len(results) >= max_results:
                break
            try:
                stat = os.stat(match)
                results.append({
                    'name': os.path.basename(match),
                    'path': match,
                    'size': _format_size(stat.st_size),
                    'size_bytes': stat.st_size,
                    'modified': datetime.fromtimestamp(stat.st_mtime).strftime('%Y-%m-%d %H:%M'),
                    'is_dir': os.path.isdir(match)
                })
            except (PermissionError, OSError):
                continue
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

    return jsonify({
        'success': True,
        'action': 'file_search',
        'summary': f"{len(results)}개 결과를 찾았습니다.",
        'data': {'files': results, 'count': len(results)},
        'security_level': 'safe'
    })

# ==========================================
# 파일 Base64 변환 (로컬 이미지 분석용)
# ==========================================
import base64
import mimetypes

@app.route('/api/file/read_base64', methods=['POST'])
def file_read_base64():
    data = request.json or {}
    filepath = data.get('path', '')
    
    if not filepath or not os.path.exists(filepath):
        return jsonify({'success': False, 'error': f'파일을 찾을 수 없습니다: {filepath}'}), 404
        
    if is_protected(filepath):
        return jsonify({'success': False, 'error': '보호된 경로의 파일은 읽을 수 없습니다.'}), 403
        
    try:
        mime_type, _ = mimetypes.guess_type(filepath)
        if not mime_type:
            mime_type = 'application/octet-stream'
            
        with open(filepath, "rb") as image_file:
            encoded_string = base64.b64encode(image_file.read()).decode('utf-8')
            
        return jsonify({
            'success': True,
            'action': 'file_read_base64',
            'summary': f"{os.path.basename(filepath)} 파일을 성공적으로 읽었습니다.",
            'data': {
                'base64': encoded_string,
                'mime_type': mime_type,
                'path': filepath
            },
            'security_level': 'safe'
        })
    except Exception as e:
        return jsonify({'success': False, 'error': f'파일 읽기 실패: {str(e)}'}), 500

# ==========================================
# 파일 관리 (이동/복사/삭제/이름변경/폴더생성)
# ==========================================
@app.route('/api/file/manage', methods=['POST'])
def file_manage():
    data = request.json or {}
    action = data.get('action')  # move, copy, delete, rename, create_folder
    source = data.get('source', '')
    destination = data.get('destination', '')

    if not action or not source:
        return jsonify({'success': False, 'error': 'action, source 필수'}), 400

    if is_protected(source) or (destination and is_protected(destination)):
        return jsonify({'success': False, 'error': '보호된 경로에는 접근할 수 없습니다.'}), 403

    try:
        if action == 'move':
            shutil.move(source, destination)
            summary = f"'{os.path.basename(source)}'를 '{destination}'으로 이동했습니다."
        elif action == 'copy':
            if os.path.isdir(source):
                shutil.copytree(source, destination)
            else:
                shutil.copy2(source, destination)
            summary = f"'{os.path.basename(source)}'를 복사했습니다."
        elif action == 'delete':
            if os.path.isdir(source):
                shutil.rmtree(source)
            else:
                os.remove(source)
            summary = f"'{os.path.basename(source)}'를 삭제했습니다."
        elif action == 'rename':
            os.rename(source, destination)
            summary = f"'{os.path.basename(source)}'를 '{os.path.basename(destination)}'로 변경했습니다."
        elif action == 'create_folder':
            os.makedirs(source, exist_ok=True)
            summary = f"'{source}' 폴더를 생성했습니다."
        else:
            return jsonify({'success': False, 'error': f'알 수 없는 액션: {action}'}), 400

        sec = 'warning' if action == 'delete' else 'caution'
        return jsonify({'success': True, 'action': f'file_{action}', 'summary': summary, 'security_level': sec})

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

# ==========================================
# 폴더 자동 정리
# ==========================================
@app.route('/api/file/organize', methods=['POST'])
def file_organize():
    data = request.json or {}
    target_path = data.get('target_path', '')
    strategy = data.get('strategy', 'by_extension')
    days_old = data.get('days_old', 7)
    dry_run = data.get('dry_run', True)  # 기본 미리보기

    if not target_path or not os.path.isdir(target_path):
        return jsonify({'success': False, 'error': '유효한 폴더 경로가 필요합니다.'}), 400

    if is_protected(target_path):
        return jsonify({'success': False, 'error': '보호된 경로에는 접근할 수 없습니다.'}), 403

    results = {'moved': [], 'old_files': [], 'duplicates': []}

    try:
        if strategy == 'by_extension':
            # 확장자별 분류
            ext_map = {
                '문서': ['pdf', 'doc', 'docx', 'hwp', 'txt', 'xlsx', 'xls', 'pptx', 'ppt', 'csv'],
                '이미지': ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg'],
                '동영상': ['mp4', 'avi', 'mkv', 'mov', 'wmv', 'webm'],
                '음악': ['mp3', 'wav', 'flac', 'aac', 'ogg'],
                '압축': ['zip', 'rar', '7z', 'tar', 'gz'],
                '설치파일': ['exe', 'msi', 'dmg'],
            }
            for fname in os.listdir(target_path):
                fpath = os.path.join(target_path, fname)
                if os.path.isdir(fpath):
                    continue
                ext = fname.rsplit('.', 1)[-1].lower() if '.' in fname else ''
                category = '기타'
                for cat, exts in ext_map.items():
                    if ext in exts:
                        category = cat
                        break
                dest_dir = os.path.join(target_path, category)
                results['moved'].append({
                    'file': fname, 'from': target_path,
                    'to': dest_dir, 'category': category
                })
                if not dry_run:
                    os.makedirs(dest_dir, exist_ok=True)
                    shutil.move(fpath, os.path.join(dest_dir, fname))

        elif strategy == 'find_old':
            cutoff = datetime.now() - timedelta(days=days_old)
            for fname in os.listdir(target_path):
                fpath = os.path.join(target_path, fname)
                if os.path.isdir(fpath):
                    continue
                mtime = datetime.fromtimestamp(os.path.getmtime(fpath))
                if mtime < cutoff:
                    results['old_files'].append({
                        'file': fname, 'path': fpath,
                        'size': _format_size(os.path.getsize(fpath)),
                        'modified': mtime.strftime('%Y-%m-%d')
                    })

        elif strategy == 'find_duplicates':
            hash_map = {}
            for fname in os.listdir(target_path):
                fpath = os.path.join(target_path, fname)
                if os.path.isdir(fpath):
                    continue
                h = _file_hash(fpath)
                if h in hash_map:
                    results['duplicates'].append({
                        'original': hash_map[h], 'duplicate': fpath
                    })
                else:
                    hash_map[h] = fpath

        total = len(results['moved']) + len(results['old_files']) + len(results['duplicates'])
        mode = '미리보기' if dry_run else '실행 완료'
        return jsonify({
            'success': True,
            'action': f'file_organize_{strategy}',
            'summary': f"[{mode}] {total}개 항목 처리.",
            'data': results,
            'dry_run': dry_run,
            'security_level': 'caution'
        })

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

# ==========================================
# 시스템 정보
# ==========================================
@app.route('/api/system/info', methods=['GET'])
def system_info():
    category = request.args.get('category', 'all')
    info = {}

    try:
        if category in ('cpu', 'all'):
            info['cpu'] = {
                'percent': psutil.cpu_percent(interval=1),
                'count': psutil.cpu_count(),
                'count_logical': psutil.cpu_count(logical=True),
                'freq': f"{psutil.cpu_freq().current:.0f}MHz" if psutil.cpu_freq() else 'N/A'
            }

        if category in ('memory', 'all'):
            mem = psutil.virtual_memory()
            info['memory'] = {
                'total': _format_size(mem.total),
                'used': _format_size(mem.used),
                'available': _format_size(mem.available),
                'percent': mem.percent
            }

        if category in ('disk', 'all'):
            disks = []
            for part in psutil.disk_partitions():
                try:
                    usage = psutil.disk_usage(part.mountpoint)
                    disks.append({
                        'device': part.device,
                        'mountpoint': part.mountpoint,
                        'total': _format_size(usage.total),
                        'used': _format_size(usage.used),
                        'free': _format_size(usage.free),
                        'percent': usage.percent
                    })
                except PermissionError:
                    continue
            info['disk'] = disks

        if category in ('network', 'all'):
            net = psutil.net_io_counters()
            info['network'] = {
                'bytes_sent': _format_size(net.bytes_sent),
                'bytes_recv': _format_size(net.bytes_recv)
            }

        if category == 'processes':
            procs = []
            for p in psutil.process_iter(['pid', 'name', 'cpu_percent', 'memory_info']):
                try:
                    pi = p.info
                    mem_mb = pi['memory_info'].rss / (1024 * 1024) if pi['memory_info'] else 0
                    if mem_mb > 10:  # 10MB 이상만
                        procs.append({
                            'pid': pi['pid'],
                            'name': pi['name'],
                            'cpu': pi['cpu_percent'],
                            'memory_mb': round(mem_mb, 1)
                        })
                except (psutil.NoSuchProcess, psutil.AccessDenied):
                    continue
            procs.sort(key=lambda x: x['memory_mb'], reverse=True)
            info['processes'] = procs[:30]

        return jsonify({
            'success': True,
            'action': 'system_info',
            'summary': f"시스템 정보 ({category}) 조회 완료.",
            'data': info,
            'security_level': 'safe'
        })

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

# ==========================================
# 앱 제어
# ==========================================
@app.route('/api/app/control', methods=['POST'])
def app_control():
    data = request.json or {}
    action = data.get('action')  # launch, kill, list
    target = data.get('target', '')

    try:
        if action == 'launch':
            if not target:
                return jsonify({'success': False, 'error': 'target(앱 이름) 필수'}), 400
            # 일반적인 앱 매핑
            app_map = {
                '메모장': 'notepad.exe',
                '계산기': 'calc.exe',
                '탐색기': 'explorer.exe',
                '작업관리자': 'taskmgr.exe',
                '크롬': 'chrome.exe',
                '엣지': 'msedge.exe',
                '터미널': 'wt.exe',
                '파워셸': 'powershell.exe',
            }
            exe = app_map.get(target, target)
            subprocess.Popen(exe, shell=True)
            return jsonify({
                'success': True, 'action': 'app_launch',
                'summary': f"'{target}'을 실행했습니다.",
                'security_level': 'caution'
            })

        elif action == 'kill':
            if not target:
                return jsonify({'success': False, 'error': 'target(프로세스명) 필수'}), 400
            killed = 0
            for p in psutil.process_iter(['name']):
                if target.lower() in p.info['name'].lower():
                    p.kill()
                    killed += 1
            return jsonify({
                'success': True, 'action': 'app_kill',
                'summary': f"'{target}' 프로세스 {killed}개를 종료했습니다.",
                'security_level': 'warning'
            })

        elif action == 'list':
            procs = []
            for p in psutil.process_iter(['pid', 'name', 'cpu_percent', 'memory_info']):
                try:
                    pi = p.info
                    mem_mb = pi['memory_info'].rss / (1024*1024) if pi['memory_info'] else 0
                    if mem_mb > 10:
                        procs.append({
                            'pid': pi['pid'], 'name': pi['name'],
                            'memory_mb': round(mem_mb, 1)
                        })
                except (psutil.NoSuchProcess, psutil.AccessDenied):
                    continue
            procs.sort(key=lambda x: x['memory_mb'], reverse=True)
            return jsonify({
                'success': True, 'action': 'app_list',
                'summary': f"실행 중인 프로세스 {len(procs[:30])}개.",
                'data': {'processes': procs[:30]},
                'security_level': 'safe'
            })

        else:
            return jsonify({'success': False, 'error': f'알 수 없는 액션: {action}'}), 400

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

# ==========================================
# 시스템 정리
# ==========================================
@app.route('/api/cleanup', methods=['POST'])
def cleanup():
    data = request.json or {}
    target = data.get('target', 'temp_files')
    dry_run = data.get('dry_run', True)

    cleaned = []
    total_size = 0

    try:
        dirs_to_clean = []

        if target in ('temp_files', 'all'):
            dirs_to_clean.append(os.environ.get('TEMP', r'C:\Users\Main\AppData\Local\Temp'))

        if target in ('recycle_bin', 'all'):
            # 휴지통은 PowerShell로 비우기
            if not dry_run:
                subprocess.run(['powershell', '-Command', 'Clear-RecycleBin -Force -ErrorAction SilentlyContinue'], 
                             capture_output=True, creationflags=subprocess.CREATE_NO_WINDOW)
            cleaned.append({'target': '휴지통', 'action': '비움' if not dry_run else '미리보기'})

        for d in dirs_to_clean:
            if not os.path.isdir(d):
                continue
            for fname in os.listdir(d):
                fpath = os.path.join(d, fname)
                try:
                    size = os.path.getsize(fpath) if os.path.isfile(fpath) else 0
                    cleaned.append({
                        'file': fname, 'path': fpath,
                        'size': _format_size(size)
                    })
                    total_size += size
                    if not dry_run:
                        if os.path.isfile(fpath):
                            os.remove(fpath)
                        elif os.path.isdir(fpath):
                            shutil.rmtree(fpath, ignore_errors=True)
                except (PermissionError, OSError):
                    continue

        mode = '미리보기' if dry_run else '정리 완료'
        return jsonify({
            'success': True,
            'action': 'cleanup',
            'summary': f"[{mode}] {len(cleaned)}개 항목, 총 {_format_size(total_size)}.",
            'data': {'items': cleaned[:50], 'total_count': len(cleaned), 'total_size': _format_size(total_size)},
            'dry_run': dry_run,
            'security_level': 'warning' if not dry_run else 'caution'
        })

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

# ==========================================
# Phase 2: 웹 검색 (구글)
# ==========================================
@app.route('/api/web/search', methods=['POST'])
def web_search():
    data = request.json or {}
    query = data.get('query', '')
    limit = data.get('limit', 5)

    if not query:
        return jsonify({'success': False, 'error': '검색어(query) 필수'}), 400

    try:
        import urllib.request
        import urllib.parse
        import re

        encoded = urllib.parse.quote_plus(query)
        url = f"https://www.google.com/search?q={encoded}&num={limit}&hl=ko"
        req = urllib.request.Request(url, headers={
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        })
        with urllib.request.urlopen(req, timeout=10) as resp:
            html = resp.read().decode('utf-8', errors='ignore')

        # 간단한 파싱 (정규식)
        results = []
        # 제목 + URL 추출
        pattern = r'<a href="/url\?q=([^&]+)&[^"]*"[^>]*><h3[^>]*>(.*?)</h3>'
        matches = re.findall(pattern, html)
        for match_url, title in matches[:limit]:
            clean_title = re.sub(r'<[^>]+>', '', title)
            results.append({
                'title': clean_title,
                'url': urllib.parse.unquote(match_url),
                'snippet': ''
            })

        # 제목만 없으면 간단 대체 파싱
        if not results:
            h3_pattern = r'<h3[^>]*>(.*?)</h3>'
            h3_matches = re.findall(h3_pattern, html)
            for h3 in h3_matches[:limit]:
                clean = re.sub(r'<[^>]+>', '', h3)
                results.append({'title': clean, 'url': '', 'snippet': ''})

        return jsonify({
            'success': True,
            'action': 'web_search',
            'summary': f"'{query}' 검색 완료 — {len(results)}개 결과.",
            'data': {'results': results, 'count': len(results), 'query': query},
            'security_level': 'safe'
        })

    except Exception as e:
        return jsonify({'success': False, 'error': f'웹 검색 실패: {str(e)}'}), 500

# ==========================================
# Phase 2: 웹페이지 읽기/요약
# ==========================================
@app.route('/api/web/read', methods=['POST'])
def web_read():
    data = request.json or {}
    url = data.get('url', '')

    if not url:
        return jsonify({'success': False, 'error': 'URL 필수'}), 400

    try:
        import urllib.request
        import re

        req = urllib.request.Request(url, headers={
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        })
        with urllib.request.urlopen(req, timeout=15) as resp:
            html = resp.read().decode('utf-8', errors='ignore')

        # 제목 추출
        title_match = re.search(r'<title[^>]*>(.*?)</title>', html, re.IGNORECASE | re.DOTALL)
        title = title_match.group(1).strip() if title_match else url

        # HTML 태그 제거 → 텍스트 추출
        # script, style 태그 내용 제거
        cleaned = re.sub(r'<script[^>]*>.*?</script>', '', html, flags=re.DOTALL | re.IGNORECASE)
        cleaned = re.sub(r'<style[^>]*>.*?</style>', '', cleaned, flags=re.DOTALL | re.IGNORECASE)
        cleaned = re.sub(r'<[^>]+>', ' ', cleaned)
        cleaned = re.sub(r'\s+', ' ', cleaned).strip()

        # 최대 3000자
        content = cleaned[:3000]

        return jsonify({
            'success': True,
            'action': 'web_read',
            'summary': f"'{title}' 페이지 읽기 완료 ({len(content)}자).",
            'data': {
                'url': url,
                'title': title,
                'content': content,
                'contentLength': len(content)
            },
            'security_level': 'safe'
        })

    except Exception as e:
        return jsonify({'success': False, 'error': f'웹 읽기 실패: {str(e)}'}), 500

# ==========================================
# Phase 2: 프로그램 설치/삭제 (winget)
# ==========================================
@app.route('/api/app/install', methods=['POST'])
def app_install():
    data = request.json or {}
    action = data.get('action', 'search')  # search, install, uninstall
    package_name = data.get('package_name', '')

    if not package_name:
        return jsonify({'success': False, 'error': 'package_name 필수'}), 400

    try:
        if action == 'search':
            result = subprocess.run(
                ['winget', 'search', package_name, '--accept-source-agreements'],
                capture_output=True, text=True, timeout=30,
                creationflags=subprocess.CREATE_NO_WINDOW
            )
            return jsonify({
                'success': True,
                'action': 'app_search',
                'summary': f"'{package_name}' 검색 결과.",
                'data': {'output': result.stdout, 'package_name': package_name},
                'security_level': 'safe'
            })

        elif action == 'install':
            result = subprocess.run(
                ['winget', 'install', package_name, '--accept-package-agreements', '--accept-source-agreements', '-e'],
                capture_output=True, text=True, timeout=300,
                creationflags=subprocess.CREATE_NO_WINDOW
            )
            success = result.returncode == 0
            return jsonify({
                'success': success,
                'action': 'app_install',
                'summary': f"'{package_name}' {'설치 완료' if success else '설치 실패'}.",
                'data': {'output': result.stdout, 'error_output': result.stderr, 'package_name': package_name},
                'security_level': 'warning'
            })

        elif action == 'uninstall':
            result = subprocess.run(
                ['winget', 'uninstall', package_name, '--accept-source-agreements'],
                capture_output=True, text=True, timeout=120,
                creationflags=subprocess.CREATE_NO_WINDOW
            )
            success = result.returncode == 0
            return jsonify({
                'success': success,
                'action': 'app_uninstall',
                'summary': f"'{package_name}' {'삭제 완료' if success else '삭제 실패'}.",
                'data': {'output': result.stdout, 'package_name': package_name},
                'security_level': 'warning'
            })

        else:
            return jsonify({'success': False, 'error': f'알 수 없는 액션: {action}'}), 400

    except subprocess.TimeoutExpired:
        return jsonify({'success': False, 'error': '작업 시간 초과 (timeout)'}), 500
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

# ==========================================
# Phase 2: 웹 자동화 (web_action)
# ==========================================
@app.route('/api/web/action', methods=['POST'])
def web_action():
    """웹 브라우저 자동 조작 — URL 접속 후 클릭/입력/스크린샷 등 수행"""
    data = request.json or {}
    url = data.get('url', '')
    steps = data.get('steps', [])

    if not url:
        return jsonify({'success': False, 'error': 'URL 필수'}), 400

    try:
        import urllib.request
        import urllib.parse
        import re

        # Step 1: 페이지 접속 및 HTML 가져오기
        req = urllib.request.Request(url, headers={
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        })
        with urllib.request.urlopen(req, timeout=15) as resp:
            html = resp.read().decode('utf-8', errors='ignore')

        # 제목 추출
        title_match = re.search(r'<title[^>]*>(.*?)</title>', html, re.IGNORECASE | re.DOTALL)
        title = title_match.group(1).strip() if title_match else url

        step_results = []
        for i, step in enumerate(steps):
            action = step.get('action', '')
            selector = step.get('selector', '')
            value = step.get('value', '')

            if action == 'screenshot':
                step_results.append({
                    'step': i + 1, 'action': 'screenshot',
                    'status': 'skipped',
                    'note': '스크린샷은 브라우저 UI에서만 가능합니다. 페이지 내용을 텍스트로 반환합니다.'
                })
            elif action == 'wait':
                wait_sec = float(value) if value else 1
                time.sleep(min(wait_sec, 5))  # 최대 5초 대기
                step_results.append({
                    'step': i + 1, 'action': 'wait',
                    'status': 'completed', 'duration': wait_sec
                })
            elif action in ('click', 'type', 'scroll'):
                step_results.append({
                    'step': i + 1, 'action': action,
                    'status': 'noted', 'selector': selector, 'value': value,
                    'note': f'"{action}" 액션이 기록되었습니다. 복잡한 웹 조작은 안티에게 에스컬레이션을 권장합니다.'
                })
            else:
                step_results.append({
                    'step': i + 1, 'action': action,
                    'status': 'unknown', 'note': f'알 수 없는 액션: {action}'
                })

        # 기본적으로 페이지 텍스트 요약도 함께 반환
        cleaned = re.sub(r'<script[^>]*>.*?</script>', '', html, flags=re.DOTALL | re.IGNORECASE)
        cleaned = re.sub(r'<style[^>]*>.*?</style>', '', cleaned, flags=re.DOTALL | re.IGNORECASE)
        cleaned = re.sub(r'<[^>]+>', ' ', cleaned)
        cleaned = re.sub(r'\s+', ' ', cleaned).strip()
        page_text = cleaned[:2000]

        return jsonify({
            'success': True,
            'action': 'web_action',
            'summary': f"'{title}' 페이지 접속 완료. {len(steps)}개 단계 처리됨.",
            'data': {
                'url': url,
                'title': title,
                'steps_executed': step_results,
                'page_preview': page_text,
            },
            'security_level': 'caution'
        })

    except Exception as e:
        return jsonify({'success': False, 'error': f'웹 자동화 실패: {str(e)}'}), 500

# ==========================================
# Phase 2: 안티 에스컬레이션 (복잡한 작업 위임)
# ==========================================
AGENT_HUB_PATH = r"G:\내 드라이브\My_project\agent_hub"

@app.route('/api/anti/escalate', methods=['POST'])
def anti_escalate():
    """회의실(G드라이브)에 지시서 파일을 생성하여 안티에게 작업 위임"""
    data = request.json or {}
    title = data.get('title', '무제')
    description = data.get('description', '')
    category = data.get('category', 'other')
    priority = data.get('priority', 'medium')
    context = data.get('context', '')

    if not description:
        return jsonify({'success': False, 'error': '작업 설명(description) 필수'}), 400

    try:
        task_id = f"jarvis_{int(time.time())}"
        timestamp = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
        filename = f"jarvis_task_{task_id}.json"
        filepath = os.path.join(AGENT_HUB_PATH, filename)

        task_doc = {
            "task_id": task_id,
            "from": "JARVIS",
            "to": "ANTI",
            "status": "pending",
            "priority": priority,
            "category": category,
            "title": title,
            "description": description,
            "context": context,
            "created_at": timestamp,
            "updated_at": timestamp,
        }

        # 회의실 폴더 확인
        os.makedirs(AGENT_HUB_PATH, exist_ok=True)

        with open(filepath, 'w', encoding='utf-8') as f:
            json.dump(task_doc, f, ensure_ascii=False, indent=2)

        return jsonify({
            'success': True,
            'action': 'anti_escalate',
            'summary': f"안티에게 작업 위임 완료: '{title}' (우선순위: {priority})",
            'data': {
                'task_id': task_id,
                'file_path': filepath,
                'priority': priority,
                'category': category,
            },
            'security_level': 'caution'
        })

    except Exception as e:
        return jsonify({'success': False, 'error': f'에스컬레이션 실패: {str(e)}'}), 500


@app.route('/api/anti/status', methods=['GET'])
def anti_status():
    """에스컬레이션 작업 상태 확인"""
    task_id = request.args.get('task_id', '')

    if not task_id:
        return jsonify({'success': False, 'error': 'task_id 필수'}), 400

    try:
        filename = f"jarvis_task_{task_id}.json"
        filepath = os.path.join(AGENT_HUB_PATH, filename)

        if not os.path.exists(filepath):
            return jsonify({
                'success': False,
                'status': 'not_found',
                'error': f'작업 {task_id}를 찾을 수 없습니다.'
            })

        with open(filepath, 'r', encoding='utf-8') as f:
            task_doc = json.load(f)

        return jsonify({
            'success': True,
            'status': task_doc.get('status', 'pending'),
            'data': task_doc,
        })

    except Exception as e:
        return jsonify({'success': False, 'status': 'failed', 'error': str(e)}), 500


# ==========================================
# 유틸리티
# ==========================================
def _format_size(size_bytes: int) -> str:
    """바이트를 사람이 읽기 쉬운 형태로 변환"""
    for unit in ['B', 'KB', 'MB', 'GB', 'TB']:
        if size_bytes < 1024:
            return f"{size_bytes:.1f}{unit}"
        size_bytes /= 1024
    return f"{size_bytes:.1f}PB"

def _file_hash(filepath: str, chunk_size: int = 8192) -> str:
    """파일 해시(MD5) 계산 — 중복 파일 탐지용"""
    h = hashlib.md5()
    with open(filepath, 'rb') as f:
        while True:
            chunk = f.read(chunk_size)
            if not chunk:
                break
            h.update(chunk)
    return h.hexdigest()


# ==========================================
# PC 전원 제어 (끄기/켜기)
# ==========================================
_shutdown_timer = {'active': False, 'seconds': 0, 'scheduled_at': None}

@app.route('/api/pc/shutdown', methods=['POST'])
def pc_shutdown():
    """PC 종료 — 기본 60초 카운트다운 (취소 가능)"""
    global _shutdown_timer
    data = request.json or {}
    delay = data.get('delay', 60)  # 기본 60초
    force = data.get('force', False)  # 강제 종료 여부

    try:
        # 강제 종료
        if force:
            subprocess.Popen(
                ['shutdown', '/s', '/f', '/t', '0'],
                creationflags=subprocess.CREATE_NO_WINDOW
            )
            return jsonify({
                'success': True,
                'action': 'pc_shutdown',
                'summary': '⚡ PC를 즉시 종료합니다!',
                'data': {'delay': 0, 'force': True},
                'security_level': 'critical'
            })

        # 타이머 종료
        result = subprocess.run(
            ['shutdown', '/s', '/t', str(delay)],
            capture_output=True, text=True, timeout=10,
            creationflags=subprocess.CREATE_NO_WINDOW
        )

        if result.returncode == 0:
            _shutdown_timer = {
                'active': True,
                'seconds': delay,
                'scheduled_at': datetime.now().isoformat()
            }
            return jsonify({
                'success': True,
                'action': 'pc_shutdown',
                'summary': f'⏳ PC가 {delay}초 후 종료됩니다. "PC 종료 취소" 명령으로 취소할 수 있습니다.',
                'data': {'delay': delay, 'force': False, 'cancel_available': True},
                'security_level': 'warning'
            })
        else:
            return jsonify({
                'success': False,
                'error': f'종료 명령 실패: {result.stderr[:300]}'
            }), 500

    except Exception as e:
        return jsonify({'success': False, 'error': f'PC 종료 실패: {str(e)}'}), 500


@app.route('/api/pc/shutdown/cancel', methods=['POST'])
def pc_shutdown_cancel():
    """PC 종료 타이머 취소"""
    global _shutdown_timer
    try:
        result = subprocess.run(
            ['shutdown', '/a'],
            capture_output=True, text=True, timeout=10,
            creationflags=subprocess.CREATE_NO_WINDOW
        )

        _shutdown_timer = {'active': False, 'seconds': 0, 'scheduled_at': None}

        if result.returncode == 0:
            return jsonify({
                'success': True,
                'action': 'pc_shutdown_cancel',
                'summary': '✅ PC 종료가 취소되었습니다!',
                'security_level': 'safe'
            })
        else:
            return jsonify({
                'success': False,
                'error': '취소할 예약된 종료가 없습니다.'
            })

    except Exception as e:
        return jsonify({'success': False, 'error': f'취소 실패: {str(e)}'}), 500


@app.route('/api/pc/wake', methods=['POST'])
def pc_wake():
    """WOL 매직 패킷 전송 (같은 LAN 내 다른 PC 깨우기)"""
    data = request.json or {}
    mac = data.get('mac', 'E8-9C-25-C3-8C-B1')  # 보스 PC MAC

    try:
        import socket
        mac_clean = mac.replace(':', '').replace('-', '')
        if len(mac_clean) != 12:
            return jsonify({'success': False, 'error': f'잘못된 MAC 주소: {mac}'}), 400

        mac_bytes = bytes.fromhex(mac_clean)
        magic = b'\xff' * 6 + mac_bytes * 16

        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
        sock.sendto(magic, ('255.255.255.255', 9))
        sock.close()

        return jsonify({
            'success': True,
            'action': 'pc_wake',
            'summary': f'⚡ WOL 매직 패킷 전송 완료 → {mac}',
            'data': {'mac': mac, 'broadcast': '255.255.255.255', 'port': 9},
            'security_level': 'caution'
        })

    except Exception as e:
        return jsonify({'success': False, 'error': f'WOL 실패: {str(e)}'}), 500


@app.route('/api/pc/power/status', methods=['GET'])
def pc_power_status():
    """현재 PC 전원 상태 + 종료 타이머 확인"""
    boot_time = datetime.fromtimestamp(psutil.boot_time())
    uptime = datetime.now() - boot_time

    hours, remainder = divmod(int(uptime.total_seconds()), 3600)
    minutes, _ = divmod(remainder, 60)

    return jsonify({
        'success': True,
        'action': 'pc_power_status',
        'summary': f'PC 가동 중 — {hours}시간 {minutes}분 째',
        'data': {
            'status': 'on',
            'boot_time': boot_time.strftime('%Y-%m-%d %H:%M:%S'),
            'uptime': f'{hours}시간 {minutes}분',
            'shutdown_timer': _shutdown_timer,
        },
        'security_level': 'safe'
    })


# ==========================================
# 🆕 코드 읽기 (code_read)
# ==========================================
@app.route('/api/code/read', methods=['POST'])
def code_read():
    data = request.json or {}
    path = data.get('path', '')
    start_line = data.get('start_line', 1)
    end_line = data.get('end_line', None)

    if not path:
        return jsonify({'success': False, 'error': '파일 경로를 지정해주세요.'}), 400

    if is_protected(path):
        return jsonify({'success': False, 'error': '보호된 경로에는 접근할 수 없습니다.'}), 403

    if not os.path.exists(path):
        return jsonify({'success': False, 'error': f'파일을 찾을 수 없습니다: {path}'}), 404

    try:
        with open(path, 'r', encoding='utf-8', errors='replace') as f:
            lines = f.readlines()

        total_lines = len(lines)
        start = max(1, start_line) - 1  # 0-indexed
        end = min(end_line or total_lines, start + 200, total_lines)  # 최대 200줄

        selected = lines[start:end]
        content = ''.join(selected)
        file_size = os.path.getsize(path)

        return jsonify({
            'success': True,
            'action': 'code_read',
            'summary': f'{os.path.basename(path)} ({total_lines}줄) — {start+1}~{end}줄 표시',
            'data': {
                'path': path,
                'content': content,
                'total_lines': total_lines,
                'showing': f'{start+1}-{end}',
                'file_size': file_size,
            },
            'security_level': 'safe'
        })
    except Exception as e:
        return jsonify({'success': False, 'error': f'파일 읽기 실패: {str(e)}'}), 500


# ==========================================
# 🆕 코드 수정 (code_edit)
# ==========================================
@app.route('/api/code/edit', methods=['POST'])
def code_edit():
    data = request.json or {}
    path = data.get('path', '')
    action = data.get('action', 'write')
    content = data.get('content', '')
    search = data.get('search', '')
    replace_text = data.get('replace', '')
    line = data.get('line', None)

    if not path:
        return jsonify({'success': False, 'error': '파일 경로를 지정해주세요.'}), 400

    if is_protected(path):
        return jsonify({'success': False, 'error': '보호된 경로에는 접근할 수 없습니다.'}), 403

    try:
        if action == 'write':
            # 전체 덮어쓰기 또는 새 파일 생성
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path, 'w', encoding='utf-8') as f:
                f.write(content)
            return jsonify({
                'success': True,
                'action': 'code_edit_write',
                'summary': f'{os.path.basename(path)} 파일 저장 완료 ({len(content)}자)',
                'data': {'path': path, 'bytes_written': len(content.encode("utf-8"))},
            })

        elif action == 'replace':
            if not search:
                return jsonify({'success': False, 'error': 'replace 액션에는 search 파라미터가 필요합니다.'}), 400
            with open(path, 'r', encoding='utf-8') as f:
                original = f.read()
            count = original.count(search)
            if count == 0:
                return jsonify({'success': False, 'error': f'대상 텍스트를 찾을 수 없습니다: "{search[:50]}"'}), 404
            result = original.replace(search, replace_text)
            with open(path, 'w', encoding='utf-8') as f:
                f.write(result)
            return jsonify({
                'success': True,
                'action': 'code_edit_replace',
                'summary': f'{os.path.basename(path)}에서 {count}건 치환 완료',
                'data': {'path': path, 'replacements': count},
            })

        elif action == 'insert':
            if line is None:
                return jsonify({'success': False, 'error': 'insert 액션에는 line 파라미터가 필요합니다.'}), 400
            with open(path, 'r', encoding='utf-8') as f:
                lines = f.readlines()
            idx = max(0, min(line - 1, len(lines)))
            insert_lines = content.split('\n')
            for i, l in enumerate(insert_lines):
                lines.insert(idx + i, l + '\n')
            with open(path, 'w', encoding='utf-8') as f:
                f.writelines(lines)
            return jsonify({
                'success': True,
                'action': 'code_edit_insert',
                'summary': f'{os.path.basename(path)} {line}번째 줄에 {len(insert_lines)}줄 삽입 완료',
                'data': {'path': path, 'line': line, 'lines_inserted': len(insert_lines)},
            })

        elif action == 'append':
            with open(path, 'a', encoding='utf-8') as f:
                f.write(content)
            return jsonify({
                'success': True,
                'action': 'code_edit_append',
                'summary': f'{os.path.basename(path)} 끝에 {len(content)}자 추가 완료',
                'data': {'path': path, 'bytes_appended': len(content.encode("utf-8"))},
            })

        else:
            return jsonify({'success': False, 'error': f'알 수 없는 액션: {action}'}), 400

    except Exception as e:
        return jsonify({'success': False, 'error': f'코드 수정 실패: {str(e)}'}), 500


# ==========================================
# 🆕 터미널 실행 (pc_terminal)
# ==========================================
@app.route('/api/terminal/run', methods=['POST'])
def terminal_run():
    data = request.json or {}
    command = data.get('command', '')
    cwd = data.get('cwd', r'D:\My_project')
    timeout = min(data.get('timeout', 30), 120)  # 최대 120초

    if not command:
        return jsonify({'success': False, 'error': '실행할 명령을 입력해주세요.'}), 400

    # 보호 경로 체크
    if is_protected(cwd):
        return jsonify({'success': False, 'error': '보호된 경로에서는 실행할 수 없습니다.'}), 403

    # 위험 명령 차단 (2중 보안 — 프론트엔드 + 백엔드)
    cmd_lower = command.lower()
    danger_cmds = ['rm -rf /', 'format c:', 'del /s /q c:\\', 'rd /s /q c:\\', 'reg delete', 'diskpart']
    for dc in danger_cmds:
        if dc in cmd_lower:
            return jsonify({'success': False, 'error': f'위험 명령 차단: {command}'}), 403

    try:
        result = subprocess.run(
            command,
            shell=True,
            cwd=cwd,
            capture_output=True,
            text=True,
            timeout=timeout,
            encoding='utf-8',
            errors='replace',
        )

        stdout = result.stdout[-5000:] if len(result.stdout) > 5000 else result.stdout  # 최대 5000자
        stderr = result.stderr[-2000:] if len(result.stderr) > 2000 else result.stderr

        return jsonify({
            'success': result.returncode == 0,
            'action': 'terminal_run',
            'summary': f'`{command}` 실행 완료 (코드: {result.returncode})',
            'data': {
                'command': command,
                'cwd': cwd,
                'return_code': result.returncode,
                'stdout': stdout,
                'stderr': stderr,
            },
            'security_level': 'caution'
        })
    except subprocess.TimeoutExpired:
        return jsonify({
            'success': False,
            'error': f'명령 실행 시간 초과 ({timeout}초)',
            'data': {'command': command, 'timeout': timeout},
        }), 408
    except Exception as e:
        return jsonify({'success': False, 'error': f'명령 실행 실패: {str(e)}'}), 500


# ==========================================
# 🆕 코드 검색 (code_search — grep 대체)
# ==========================================
@app.route('/api/code/search', methods=['POST'])
def code_search():
    data = request.json or {}
    query = data.get('query', '')
    search_path = data.get('path', r'D:\My_project')
    extension = data.get('extension', '')
    max_results = min(data.get('max_results', 30), 50)

    if not query:
        return jsonify({'success': False, 'error': '검색할 텍스트를 입력해주세요.'}), 400

    if is_protected(search_path):
        return jsonify({'success': False, 'error': '보호된 경로에는 접근할 수 없습니다.'}), 403

    results = []
    try:
        for root, dirs, files in os.walk(search_path):
            # 숨김/빌드 폴더 스킵
            dirs[:] = [d for d in dirs if d not in ('node_modules', '.git', '__pycache__', 'dist', '.next', '.venv', 'venv')]
            for fname in files:
                if extension and not fname.endswith(f'.{extension}'):
                    continue
                fpath = os.path.join(root, fname)
                try:
                    with open(fpath, 'r', encoding='utf-8', errors='ignore') as f:
                        for i, line in enumerate(f, 1):
                            if query.lower() in line.lower():
                                results.append({
                                    'file': fpath,
                                    'line': i,
                                    'content': line.strip()[:200],
                                })
                                if len(results) >= max_results:
                                    break
                except (PermissionError, OSError):
                    continue
                if len(results) >= max_results:
                    break
            if len(results) >= max_results:
                break

        return jsonify({
            'success': True,
            'action': 'code_search',
            'summary': f'"{query}" 검색 결과: {len(results)}건 발견',
            'data': {
                'query': query,
                'path': search_path,
                'total_matches': len(results),
                'results': results,
            },
            'security_level': 'safe'
        })
    except Exception as e:
        return jsonify({'success': False, 'error': f'검색 실패: {str(e)}'}), 500


# ==========================================
# 🆕 폴더 탐색 (dir_list)
# ==========================================
@app.route('/api/dir/list', methods=['POST'])
def dir_list():
    data = request.json or {}
    path = data.get('path', r'D:\My_project')
    depth = min(data.get('depth', 1), 3)
    show_hidden = data.get('show_hidden', False)

    if not os.path.exists(path):
        return jsonify({'success': False, 'error': f'경로를 찾을 수 없습니다: {path}'}), 404

    if is_protected(path):
        return jsonify({'success': False, 'error': '보호된 경로에는 접근할 수 없습니다.'}), 403

    def scan_dir(dir_path, current_depth):
        items = []
        try:
            entries = sorted(os.listdir(dir_path))
            for entry in entries:
                if not show_hidden and entry.startswith('.'):
                    continue
                if entry in ('node_modules', '__pycache__', '.git', 'dist', '.next'):
                    continue
                full = os.path.join(dir_path, entry)
                is_dir = os.path.isdir(full)
                item = {
                    'name': entry,
                    'type': 'folder' if is_dir else 'file',
                }
                if not is_dir:
                    try:
                        item['size'] = os.path.getsize(full)
                    except:
                        item['size'] = 0
                elif is_dir and current_depth < depth:
                    item['children'] = scan_dir(full, current_depth + 1)
                items.append(item)
        except PermissionError:
            pass
        return items

    try:
        tree = scan_dir(path, 0)
        total_files = sum(1 for i in tree if i['type'] == 'file')
        total_dirs = sum(1 for i in tree if i['type'] == 'folder')

        return jsonify({
            'success': True,
            'action': 'dir_list',
            'summary': f'{os.path.basename(path)}/ — 파일 {total_files}개, 폴더 {total_dirs}개',
            'data': {
                'path': path,
                'files': total_files,
                'folders': total_dirs,
                'tree': tree,
            },
            'security_level': 'safe'
        })
    except Exception as e:
        return jsonify({'success': False, 'error': f'폴더 탐색 실패: {str(e)}'}), 500


# ==========================================
# 🆕 스크린샷 (pc_screenshot)
# ==========================================
@app.route('/api/screenshot', methods=['POST'])
def screenshot():
    import base64
    import io
    try:
        import pyautogui
    except ImportError:
        return jsonify({'success': False, 'error': 'pyautogui가 설치되지 않았습니다. pip install pyautogui 실행 필요'}), 500

    data = request.json or {}
    region = data.get('region', 'full')

    try:
        img = pyautogui.screenshot()

        # JPEG로 압축 (파일 크기 절약)
        buffer = io.BytesIO()
        img.save(buffer, format='JPEG', quality=70)
        buffer.seek(0)
        b64 = base64.b64encode(buffer.read()).decode('utf-8')

        # 파일로도 저장
        save_dir = r'G:\내 드라이브\My_project\jarvis\screenshots'
        os.makedirs(save_dir, exist_ok=True)
        save_path = os.path.join(save_dir, f'screenshot_{datetime.now().strftime("%Y%m%d_%H%M%S")}.jpg')
        img.save(save_path, format='JPEG', quality=85)

        return jsonify({
            'success': True,
            'action': 'screenshot',
            'summary': f'화면 캡처 완료 ({img.width}x{img.height})',
            'data': {
                'width': img.width,
                'height': img.height,
                'saved_path': save_path,
                'base64': b64[:100] + '...',  # 미리보기만 (전체는 너무 큼)
            },
            'security_level': 'safe'
        })
    except Exception as e:
        return jsonify({'success': False, 'error': f'스크린샷 실패: {str(e)}'}), 500


# ==========================================
# 🆕 N8N(애니) 워크플로우 관리 (n8n_workflow)
# ==========================================
N8N_BASE = 'http://localhost:5678'
N8N_USER = 'boss@taeguni.com'
N8N_PASS = 'Jarvis2026!'
_n8n_session = None


def get_n8n_session():
    """N8N에 로그인하여 Bearer 토큰 기반 세션을 획득 (캐시)"""
    global _n8n_session
    if _n8n_session:
        # 기존 세션 유효한지 체크
        try:
            r = _n8n_session.get(f'{N8N_BASE}/rest/workflows', timeout=5)
            if r.ok:
                return _n8n_session
        except:
            pass

    # 새 세션 생성 + 로그인
    session = requests.Session()
    try:
        login_resp = session.post(f'{N8N_BASE}/rest/login', json={
            'emailOrLdapLoginId': N8N_USER,
            'password': N8N_PASS,
        }, timeout=10)
        if login_resp.ok:
            # n8n-auth 쿠키에서 JWT 토큰 추출 → Cookie 헤더로 설정
            token = session.cookies.get('n8n-auth', '')
            if token:
                session.headers.update({'Cookie': f'n8n-auth={token}'})
            _n8n_session = session
            return session
        # 로그인 실패시 basic auth fallback
        session.auth = (N8N_USER, N8N_PASS)
        _n8n_session = session
        return session
    except:
        session.auth = (N8N_USER, N8N_PASS)
        _n8n_session = session
        return session


def ensure_n8n_running():
    """N8N이 안 돌아가면 Docker 자동 시작 → 컨테이너 기동"""
    try:
        resp = requests.get(f'{N8N_BASE}/healthz', timeout=3)
        if resp.ok:
            return True, 'N8N 정상 동작 중'
    except:
        pass

    # Docker Desktop 실행 체크 및 시작
    try:
        result = subprocess.run(['docker', 'info'], capture_output=True, timeout=5)
        if result.returncode != 0:
            # Docker Desktop 실행
            subprocess.Popen(
                [r'C:\Program Files\Docker\Docker\Docker Desktop.exe'],
                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL
            )
            # Docker Engine 대기 (최대 45초)
            for i in range(9):
                time.sleep(5)
                check = subprocess.run(['docker', 'info'], capture_output=True, timeout=5)
                if check.returncode == 0:
                    break
            else:
                return False, 'Docker Desktop 시작 실패'
    except Exception as e:
        return False, f'Docker 확인 실패: {str(e)}'

    # N8N 컨테이너 시작
    try:
        subprocess.run(
            ['docker-compose', 'up', '-d'],
            cwd=r'D:\My_project\n8n',
            capture_output=True, timeout=30
        )
        # N8N 응답 대기 (최대 30초)
        for i in range(6):
            time.sleep(5)
            try:
                resp = requests.get(f'{N8N_BASE}/healthz', timeout=3)
                if resp.ok:
                    return True, 'Docker + N8N 자동 시작 완료'
            except:
                continue
        return True, 'N8N 컨테이너 시작됨 (응답 대기 중)'
    except Exception as e:
        return False, f'N8N 컨테이너 시작 실패: {str(e)}'


def stop_n8n():
    """N8N 컨테이너 + Docker Desktop 종료"""
    msgs = []
    try:
        subprocess.run(
            ['docker-compose', 'down'],
            cwd=r'D:\My_project\n8n',
            capture_output=True, timeout=15
        )
        msgs.append('N8N 컨테이너 종료 완료')
    except:
        msgs.append('N8N 컨테이너 종료 실패')

    # Docker Desktop 종료
    try:
        subprocess.run(['taskkill', '/F', '/IM', 'Docker Desktop.exe'],
                       capture_output=True, timeout=5)
        msgs.append('Docker Desktop 종료 완료')
    except:
        msgs.append('Docker Desktop 종료 실패')

    return ', '.join(msgs)


@app.route('/api/n8n/workflow', methods=['POST'])
def n8n_workflow():
    data = request.json or {}
    action = data.get('action', 'list')
    # N8N 자동 시작 체크
    ok, msg = ensure_n8n_running()
    if not ok:
        return jsonify({'success': False, 'error': msg}), 503

    headers = {'Content-Type': 'application/json'}

    try:
        if action == 'list':
            session = get_n8n_session()
            resp = session.get(f'{N8N_BASE}/rest/workflows', headers=headers, timeout=10)
            workflows = resp.json().get('data', resp.json()) if resp.ok else []
            summary_list = []
            if isinstance(workflows, list):
                summary_list = [{'id': w.get('id'), 'name': w.get('name'), 'active': w.get('active')} for w in workflows[:30]]
            return jsonify({
                'success': resp.ok,
                'action': 'n8n_workflow_list',
                'summary': f'워크플로우 {len(summary_list)}개 조회',
                'data': {'workflows': summary_list},
            })

        elif action == 'get':
            wf_id = data.get('workflow_id')
            if not wf_id:
                return jsonify({'success': False, 'error': 'workflow_id가 필요합니다.'}), 400
            session = get_n8n_session()
            resp = session.get(f'{N8N_BASE}/rest/workflows/{wf_id}', headers=headers, timeout=10)
            return jsonify({
                'success': resp.ok,
                'action': 'n8n_workflow_get',
                'summary': f'워크플로우 {wf_id} 상세 조회',
                'data': resp.json() if resp.ok else {'error': resp.text},
            })

        elif action == 'create':
            name = data.get('name', 'Jarvis 자동생성 워크플로우')
            nodes = data.get('nodes', [])
            connections = data.get('connections', {})
            payload = {'name': name, 'nodes': nodes, 'connections': connections, 'settings': {}}
            session = get_n8n_session()
            resp = session.post(f'{N8N_BASE}/rest/workflows', headers=headers, json=payload, timeout=10)
            result = resp.json() if resp.ok else {}
            return jsonify({
                'success': resp.ok,
                'action': 'n8n_workflow_create',
                'summary': f'워크플로우 "{name}" 생성 완료 (ID: {result.get("id", "?")})',
                'data': {'id': result.get('id'), 'name': name},
            })

        elif action == 'update':
            wf_id = data.get('workflow_id')
            if not wf_id:
                return jsonify({'success': False, 'error': 'workflow_id가 필요합니다.'}), 400
            payload = {}
            if data.get('name'): payload['name'] = data['name']
            if data.get('nodes'): payload['nodes'] = data['nodes']
            if data.get('connections'): payload['connections'] = data['connections']
            session = get_n8n_session()
            resp = session.patch(f'{N8N_BASE}/rest/workflows/{wf_id}', headers=headers, json=payload, timeout=10)
            return jsonify({
                'success': resp.ok,
                'action': 'n8n_workflow_update',
                'summary': f'워크플로우 {wf_id} 수정 완료',
                'data': resp.json() if resp.ok else {'error': resp.text},
            })

        elif action == 'delete':
            wf_id = data.get('workflow_id')
            if not wf_id:
                return jsonify({'success': False, 'error': 'workflow_id가 필요합니다.'}), 400
            session = get_n8n_session()
            resp = session.delete(f'{N8N_BASE}/rest/workflows/{wf_id}', headers=headers, timeout=10)
            return jsonify({
                'success': resp.ok,
                'action': 'n8n_workflow_delete',
                'summary': f'워크플로우 {wf_id} 삭제 완료',
                'data': {},
            })

        elif action == 'activate':
            wf_id = data.get('workflow_id')
            if not wf_id:
                return jsonify({'success': False, 'error': 'workflow_id가 필요합니다.'}), 400
            session = get_n8n_session()
            resp = session.patch(f'{N8N_BASE}/rest/workflows/{wf_id}', headers=headers, json={'active': True}, timeout=10)
            return jsonify({
                'success': resp.ok,
                'action': 'n8n_workflow_activate',
                'summary': f'워크플로우 {wf_id} 활성화 완료',
                'data': {},
            })

        elif action == 'deactivate':
            wf_id = data.get('workflow_id')
            if not wf_id:
                return jsonify({'success': False, 'error': 'workflow_id가 필요합니다.'}), 400
            session = get_n8n_session()
            resp = session.patch(f'{N8N_BASE}/rest/workflows/{wf_id}', headers=headers, json={'active': False}, timeout=10)
            return jsonify({
                'success': resp.ok,
                'action': 'n8n_workflow_deactivate',
                'summary': f'워크플로우 {wf_id} 비활성화 완료',
                'data': {},
            })

        else:
            return jsonify({'success': False, 'error': f'알 수 없는 액션: {action}'}), 400

    except requests.exceptions.ConnectionError:
        # 연결 실패 → 자동 시작 시도
        ok, msg = ensure_n8n_running()
        return jsonify({'success': False, 'error': f'N8N 연결 실패. 자동시작 시도: {msg}. 다시 시도해주세요.'}), 503
    except Exception as e:
        return jsonify({'success': False, 'error': f'N8N 워크플로우 오류: {str(e)}'}), 500


# ==========================================
# 🆕 N8N(애니) 실행 (n8n_execute)
# ==========================================
@app.route('/api/n8n/execute', methods=['POST'])
def n8n_execute():
    data = request.json or {}
    action = data.get('action', 'trigger_webhook')

    headers = {'Content-Type': 'application/json'}

    try:
        if action == 'start_n8n':
            ok, msg = ensure_n8n_running()
            return jsonify({
                'success': ok,
                'action': 'n8n_start',
                'summary': msg,
                'data': {},
            })

        elif action == 'stop_n8n':
            result = stop_n8n()
            return jsonify({
                'success': True,
                'action': 'n8n_stop',
                'summary': result,
                'data': {},
            })

        elif action == 'trigger_webhook':
            webhook_path = data.get('webhook_path', '')
            webhook_data = data.get('webhook_data', {})
            if not webhook_path:
                return jsonify({'success': False, 'error': 'webhook_path가 필요합니다.'}), 400
            url = f'{N8N_BASE}/webhook/{webhook_path}'
            resp = requests.post(url, json=webhook_data, timeout=30)
            return jsonify({
                'success': resp.ok,
                'action': 'n8n_trigger_webhook',
                'summary': f'Webhook 트리거 완료: {webhook_path}',
                'data': {'status_code': resp.status_code, 'response': resp.text[:1000]},
            })

        elif action == 'get_executions':
            wf_id = data.get('workflow_id', '')
            limit = min(data.get('limit', 10), 30)
            params = {'limit': limit}
            if wf_id:
                params['workflowId'] = wf_id
            session = get_n8n_session()
            resp = session.get(f'{N8N_BASE}/rest/executions', headers=headers, params=params, timeout=10)
            executions = resp.json().get('data', []) if resp.ok else []
            summary_list = [{
                'id': e.get('id'),
                'status': e.get('status'),
                'startedAt': e.get('startedAt'),
                'workflowName': e.get('workflowData', {}).get('name', '?'),
            } for e in executions[:limit]]
            return jsonify({
                'success': resp.ok,
                'action': 'n8n_get_executions',
                'summary': f'실행 이력 {len(summary_list)}건 조회',
                'data': {'executions': summary_list},
            })

        elif action == 'get_execution':
            exec_id = data.get('execution_id')
            if not exec_id:
                return jsonify({'success': False, 'error': 'execution_id가 필요합니다.'}), 400
            session = get_n8n_session()
            resp = session.get(f'{N8N_BASE}/rest/executions/{exec_id}', headers=headers, timeout=10)
            return jsonify({
                'success': resp.ok,
                'action': 'n8n_get_execution',
                'summary': f'실행 {exec_id} 상세 조회',
                'data': resp.json() if resp.ok else {'error': resp.text},
            })

        else:
            return jsonify({'success': False, 'error': f'알 수 없는 액션: {action}'}), 400

    except requests.exceptions.ConnectionError:
        ok, msg = ensure_n8n_running()
        return jsonify({'success': False, 'error': f'N8N 연결 실패. 자동시작 시도: {msg}. 다시 시도해주세요.'}), 503
    except Exception as e:
        return jsonify({'success': False, 'error': f'N8N 실행 오류: {str(e)}'}), 500


import threading

# ==========================================
# 클라우드 게이트웨이 하트비트
# ==========================================
CLOUD_GATEWAY = 'http://34.46.67.159:3100'
CLOUD_AUTH_KEY = 'jarvis-gateway-2026'

def _heartbeat_loop():
    """60초마다 클라우드 게이트웨이에 PC 상태 보고"""
    while True:
        try:
            # 공인 IP 조회
            pub_ip = requests.get('https://api.ipify.org', timeout=5).text
            requests.post(
                f'{CLOUD_GATEWAY}/api/heartbeat',
                json={'public_ip': pub_ip},
                headers={'x-auth-key': CLOUD_AUTH_KEY},
                timeout=10
            )
        except Exception:
            pass
        time.sleep(60)

# ==========================================
# 서비스 재시작 (HealthMonitor 연동)
# ==========================================
@app.route('/api/service/restart', methods=['POST'])
def service_restart():
    """PM2 서비스를 재시작합니다 — HealthMonitor 자동 복구용"""
    data = request.json or {}
    service_name = data.get('service_name', '')

    if not service_name:
        return jsonify({'success': False, 'error': 'service_name 필수'}), 400

    # 안전장치: 자기 자신(Jarvis-PC)은 재시작 불가 (무한루프 방지)
    if service_name == 'Jarvis-PC':
        return jsonify({
            'success': False,
            'error': 'Jarvis-PC는 자기 자신을 재시작할 수 없습니다. 외부에서 pm2 restart로 수행하세요.'
        }), 400

    try:
        result = subprocess.run(
            ['pm2', 'restart', service_name],
            capture_output=True, text=True, timeout=30,
            creationflags=subprocess.CREATE_NO_WINDOW
        )

        success = result.returncode == 0
        return jsonify({
            'success': success,
            'action': 'service_restart',
            'summary': f"'{service_name}' 서비스 {'재시작 완료' if success else '재시작 실패'}.",
            'data': {
                'service_name': service_name,
                'output': result.stdout[:500] if result.stdout else '',
                'error_output': result.stderr[:500] if result.stderr else ''
            },
            'security_level': 'warning'
        })

    except subprocess.TimeoutExpired:
        return jsonify({'success': False, 'error': f"'{service_name}' 재시작 시간 초과 (30초)"}), 500
    except Exception as e:
        return jsonify({'success': False, 'error': f'서비스 재시작 실패: {str(e)}'}), 500


@app.route('/api/service/status', methods=['GET'])
def service_status():
    """PM2 서비스 목록과 상태를 반환합니다"""
    try:
        result = subprocess.run(
            ['pm2', 'jlist'],
            capture_output=True, text=True, timeout=10,
            creationflags=subprocess.CREATE_NO_WINDOW
        )

        if result.returncode != 0:
            return jsonify({'success': False, 'error': 'PM2 상태 조회 실패'}), 500

        processes = json.loads(result.stdout)
        services = []
        for proc in processes:
            services.append({
                'name': proc.get('name', ''),
                'status': proc.get('pm2_env', {}).get('status', 'unknown'),
                'pid': proc.get('pid', 0),
                'memory': proc.get('monit', {}).get('memory', 0),
                'cpu': proc.get('monit', {}).get('cpu', 0),
                'restarts': proc.get('pm2_env', {}).get('restart_time', 0),
                'uptime': proc.get('pm2_env', {}).get('pm_uptime', 0),
            })

        return jsonify({
            'success': True,
            'action': 'service_status',
            'summary': f"PM2 서비스 {len(services)}개 상태 조회 완료.",
            'data': {'services': services},
            'security_level': 'safe'
        })

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

# ==========================================
# 서버 시작
# ==========================================
if __name__ == '__main__':
    # 하트비트 스레드 시작
    threading.Thread(target=_heartbeat_loop, daemon=True).start()
    print("=" * 50)
    print(f"[Jarvis-PC] PC 제어 에이전트 기동 — http://0.0.0.0:{PORT}")
    print(f"[Jarvis-PC] 보호 경로: {len(PROTECTED_PATHS)}개 등록")
    print(f"[Jarvis-PC] 클라우드 게이트웨이: {CLOUD_GATEWAY}")
    print("=" * 50)
    app.run(host='0.0.0.0', port=PORT, debug=False)

