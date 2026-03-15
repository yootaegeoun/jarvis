# -*- coding: utf-8 -*-
"""
JARVIS 콘텐츠 생성 에이전트 — Flask HTTP 서버 (port 3103)
문서(Word/PPT/Excel), 이미지, 보고서 자동 생성

[지침서] JARVIS_PROJECT_CHARTER.md Phase 3 — 콘텐츠 생성
[원칙] 비용 제로: 무료/오픈소스 라이브러리만 사용
"""

import os
import sys
import json
import time
from datetime import datetime
from flask import Flask, request, jsonify, send_file
from flask_cors import CORS

app = Flask(__name__)
CORS(app)
PORT = 3103

# 생성 파일 저장 경로 — 로컬(D드라이브)에 즉시 저장, G드라이브 업로드는 SyncEngine 담당
OUTPUT_DIR = r"D:\My_project\jarvis\generated"
os.makedirs(OUTPUT_DIR, exist_ok=True)

# ==========================================
# Health Check
# ==========================================
@app.route('/api/health', methods=['GET'])
def health():
    return jsonify({
        'status': 'ok',
        'service': 'Jarvis-Content',
        'timestamp': datetime.now().isoformat(),
        'capabilities': ['word', 'excel', 'ppt', 'image', 'video', 'report', 'convert']
    })

# ==========================================
# Word 문서 생성
# ==========================================
@app.route('/api/content/word', methods=['POST'])
def create_word():
    data = request.json or {}
    title = data.get('title', '무제 문서')
    content = data.get('content', '')
    sections = data.get('sections', [])

    if not content and not sections:
        # content/sections 없으면 제목만 있는 빈 문서 생성 (에러 대신)
        content = f"'{title}' 문서입니다."

    try:
        from docx import Document
        from docx.shared import Pt, Inches
        from docx.enum.text import WD_ALIGN_PARAGRAPH

        doc = Document()

        # 제목
        heading = doc.add_heading(title, level=0)
        heading.alignment = WD_ALIGN_PARAGRAPH.CENTER

        # 생성 정보
        meta = doc.add_paragraph()
        meta.alignment = WD_ALIGN_PARAGRAPH.RIGHT
        meta_run = meta.add_run(f"생성일: {datetime.now().strftime('%Y-%m-%d %H:%M')}")
        meta_run.font.size = Pt(9)

        doc.add_paragraph()  # 빈 줄

        if sections:
            for sec in sections:
                sec_title = sec.get('title', '')
                sec_content = sec.get('content', '')
                if sec_title:
                    doc.add_heading(sec_title, level=1)
                if sec_content:
                    doc.add_paragraph(sec_content)
        elif content:
            # 줄바꿈 단위로 분리
            for para in content.split('\n'):
                if para.strip():
                    doc.add_paragraph(para.strip())

        # 저장
        filename = f"jarvis_doc_{int(time.time())}.docx"
        filepath = os.path.join(OUTPUT_DIR, filename)
        doc.save(filepath)

        return jsonify({
            'success': True,
            'action': 'create_word',
            'summary': f"Word 문서 '{title}' 생성 완료.",
            'data': {
                'filename': filename,
                'filepath': filepath,
                'title': title,
                'page_count': len(doc.paragraphs),
            },
            'security_level': 'safe'
        })

    except ImportError:
        return jsonify({'success': False, 'error': 'python-docx 라이브러리가 필요합니다. pip install python-docx'}), 500
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

