"""
JARVIS Web Agent — 웹 크롤링, 브라우징, 검색 통합 서버
Port: 3106
Dependencies: crawl4ai, browser-use, flask, requests
"""

import os
import sys
import json
import asyncio
import traceback
from flask import Flask, request, jsonify
from flask_cors import CORS

app = Flask(__name__)
CORS(app)

PORT = int(os.environ.get('PORT', 3106))


# ============================================================
# 1. Crawl4AI — 웹 페이지 크롤링 (HTML → 깨끗한 마크다운)
# ============================================================

async def crawl_url(url: str, extract_links: bool = False) -> dict:
    """Crawl4AI를 사용하여 URL에서 마크다운 텍스트를 추출합니다."""
    try:
        from crawl4ai import AsyncWebCrawler

        async with AsyncWebCrawler() as crawler:
            result = await crawler.arun(url=url)

            return {
                'success': True,
                'url': url,
                'title': getattr(result, 'title', '') or '',
                'markdown': getattr(result, 'markdown', '') or '',
                'text_length': len(getattr(result, 'markdown', '') or ''),
                'links': getattr(result, 'links', []) if extract_links else [],
                'metadata': getattr(result, 'metadata', {}) or {},
            }
    except ImportError:
        return {'success': False, 'error': 'crawl4ai가 설치되지 않았습니다. pip install crawl4ai'}
    except Exception as e:
        return {'success': False, 'error': f'크롤링 실패: {str(e)}', 'traceback': traceback.format_exc()}


@app.route('/api/web/crawl', methods=['POST'])
def api_crawl():
    """URL을 크롤링하여 깨끗한 마크다운으로 반환합니다."""
    data = request.get_json(silent=True) or {}
    url = data.get('url', '')

    if not url:
        return jsonify({'success': False, 'error': 'URL이 필요합니다.'}), 400

    extract_links = data.get('extract_links', False)
    max_length = data.get('max_length', 10000)  # 마크다운 최대 길이 (토큰 절약)

    result = asyncio.run(crawl_url(url, extract_links))

    # 마크다운이 너무 길면 잘라서 반환 (LLM 토큰 절약)
    if result.get('success') and result.get('markdown'):
        md = result['markdown']
        if len(md) > max_length:
            result['markdown'] = md[:max_length] + f'\n\n... (총 {len(md)}자 중 {max_length}자만 표시)'
            result['truncated'] = True

    return jsonify(result)


# ============================================================
# 2. Browser-use — 자율 브라우저 조작 (자연어 → 웹 액션)
# ============================================================

async def browse_autonomous(task: str, url: str = None) -> dict:
    """Browser-use를 사용하여 자연어 명령으로 브라우저를 자율 조작합니다."""
    try:
        from browser_use import Agent
        from langchain_google_genai import ChatGoogleGenerativeAI

        # Gemini API 키 가져오기
        api_key = os.environ.get('GEMINI_API_KEY', '')
        if not api_key:
            # 여러 환경변수에서 시도
            for key_name in ['GOOGLE_API_KEY', 'GEMINI_API_KEY_1']:
                api_key = os.environ.get(key_name, '')
                if api_key:
                    break

        if not api_key:
            return {'success': False, 'error': 'GEMINI_API_KEY 또는 GOOGLE_API_KEY 환경변수가 필요합니다.'}

        llm = ChatGoogleGenerativeAI(
            model='gemini-2.0-flash',
            api_key=api_key,
        )

        full_task = task
        if url:
            full_task = f'먼저 {url} 에 접속한 후, {task}'

        agent = Agent(
            task=full_task,
            llm=llm,
        )

        result = await agent.run()

        return {
            'success': True,
            'task': task,
            'url': url,
            'result': str(result) if result else '작업이 완료되었습니다.',
        }
    except ImportError as e:
        return {'success': False, 'error': f'browser-use 또는 의존성이 설치되지 않았습니다: {str(e)}'}
    except Exception as e:
        return {'success': False, 'error': f'브라우저 자동화 실패: {str(e)}', 'traceback': traceback.format_exc()}


@app.route('/api/web/browse', methods=['POST'])
def api_browse():
    """자연어 명령으로 브라우저를 자율 조작합니다."""
    data = request.get_json(silent=True) or {}
    task = data.get('task', '')
    url = data.get('url', '')

    if not task:
        return jsonify({'success': False, 'error': '작업 설명(task)이 필요합니다.'}), 400

    result = asyncio.run(browse_autonomous(task, url))
    return jsonify(result)


# ============================================================
# 3. SearXNG — 무료 메타 검색 (다중 검색엔진 결과 통합)
# ============================================================

SEARXNG_URL = os.environ.get('SEARXNG_URL', 'http://localhost:8888')