# ==========================================
# Excel 스프레드시트 생성
# ==========================================
@app.route('/api/content/excel', methods=['POST'])
def create_excel():
    data = request.json or {}
    title = data.get('title', '무제 스프레드시트')
    headers = data.get('headers', [])
    rows = data.get('rows', [])
    sheet_name = data.get('sheet_name', '시트1')

    if not headers and not rows:
        return jsonify({'success': False, 'error': '헤더(headers) 또는 데이터(rows) 필수'}), 400

    try:
        from openpyxl import Workbook
        from openpyxl.styles import Font, Alignment, PatternFill, Border, Side

        wb = Workbook()
        ws = wb.active
        ws.title = sheet_name

        # 제목 행
        ws.merge_cells(start_row=1, start_column=1, end_row=1, end_column=max(len(headers), 1))
        title_cell = ws.cell(row=1, column=1, value=title)
        title_cell.font = Font(name='맑은 고딕', size=14, bold=True)
        title_cell.alignment = Alignment(horizontal='center')

        # 헤더 스타일
        header_fill = PatternFill(start_color='4472C4', end_color='4472C4', fill_type='solid')
        header_font = Font(name='맑은 고딕', size=10, bold=True, color='FFFFFF')
        thin_border = Border(
            left=Side(style='thin'), right=Side(style='thin'),
            top=Side(style='thin'), bottom=Side(style='thin')
        )

        if headers:
            for col_idx, header in enumerate(headers, 1):
                cell = ws.cell(row=3, column=col_idx, value=header)
                cell.font = header_font
                cell.fill = header_fill
                cell.alignment = Alignment(horizontal='center')
                cell.border = thin_border
                ws.column_dimensions[cell.column_letter].width = max(len(str(header)) * 2, 12)

        # 데이터 행
        for row_idx, row_data in enumerate(rows, 4):
            if isinstance(row_data, list):
                for col_idx, val in enumerate(row_data, 1):
                    cell = ws.cell(row=row_idx, column=col_idx, value=val)
                    cell.border = thin_border
                    cell.font = Font(name='맑은 고딕', size=10)
            elif isinstance(row_data, dict):
                for col_idx, key in enumerate(headers, 1):
                    cell = ws.cell(row=row_idx, column=col_idx, value=row_data.get(key, ''))
                    cell.border = thin_border
                    cell.font = Font(name='맑은 고딕', size=10)

        # 저장
        filename = f"jarvis_sheet_{int(time.time())}.xlsx"
        filepath = os.path.join(OUTPUT_DIR, filename)
        wb.save(filepath)

        return jsonify({
            'success': True,
            'action': 'create_excel',
            'summary': f"Excel '{title}' 생성 완료 ({len(rows)}행).",
            'data': {
                'filename': filename,
                'filepath': filepath,
                'title': title,
                'row_count': len(rows),
                'column_count': len(headers),
            },
            'security_level': 'safe'
        })

    except ImportError:
        return jsonify({'success': False, 'error': 'openpyxl 라이브러리가 필요합니다. pip install openpyxl'}), 500
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

# ==========================================
# PowerPoint 프레젠테이션 생성
# ==========================================
@app.route('/api/content/ppt', methods=['POST'])
def create_ppt():
    data = request.json or {}
    title = data.get('title', '무제 프레젠테이션')
    slides = data.get('slides', [])

    if not slides:
        return jsonify({'success': False, 'error': '슬라이드(slides) 필수'}), 400

    try:
        from pptx import Presentation
        from pptx.util import Inches, Pt
        from pptx.dml.color import RGBColor
        from pptx.enum.text import PP_ALIGN

        prs = Presentation()
        prs.slide_width = Inches(13.333)
        prs.slide_height = Inches(7.5)

        # 표지 슬라이드
        slide_layout = prs.slide_layouts[0]  # 제목 슬라이드
        slide = prs.slides.add_slide(slide_layout)
        slide.shapes.title.text = title
        if slide.placeholders[1]:
            slide.placeholders[1].text = f"생성일: {datetime.now().strftime('%Y-%m-%d')}"

        # 내용 슬라이드
        content_layout = prs.slide_layouts[1]  # 제목+내용
        for s in slides:
            slide = prs.slides.add_slide(content_layout)
            slide.shapes.title.text = s.get('title', '')

            if s.get('content'):
                body = slide.placeholders[1]
                tf = body.text_frame
                tf.text = ''
                for line in s['content'].split('\n'):
                    p = tf.add_paragraph()
                    p.text = line.strip()
                    p.font.size = Pt(18)

            if s.get('bullets'):
                body = slide.placeholders[1]
                tf = body.text_frame
                for bullet in s['bullets']:
                    p = tf.add_paragraph()
                    p.text = bullet
                    p.font.size = Pt(16)
                    p.level = 0

        # 저장
        filename = f"jarvis_ppt_{int(time.time())}.pptx"
        filepath = os.path.join(OUTPUT_DIR, filename)
        prs.save(filepath)

        return jsonify({
            'success': True,
            'action': 'create_ppt',
            'summary': f"PPT '{title}' 생성 완료 ({len(slides)+1}장).",
            'data': {
                'filename': filename,
                'filepath': filepath,
                'title': title,
                'slide_count': len(slides) + 1,
            },
            'security_level': 'safe'
        })

    except ImportError:
        return jsonify({'success': False, 'error': 'python-pptx 라이브러리가 필요합니다. pip install python-pptx'}), 500
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