def search_searxng(query: str, num_results: int = 10, categories: str = 'general') -> dict:
    """SearXNG를 통해 다중 검색엔진에서 결과를 수집합니다."""
    try:
        import requests

        params = {
            'q': query,
            'format': 'json',
            'categories': categories,
            'language': 'ko-KR',
            'pageno': 1,
        }

        response = requests.get(
            f'{SEARXNG_URL}/search',
            params=params,
            timeout=10,
        )

        if response.status_code != 200:
            return {
                'success': False,
                'error': f'SearXNG 응답 오류 (HTTP {response.status_code}). SearXNG가 실행 중인지 확인하세요.',
            }

        data = response.json()
        results = []
        for item in data.get('results', [])[:num_results]:
            results.append({
                'title': item.get('title', ''),
                'url': item.get('url', ''),
                'content': item.get('content', ''),
                'engine': item.get('engine', ''),
            })

        return {
            'success': True,
            'query': query,
            'results': results,
            'total': len(results),
        }
    except ImportError:
        return {'success': False, 'error': 'requests가 설치되지 않았습니다.'}
    except Exception as e:
        error_msg = str(e)
        if 'Connection' in error_msg or 'refused' in error_msg:
            return {
                'success': False,
                'error': f'SearXNG 연결 실패. Docker 컨테이너가 실행 중인지 확인하세요. ({SEARXNG_URL})',
            }
        return {'success': False, 'error': f'검색 실패: {error_msg}'}


@app.route('/api/web/search', methods=['POST'])
def api_search():
    """SearXNG를 통해 다중 검색엔진에서 검색합니다."""
    data = request.get_json(silent=True) or {}
    query = data.get('query', '')

    if not query:
        return jsonify({'success': False, 'error': '검색어(query)가 필요합니다.'}), 400

    num_results = data.get('limit', 10)
    categories = data.get('categories', 'general')

    result = search_searxng(query, num_results, categories)
    return jsonify(result)


# ============================================================
# 4. 닌자 스파이 — 트렌드 & 경쟁사 24시간 감시
# ============================================================

import hashlib
from datetime import datetime

MONITOR_DIR = os.path.join(os.path.dirname(__file__), 'monitor_data')
os.makedirs(MONITOR_DIR, exist_ok=True)

WATCHLIST_FILE = os.path.join(MONITOR_DIR, 'watchlist.json')
SNAPSHOTS_DIR = os.path.join(MONITOR_DIR, 'snapshots')
REPORTS_DIR = os.path.join(MONITOR_DIR, 'reports')
os.makedirs(SNAPSHOTS_DIR, exist_ok=True)
os.makedirs(REPORTS_DIR, exist_ok=True)


def load_watchlist() -> dict:
    """감시 대상 목록 로드"""
    if os.path.exists(WATCHLIST_FILE):
        with open(WATCHLIST_FILE, 'r', encoding='utf-8') as f:
            return json.load(f)
    return {'keywords': [], 'competitors': [], 'updated_at': None}


def save_watchlist(data: dict):
    """감시 대상 목록 저장"""
    data['updated_at'] = datetime.now().isoformat()
    with open(WATCHLIST_FILE, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=2)


@app.route('/api/web/monitor/watchlist', methods=['GET'])
def get_watchlist():
    """현재 감시 대상 목록 조회"""
    return jsonify({'success': True, 'data': load_watchlist()})


@app.route('/api/web/monitor/watchlist', methods=['POST'])
def update_watchlist():
    """감시 대상 추가/수정"""
    data = request.get_json(silent=True) or {}
    action = data.get('action', 'add')  # add, remove, set
    
    watchlist = load_watchlist()
    
    # 키워드 관리
    keywords = data.get('keywords', [])
    if keywords:
        if action == 'add':
            for kw in keywords:
                entry = kw if isinstance(kw, dict) else {'keyword': kw, 'category': 'general'}
                if entry not in watchlist['keywords'] and entry.get('keyword') not in [k.get('keyword') for k in watchlist['keywords']]:
                    watchlist['keywords'].append(entry)
        elif action == 'remove':
            kw_names = [k if isinstance(k, str) else k.get('keyword') for k in keywords]
            watchlist['keywords'] = [k for k in watchlist['keywords'] if k.get('keyword') not in kw_names]
        elif action == 'set':
            watchlist['keywords'] = [kw if isinstance(kw, dict) else {'keyword': kw, 'category': 'general'} for kw in keywords]
    
    # 경쟁사 관리
    competitors = data.get('competitors', [])
    if competitors:
        if action == 'add':
            for comp in competitors:
                entry = comp if isinstance(comp, dict) else {'name': comp, 'url': comp, 'type': 'website'}
                if entry.get('url') not in [c.get('url') for c in watchlist['competitors']]:
                    watchlist['competitors'].append(entry)
        elif action == 'remove':
            comp_urls = [c if isinstance(c, str) else c.get('url') for c in competitors]
            watchlist['competitors'] = [c for c in watchlist['competitors'] if c.get('url') not in comp_urls]
        elif action == 'set':
            watchlist['competitors'] = [c if isinstance(c, dict) else {'name': c, 'url': c, 'type': 'website'} for c in competitors]
    
    save_watchlist(watchlist)
    return jsonify({
        'success': True,
        'summary': f"감시 목록 업데이트: 키워드 {len(watchlist['keywords'])}개, 경쟁사 {len(watchlist['competitors'])}개",
        'data': watchlist,
    })


@app.route('/api/web/monitor/scan', methods=['POST'])
def scan_trends():
    """
    트렌드 스캔: SearXNG로 키워드 검색 + Crawl4AI로 경쟁사 크롤링.
    결과를 저장하고, 이전 스냅샷과 비교하여 변경사항을 감지합니다.
    """
    data = request.get_json(silent=True) or {}
    keywords_override = data.get('keywords', None)
    competitors_override = data.get('competitors', None)
    include_summary = data.get('include_summary', True)
    
    watchlist = load_watchlist()
    keywords = keywords_override or [k.get('keyword', k) if isinstance(k, dict) else k for k in watchlist.get('keywords', [])]
    competitors = competitors_override or watchlist.get('competitors', [])
    
    if not keywords and not competitors:
        return jsonify({
            'success': False,
            'error': '감시 대상이 없습니다. 먼저 /api/web/monitor/watchlist에 키워드나 경쟁사를 등록하세요.'
        }), 400
    
    scan_result = {
        'scan_time': datetime.now().isoformat(),
        'trend_results': [],
        'competitor_results': [],
        'changes_detected': [],
    }
    
    # 1) 키워드 트렌드 스캔 (SearXNG)
    for keyword in keywords:
        kw_text = keyword if isinstance(keyword, str) else keyword
        search_res = search_searxng(kw_text, num_results=5, categories='general')
        
        if search_res.get('success'):
            entry = {
                'keyword': kw_text,
                'results': search_res.get('results', []),
                'total': search_res.get('total', 0),
            }
            scan_result['trend_results'].append(entry)
    
    # 2) 경쟁사 크롤링 (Crawl4AI)
    for comp in competitors:
        comp_url = comp.get('url', comp) if isinstance(comp, dict) else comp
        comp_name = comp.get('name', comp_url) if isinstance(comp, dict) else comp_url
        
        crawl_res = asyncio.run(crawl_url(comp_url))
        
        if crawl_res.get('success'):
            current_md = crawl_res.get('markdown', '')[:3000]
            current_hash = hashlib.md5(current_md.encode()).hexdigest()
            
            # 이전 스냅샷과 비교
            snapshot_file = os.path.join(SNAPSHOTS_DIR, f"{hashlib.md5(comp_url.encode()).hexdigest()}.json")
            prev_hash = None
            if os.path.exists(snapshot_file):
                with open(snapshot_file, 'r', encoding='utf-8') as f:
                    prev = json.load(f)
                prev_hash = prev.get('hash', '')
            
            changed = prev_hash is not None and prev_hash != current_hash
            is_new = prev_hash is None
            
            entry = {
                'name': comp_name,
                'url': comp_url,
                'title': crawl_res.get('title', ''),
                'content_preview': current_md[:500],
                'hash': current_hash,
                'changed': changed,
                'is_new': is_new,
            }
            scan_result['competitor_results'].append(entry)
            
            if changed:
                scan_result['changes_detected'].append({
                    'name': comp_name,
                    'url': comp_url,
                    'message': f'{comp_name}의 콘텐츠가 변경되었습니다!',
                })
            
            # 스냅샷 저장
            with open(snapshot_file, 'w', encoding='utf-8') as f:
                json.dump({
                    'url': comp_url,
                    'name': comp_name,
                    'title': crawl_res.get('title', ''),
                    'hash': current_hash,
                    'content_preview': current_md[:1000],
                    'scanned_at': datetime.now().isoformat(),
                }, f, ensure_ascii=False, indent=2)
    
    # 3) Gemini 요약 (옵션)
    summary_text = None
    if include_summary and (scan_result['trend_results'] or scan_result['competitor_results']):
        try:
            import google.generativeai as genai
            api_key = os.environ.get('GEMINI_API_KEY', '') or os.environ.get('GOOGLE_API_KEY', '')
            if api_key:
                genai.configure(api_key=api_key)
                model = genai.GenerativeModel('gemini-2.0-flash')
                
                # 요약 프롬프트 구성
                parts = []
                if scan_result['trend_results']:
                    parts.append("## 트렌드 키워드 검색 결과")
                    for tr in scan_result['trend_results']:
                        parts.append(f"\n### 키워드: {tr['keyword']}")
                        for r in tr['results'][:3]:
                            parts.append(f"- {r['title']}: {r['content'][:100]}")
                
                if scan_result['competitor_results']:
                    parts.append("\n## 경쟁사 모니터링 결과")
                    for cr in scan_result['competitor_results']:
                        status = "🆕 신규" if cr['is_new'] else ("🔄 변경감지" if cr['changed'] else "⏸️ 변동없음")
                        parts.append(f"\n### {cr['name']} [{status}]")
                        parts.append(f"제목: {cr['title']}")
                        parts.append(f"미리보기: {cr['content_preview'][:200]}")
                
                prompt = "다음은 트렌드 및 경쟁사 모니터링 결과입니다. 보스에게 브리핑할 수 있도록 핵심 인사이트를 3~5줄로 요약해주세요. 중요한 변화가 있으면 강조하세요.\n\n" + '\n'.join(parts)
                
                response = model.generate_content(prompt)
                summary_text = response.text
        except Exception as e:
            summary_text = f"(요약 생성 실패: {str(e)})"
    
    # 리포트 저장
    report_file = os.path.join(REPORTS_DIR, f"scan_{datetime.now().strftime('%Y%m%d_%H%M%S')}.json")
    with open(report_file, 'w', encoding='utf-8') as f:
        json.dump({**scan_result, 'summary': summary_text}, f, ensure_ascii=False, indent=2)
    
    return jsonify({
        'success': True,
        'action': 'trend_scan',
        'summary': summary_text or f"스캔 완료: 키워드 {len(scan_result['trend_results'])}개, 경쟁사 {len(scan_result['competitor_results'])}개 확인",
        'data': {
            'trends_count': len(scan_result['trend_results']),
            'competitors_count': len(scan_result['competitor_results']),
            'changes_detected': len(scan_result['changes_detected']),
            'changes': scan_result['changes_detected'],
            'report_path': report_file,
        },
        'full_results': scan_result if data.get('full', False) else None,
        'security_level': 'safe',
    })