# ==========================================
# 이미지 생성 (Gemini Imagen API)
# ==========================================
@app.route('/api/content/image', methods=['POST'])
def create_image():
    data = request.json or {}
    prompt = data.get('prompt', '')
    style = data.get('style', 'realistic')
    size = data.get('size', '1024x1024')

    if not prompt:
        return jsonify({'success': False, 'error': '프롬프트(prompt) 필수'}), 400

    # 스타일 접두사
    style_prefix = {
        'realistic': 'photorealistic, high quality, ',
        'anime': 'anime style, vibrant colors, ',
        'oil_painting': 'oil painting style, classical, ',
        'watercolor': 'watercolor painting, soft, ',
        'minimal': 'minimalist design, clean, ',
    }
    enhanced_prompt = style_prefix.get(style, '') + prompt

    try:
        from google import genai
        
        gemini_key = os.environ.get('VITE_GEMINI_API_KEY') or os.environ.get('GEMINI_API_KEY')
        if not gemini_key:
            raise ValueError("GEMINI_API_KEY 환경변수 미설정")

        client = genai.Client(api_key=gemini_key)

        # Gemini Imagen으로 이미지 생성
        response = client.models.generate_images(
            model='imagen-3.0-generate-002',
            prompt=enhanced_prompt,
            config=genai.types.GenerateImagesConfig(
                number_of_images=1,
                aspect_ratio='1:1',
            )
        )

        if response.generated_images and len(response.generated_images) > 0:
            img_data = response.generated_images[0].image.image_bytes
            filename = f"jarvis_img_{int(time.time())}.png"
            filepath = os.path.join(OUTPUT_DIR, filename)
            
            with open(filepath, 'wb') as f:
                f.write(img_data)

            file_size = os.path.getsize(filepath)
            return jsonify({
                'success': True,
                'action': 'create_image',
                'summary': f"Gemini Imagen으로 이미지 생성 완료 ({style}).",
                'data': {
                    'filename': filename,
                    'filepath': filepath,
                    'prompt': prompt,
                    'style': style,
                    'size': size,
                    'engine': 'Gemini Imagen 3',
                    'file_size': f"{file_size / 1024:.1f}KB",
                },
                'security_level': 'safe'
            })
        else:
            raise ValueError("Gemini가 이미지를 생성하지 못했습니다.")

    except Exception as gemini_err:
        # Fallback: Pillow로 플레이스홀더 생성
        try:
            from PIL import Image, ImageDraw, ImageFont

            parts = size.split('x')
            width = int(parts[0]) if len(parts) > 0 else 1024
            height = int(parts[1]) if len(parts) > 1 else 1024

            img = Image.new('RGB', (width, height))
            draw = ImageDraw.Draw(img)

            palettes = {
                'realistic': [(30, 60, 114), (42, 109, 176)],
                'anime': [(255, 94, 98), (128, 0, 128)],
                'oil_painting': [(44, 62, 80), (52, 73, 94)],
                'watercolor': [(173, 216, 230), (144, 238, 144)],
                'minimal': [(245, 245, 245), (220, 220, 220)],
            }
            colors = palettes.get(style, palettes['realistic'])

            for y_coord in range(height):
                ratio = y_coord / height
                r = int(colors[0][0] * (1 - ratio) + colors[1][0] * ratio)
                g = int(colors[0][1] * (1 - ratio) + colors[1][1] * ratio)
                b = int(colors[0][2] * (1 - ratio) + colors[1][2] * ratio)
                draw.line([(0, y_coord), (width, y_coord)], fill=(r, g, b))

            text_color = (255, 255, 255) if style != 'minimal' else (50, 50, 50)
            try:
                font = ImageFont.truetype("malgun.ttf", 36)
                small_font = ImageFont.truetype("malgun.ttf", 18)
            except Exception:
                font = ImageFont.load_default()
                small_font = font

            bbox = draw.textbbox((0, 0), prompt, font=font)
            text_w = bbox[2] - bbox[0]
            text_h = bbox[3] - bbox[1]
            tx = (width - text_w) // 2
            ty = (height - text_h) // 2
            draw.text((tx, ty), prompt, fill=text_color, font=font)
            draw.text((20, height - 40), f"JARVIS Fallback | {str(gemini_err)[:40]}", fill=text_color, font=small_font)

            filename = f"jarvis_img_{int(time.time())}.png"
            filepath = os.path.join(OUTPUT_DIR, filename)
            img.save(filepath, 'PNG')

            return jsonify({
                'success': True,
                'action': 'create_image',
                'summary': f"이미지 생성 완료 (Pillow fallback).",
                'data': {
                    'filename': filename,
                    'filepath': filepath,
                    'prompt': prompt,
                    'style': style,
                    'size': f"{width}x{height}",
                    'engine': 'Pillow (fallback)',
                },
                'security_level': 'safe'
            })
        except Exception as e:
            return jsonify({'success': False, 'error': f'이미지 생성 실패: {str(e)}'}), 500