@app.route('/api/web/monitor/report', methods=['GET'])
def get_latest_report():
    """최신 스캔 리포트 조회"""
    reports = sorted([f for f in os.listdir(REPORTS_DIR) if f.endswith('.json')], reverse=True)
    if not reports:
        return jsonify({'success': False, 'error': '아직 스캔 리포트가 없습니다. 먼저 /api/web/monitor/scan을 실행하세요.'}), 404
    
    with open(os.path.join(REPORTS_DIR, reports[0]), 'r', encoding='utf-8') as f:
        report = json.load(f)
    
    return jsonify({'success': True, 'data': report, 'report_file': reports[0]})


# ============================================================
# Health Check & Server Start
# ============================================================

@app.route('/health', methods=['GET'])
def health():
    """서비스 상태 확인"""
    status = {
        'status': 'ok',
        'service': 'Jarvis-Web',
        'port': PORT,
        'features': {}
    }

    # Crawl4AI 상태
    try:
        import crawl4ai
        status['features']['crawl4ai'] = '✅ 설치됨'
    except ImportError:
        status['features']['crawl4ai'] = '❌ 미설치'

    # Browser-use 상태
    try:
        import browser_use
        status['features']['browser_use'] = '✅ 설치됨'
    except ImportError:
        status['features']['browser_use'] = '❌ 미설치'

    # SearXNG 상태
    try:
        import requests
        r = requests.get(f'{SEARXNG_URL}/', timeout=3)
        status['features']['searxng'] = '✅ 연결됨' if r.status_code == 200 else f'⚠️ HTTP {r.status_code}'
    except Exception:
        status['features']['searxng'] = '❌ 연결 안됨 (Docker 미실행)'

    # 닌자 스파이 상태
    watchlist = load_watchlist()
    status['features']['ninja_spy'] = {
        'keywords': len(watchlist.get('keywords', [])),
        'competitors': len(watchlist.get('competitors', [])),
    }

    return jsonify(status)


if __name__ == '__main__':
    print(f'🌐 JARVIS Web Agent starting on port {PORT}...')
    print(f'   Crawl4AI:     웹 크롤링 → 마크다운 변환')
    print(f'   Browser-use:  자율 브라우저 자동화')
    print(f'   SearXNG:      {SEARXNG_URL}')
    print(f'   Endpoints:')
    print(f'     POST /api/web/crawl   — URL 크롤링')
    print(f'     POST /api/web/browse  — 자율 브라우징')
    print(f'     POST /api/web/search  — 메타 검색')
    print(f'     GET  /health          — 상태 확인')
    app.run(host='0.0.0.0', port=PORT, debug=False)