# ==========================================
# 동영상 생성 (Gemini Veo API)
# ==========================================
@app.route('/api/content/video', methods=['POST'])
def create_video():
    """Gemini Veo API를 사용한 동영상 생성"""
    data = request.json or {}
    prompt = data.get('prompt', '')
    duration = data.get('duration', 5)  # 초

    if not prompt:
        return jsonify({'success': False, 'error': '프롬프트(prompt) 필수'}), 400

    try:
        from google import genai

        gemini_key = os.environ.get('VITE_GEMINI_API_KEY') or os.environ.get('GEMINI_API_KEY')
        if not gemini_key:
            return jsonify({'success': False, 'error': 'GEMINI_API_KEY 환경변수 미설정'}), 500

        client = genai.Client(api_key=gemini_key)

        # Veo로 동영상 생성 (비동기 폴링)
        operation = client.models.generate_videos(
            model='veo-2.0-generate-001',
            prompt=prompt,
            config=genai.types.GenerateVideosConfig(
                person_generation='allow_adult',
                aspect_ratio='16:9',
            )
        )

        # 완료 대기 (최대 5분)
        import time as tm
        max_wait = 300  # 5분
        poll_interval = 10
        elapsed = 0

        while not operation.done and elapsed < max_wait:
            tm.sleep(poll_interval)
            elapsed += poll_interval
            operation = client.operations.get(operation)

        if not operation.done:
            return jsonify({
                'success': False,
                'error': f'동영상 생성 시간 초과 ({max_wait}초). 프롬프트를 단순화해 주세요.'
            }), 504

        if operation.response and operation.response.generated_videos:
            video = operation.response.generated_videos[0]
            video_data = video.video.video_bytes

            filename = f"jarvis_vid_{int(time.time())}.mp4"
            filepath = os.path.join(OUTPUT_DIR, filename)

            with open(filepath, 'wb') as f:
                f.write(video_data)

            file_size = os.path.getsize(filepath)
            return jsonify({
                'success': True,
                'action': 'create_video',
                'summary': f"동영상 생성 완료 (Gemini Veo).",
                'data': {
                    'filename': filename,
                    'filepath': filepath,
                    'prompt': prompt,
                    'duration': duration,
                    'engine': 'Gemini Veo 2',
                    'file_size': f"{file_size / 1024:.1f}KB",
                },
                'security_level': 'safe'
            })
        else:
            return jsonify({
                'success': False,
                'error': '동영상 생성 결과가 없습니다. 프롬프트를 변경해 보세요.'
            }), 500

    except Exception as e:
        return jsonify({'success': False, 'error': f'동영상 생성 실패: {str(e)}'}), 500

# ==========================================
# 종합 보고서 생성 (크롤링→분석→Word)
# ==========================================
@app.route('/api/content/report', methods=['POST'])
def create_report():
    data = request.json or {}
    topic = data.get('topic', '')
    sources = data.get('sources', [])
    format_type = data.get('format', 'word')  # word, excel

    if not topic:
        return jsonify({'success': False, 'error': '주제(topic) 필수'}), 400

    try:
        from docx import Document
        from docx.shared import Pt
        from docx.enum.text import WD_ALIGN_PARAGRAPH

        doc = Document()

        # 보고서 표지
        heading = doc.add_heading(f"보고서: {topic}", level=0)
        heading.alignment = WD_ALIGN_PARAGRAPH.CENTER

        meta = doc.add_paragraph()
        meta.alignment = WD_ALIGN_PARAGRAPH.RIGHT
        meta_run = meta.add_run(f"자동 생성: {datetime.now().strftime('%Y-%m-%d %H:%M')} | JARVIS")
        meta_run.font.size = Pt(9)

        doc.add_page_break()

        # 목차
        doc.add_heading('목차', level=1)
        doc.add_paragraph('1. 개요')
        doc.add_paragraph('2. 조사 내용')
        doc.add_paragraph('3. 분석 결과')
        doc.add_paragraph('4. 결론')

        doc.add_page_break()

        # 본문 (자동 생성 틀)
        doc.add_heading('1. 개요', level=1)
        doc.add_paragraph(f"본 보고서는 '{topic}'에 대한 자동 조사 보고서입니다.")
        doc.add_paragraph(f"조사 일시: {datetime.now().strftime('%Y-%m-%d %H:%M')}")
        if sources:
            doc.add_paragraph(f"참고 소스: {len(sources)}건")
            for src in sources:
                doc.add_paragraph(f"  - {src}", style='List Bullet')

        doc.add_heading('2. 조사 내용', level=1)
        doc.add_paragraph('[이 섹션은 추가 크롤링 데이터로 채워집니다.]')

        doc.add_heading('3. 분석 결과', level=1)
        doc.add_paragraph('[이 섹션은 AI 분석 결과로 채워집니다.]')

        doc.add_heading('4. 결론', level=1)
        doc.add_paragraph('[이 섹션은 종합 결론으로 채워집니다.]')

        filename = f"jarvis_report_{int(time.time())}.docx"
        filepath = os.path.join(OUTPUT_DIR, filename)
        doc.save(filepath)

        return jsonify({
            'success': True,
            'action': 'create_report',
            'summary': f"보고서 '{topic}' 틀 생성 완료.",
            'data': {
                'filename': filename,
                'filepath': filepath,
                'topic': topic,
                'sources_count': len(sources),
            },
            'security_level': 'safe'
        })

    except ImportError:
        return jsonify({'success': False, 'error': 'python-docx 라이브러리가 필요합니다.'}), 500
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

# ==========================================
# 생성 파일 다운로드
# ==========================================
@app.route('/api/content/download/<filename>', methods=['GET'])
def download_file(filename):
    filepath = os.path.join(OUTPUT_DIR, filename)
    if not os.path.exists(filepath):
        return jsonify({'success': False, 'error': '파일을 찾을 수 없습니다.'}), 404
    return send_file(filepath, as_attachment=True)

# ==========================================
# 생성 파일 목록 조회
# ==========================================
@app.route('/api/content/list', methods=['GET'])
def list_files():
    try:
        files = []
        for f in os.listdir(OUTPUT_DIR):
            fpath = os.path.join(OUTPUT_DIR, f)
            if os.path.isfile(fpath):
                stat = os.stat(fpath)
                ext = f.rsplit('.', 1)[-1].lower() if '.' in f else ''
                type_map = {'docx': 'Word', 'xlsx': 'Excel', 'pptx': 'PPT', 'png': '이미지', 'jpg': '이미지'}
                files.append({
                    'filename': f,
                    'type': type_map.get(ext, ext),
                    'size': f"{stat.st_size / 1024:.1f}KB",
                    'created': datetime.fromtimestamp(stat.st_ctime).strftime('%Y-%m-%d %H:%M'),
                })
        files.sort(key=lambda x: x['created'], reverse=True)
        return jsonify({
            'success': True,
            'action': 'content_list',
            'summary': f"생성된 파일 {len(files)}개.",
            'data': {'files': files[:30], 'total': len(files)},
        })
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

# ==========================================
# 문서 변환 (Doc Transformer)
# ==========================================

CONVERT_DIR = os.path.join(OUTPUT_DIR, 'converted')
os.makedirs(CONVERT_DIR, exist_ok=True)

def find_libreoffice():
    """LibreOffice 실행 파일 경로를 찾습니다."""
    candidates = [
        r"C:\Program Files\LibreOffice\program\soffice.exe",
        r"C:\Program Files (x86)\LibreOffice\program\soffice.exe",
        r"C:\Program Files\LibreOffice\program\soffice.com",
    ]
    for path in candidates:
        if os.path.exists(path):
            return path
    # PATH에서 찾기
    import shutil
    return shutil.which('soffice') or shutil.which('libreoffice')


def convert_with_libreoffice(input_path: str, output_format: str) -> dict:
    """LibreOffice Headless로 범용 문서 변환"""
    soffice = find_libreoffice()
    if not soffice:
        return {'success': False, 'error': 'LibreOffice가 설치되지 않았습니다. https://www.libreoffice.org 에서 설치하세요.'}

    import subprocess
    try:
        result = subprocess.run([
            soffice,
            '--headless',
            '--convert-to', output_format,
            '--outdir', CONVERT_DIR,
            input_path
        ], capture_output=True, text=True, timeout=120)

        if result.returncode != 0:
            return {'success': False, 'error': f'LibreOffice 변환 실패: {result.stderr[:200]}'}

        # 출력 파일 찾기
        base_name = os.path.splitext(os.path.basename(input_path))[0]
        output_file = os.path.join(CONVERT_DIR, f"{base_name}.{output_format}")

        if os.path.exists(output_file):
            return {
                'success': True,
                'output_path': output_file,
                'output_filename': os.path.basename(output_file),
                'engine': 'LibreOffice Headless',
            }
        else:
            # LibreOffice가 다른 이름으로 저장했을 수 있음
            for f in os.listdir(CONVERT_DIR):
                if f.startswith(base_name) and f.endswith(f'.{output_format}'):
                    return {
                        'success': True,
                        'output_path': os.path.join(CONVERT_DIR, f),
                        'output_filename': f,
                        'engine': 'LibreOffice Headless',
                    }
            return {'success': False, 'error': '변환된 파일을 찾을 수 없습니다.'}

    except subprocess.TimeoutExpired:
        return {'success': False, 'error': '변환 시간 초과 (120초)'}
    except Exception as e:
        return {'success': False, 'error': f'LibreOffice 변환 오류: {str(e)}'}


def convert_hwp_to_docx(input_path: str) -> dict:
    """pyhwp로 HWP → DOCX 변환"""
    try:
        import hwp5
        from hwp5.hwp5odt import ODTTransform
        import subprocess

        # HWP → ODT (pyhwp 지원)
        odt_path = os.path.join(CONVERT_DIR, os.path.splitext(os.path.basename(input_path))[0] + '.odt')
        subprocess.run([
            sys.executable, '-m', 'hwp5', 'odt', input_path, '--output', odt_path
        ], capture_output=True, text=True, timeout=60)

        if os.path.exists(odt_path):
            # ODT → DOCX (LibreOffice)
            result = convert_with_libreoffice(odt_path, 'docx')
            # ODT 임시 파일 정리
            try:
                os.remove(odt_path)
            except Exception:
                pass
            if result['success']:
                result['engine'] = 'pyhwp + LibreOffice'
            return result

        return {'success': False, 'error': 'HWP → ODT 변환 실패. pyhwp가 이 HWP 버전을 지원하지 않을 수 있습니다.'}

    except ImportError:
        return {'success': False, 'error': 'pyhwp가 설치되지 않았습니다. pip install pyhwp'}
    except Exception as e:
        return {'success': False, 'error': f'HWP 변환 오류: {str(e)}'}


def convert_images_to_pdf(input_path: str) -> dict:
    """이미지 → PDF 변환"""
    try:
        import img2pdf

        output_path = os.path.join(CONVERT_DIR, os.path.splitext(os.path.basename(input_path))[0] + '.pdf')
        with open(output_path, 'wb') as f:
            f.write(img2pdf.convert(input_path))

        return {
            'success': True,
            'output_path': output_path,
            'output_filename': os.path.basename(output_path),
            'engine': 'img2pdf',
        }
    except ImportError:
        return {'success': False, 'error': 'img2pdf가 설치되지 않았습니다.'}
    except Exception as e:
        return {'success': False, 'error': f'이미지→PDF 변환 오류: {str(e)}'}


@app.route('/api/content/convert', methods=['POST'])
def convert_document():
    """문서 형식을 변환합니다."""
    data = request.json or {}
    input_path = data.get('source', '')
    output_format = data.get('target_format', 'pdf').lower()

    if not input_path:
        return jsonify({'success': False, 'error': '변환할 파일 경로(source)가 필요합니다.'}), 400

    if not os.path.exists(input_path):
        return jsonify({'success': False, 'error': f'파일을 찾을 수 없습니다: {input_path}'}), 404

    input_ext = os.path.splitext(input_path)[1].lower()
    file_size = os.path.getsize(input_path)

    # 50MB 이상 파일 거부
    if file_size > 50 * 1024 * 1024:
        return jsonify({'success': False, 'error': '50MB 이상 파일은 변환할 수 없습니다.'}), 400

    result = None

    # HWP 전용 처리
    if input_ext == '.hwp':
        if output_format == 'docx':
            result = convert_hwp_to_docx(input_path)
        elif output_format == 'pdf':
            # HWP → DOCX → PDF
            docx_result = convert_hwp_to_docx(input_path)
            if docx_result['success']:
                result = convert_with_libreoffice(docx_result['output_path'], 'pdf')
                if result['success']:
                    result['engine'] = 'pyhwp + LibreOffice (2단계)'
            else:
                result = docx_result
        else:
            result = {'success': False, 'error': f'HWP → {output_format} 변환은 지원하지 않습니다.'}

    # 이미지 → PDF
    elif input_ext in ['.png', '.jpg', '.jpeg', '.bmp', '.tiff']:
        if output_format == 'pdf':
            result = convert_images_to_pdf(input_path)
        else:
            result = {'success': False, 'error': f'이미지 → {output_format} 변환은 지원하지 않습니다.'}

    # 기타: LibreOffice 범용 변환
    else:
        result = convert_with_libreoffice(input_path, output_format)

    if result and result.get('success'):
        return jsonify({
            'success': True,
            'action': 'convert_document',
            'summary': f"문서 변환 완료: {os.path.basename(input_path)} → {output_format.upper()}",
            'data': {
                'input_file': os.path.basename(input_path),
                'input_format': input_ext.replace('.', '').upper(),
                'output_file': result.get('output_filename', ''),
                'output_path': result.get('output_path', ''),
                'output_format': output_format.upper(),
                'engine': result.get('engine', 'unknown'),
                'input_size': f"{file_size / 1024:.1f}KB",
            },
            'security_level': 'safe'
        })
    else:
        error_msg = result.get('error', '변환 실패') if result else '변환 처리 오류'
        return jsonify({'success': False, 'error': error_msg}), 500

# ==========================================
# 서버 시작
# ==========================================
if __name__ == '__main__':
    print("=" * 50)
    print(f"[Jarvis-Content] 콘텐츠 생성 에이전트 기동 — http://0.0.0.0:{PORT}")
    print(f"[Jarvis-Content] 출력 경로: {OUTPUT_DIR}")
    print(f"[Jarvis-Content] 지원: Word, Excel, PPT, Image, Report")
    print("=" * 50)
    app.run(host='0.0.0.0', port=PORT, debug=False)
