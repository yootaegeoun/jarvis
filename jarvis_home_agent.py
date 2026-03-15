# -*- coding: utf-8 -*-
"""
JARVIS 홈 에이전트 — Flask HTTP 서버 (port 3105)
Home Assistant REST API 연동을 통한 스마트홈 제어

[지침서] JARVIS_PROJECT_CHARTER.md Phase 5 — 스마트홈
[원칙] 비용 제로: Home Assistant(오픈소스) + REST API
[보안] HA Long-Lived Access Token은 금고(G드라이브)에 저장
"""

import os
import json
from datetime import datetime
from flask import Flask, request, jsonify
from flask_cors import CORS

app = Flask(__name__)
CORS(app)
PORT = 3105

# Home Assistant 설정 (금고에서 로드)
TOKEN_DIR = r"G:\내 드라이브\My_project\jarvis\tokens"
HA_CONFIG_PATH = os.path.join(TOKEN_DIR, 'home_assistant.json')

def get_ha_config():
    """Home Assistant 접속 정보 로드"""
    if not os.path.exists(HA_CONFIG_PATH):
        return None, None
    with open(HA_CONFIG_PATH, 'r', encoding='utf-8') as f:
        config = json.load(f)
    return config.get('url', 'http://homeassistant.local:8123'), config.get('token', '')

def ha_headers():
    """HA API 인증 헤더"""
    _, token = get_ha_config()
    return {
        'Authorization': f'Bearer {token}',
        'Content-Type': 'application/json',
    }

def ha_request(method, path, data=None):
    """Home Assistant REST API 호출"""
    import requests as req
    url, _ = get_ha_config()
    if not url:
        raise ConnectionError('Home Assistant 설정 파일이 없습니다.')
    full_url = f"{url}/api/{path}"
    resp = req.request(method, full_url, headers=ha_headers(), json=data, timeout=10)
    resp.raise_for_status()
    return resp.json() if resp.text else {}

# ==========================================
# Health Check
# ==========================================
@app.route('/api/health', methods=['GET'])
def health():
    ha_url, ha_token = get_ha_config()
    ha_connected = False
    if ha_url and ha_token:
        try:
            import requests as req
            resp = req.get(f"{ha_url}/api/", headers=ha_headers(), timeout=5)
            ha_connected = resp.status_code == 200
        except Exception:
            pass

    return jsonify({
        'status': 'ok',
        'service': 'Jarvis-Home',
        'timestamp': datetime.now().isoformat(),
        'capabilities': ['light', 'device', 'sensor', 'routine'],
        'home_assistant': {
            'configured': bool(ha_url and ha_token),
            'connected': ha_connected,
            'url': ha_url or 'N/A',
        }
    })

# ==========================================
# 조명 제어 (smart_light)
# ==========================================
@app.route('/api/home/light', methods=['POST'])
def control_light():
    """조명 켜기/끄기/밝기 조절"""
    data = request.json or {}
    room = data.get('room', '')
    action = data.get('action', 'toggle')  # on, off, toggle
    brightness = data.get('brightness', None)  # 0~255

    if not room:
        return jsonify({'success': False, 'error': '방 이름(room) 필수'}), 400

    try:
        # room → entity_id 매핑 (HA 엔티티 자동 검색)
        entity_id = _find_entity(room, 'light')
        if not entity_id:
            return jsonify({'success': False, 'error': f'조명을 찾을 수 없습니다: {room}'}), 404

        # 서비스 호출
        service = f"light/turn_{action}" if action in ('on', 'off') else 'light/toggle'
        service_data = {'entity_id': entity_id}
        if brightness is not None and action == 'on':
            service_data['brightness'] = min(255, max(0, int(brightness)))

        ha_request('POST', f"services/{service}", service_data)

        return jsonify({
            'success': True,
            'action': 'smart_light',
            'summary': f"💡 {room} 조명 {action} 완료",
            'data': {
                'entity_id': entity_id,
                'room': room,
                'action': action,
                'brightness': brightness,
                'executed_at': datetime.now().isoformat(),
            }
        })
    except ConnectionError as e:
        return jsonify({'success': False, 'error': str(e)}), 500
    except Exception as e:
        return jsonify({'success': False, 'error': f'조명 제어 실패: {str(e)}'}), 500

# ==========================================
# 가전 제어 (smart_device)
# ==========================================
@app.route('/api/home/device', methods=['POST'])
def control_device():
    """가전(스위치/선풍기/에어컨 등) 제어"""
    data = request.json or {}
    device = data.get('device', '')
    action = data.get('action', 'toggle')  # on, off, toggle
    value = data.get('value', None)

    if not device:
        return jsonify({'success': False, 'error': '기기 이름(device) 필수'}), 400

    try:
        # device → entity_id (switch, fan, climate 등 검색)
        entity_id = _find_entity(device, 'switch') or \
                    _find_entity(device, 'fan') or \
                    _find_entity(device, 'climate')

        if not entity_id:
            return jsonify({'success': False, 'error': f'기기를 찾을 수 없습니다: {device}'}), 404

        domain = entity_id.split('.')[0]

        if domain == 'climate' and value:
            # 에어컨/난방 온도 설정
            ha_request('POST', f"services/climate/set_temperature", {
                'entity_id': entity_id,
                'temperature': float(value),
            })
            summary = f"🌡️ {device} 온도 {value}도 설정"
        else:
            service = f"{domain}/turn_{action}" if action in ('on', 'off') else f"{domain}/toggle"
            ha_request('POST', f"services/{service}", {'entity_id': entity_id})
            summary = f"🔌 {device} {action} 완료"

        return jsonify({
            'success': True,
            'action': 'smart_device',
            'summary': summary,
            'data': {
                'entity_id': entity_id,
                'device': device,
                'action': action,
                'value': value,
                'executed_at': datetime.now().isoformat(),
            }
        })
    except ConnectionError as e:
        return jsonify({'success': False, 'error': str(e)}), 500
    except Exception as e:
        return jsonify({'success': False, 'error': f'기기 제어 실패: {str(e)}'}), 500

# ==========================================
# 센서 조회 (smart_sensor)
# ==========================================
@app.route('/api/home/sensor', methods=['POST'])
def read_sensor():
    """온도/습도/조도 등 센서 데이터 조회"""
    data = request.json or {}
    sensor_type = data.get('sensor_type', '')  # temperature, humidity, illuminance
    room = data.get('room', '')

    try:
        # 모든 센서 상태 가져오기
        states = ha_request('GET', 'states')
        results = []

        for state in states:
            eid = state.get('entity_id', '')
            attrs = state.get('attributes', {})
            friendly = attrs.get('friendly_name', eid)

            # 센서 필터링
            if not eid.startswith('sensor.'):
                continue

            # 타입 필터
            if sensor_type:
                device_class = attrs.get('device_class', '')
                if sensor_type.lower() not in device_class.lower() and \
                   sensor_type.lower() not in friendly.lower() and \
                   sensor_type.lower() not in eid.lower():
                    continue

            # 방 필터
            if room and room.lower() not in friendly.lower() and room.lower() not in eid.lower():
                continue

            results.append({
                'entity_id': eid,
                'name': friendly,
                'state': state.get('state', 'N/A'),
                'unit': attrs.get('unit_of_measurement', ''),
                'device_class': attrs.get('device_class', ''),
            })

        if not results:
            keyword = f"{sensor_type} {room}".strip()
            return jsonify({
                'success': True,
                'action': 'smart_sensor',
                'summary': f"🔍 '{keyword}' 관련 센서를 찾지 못했습니다.",
                'data': {'sensors': [], 'count': 0}
            })

        return jsonify({
            'success': True,
            'action': 'smart_sensor',
            'summary': f"📊 센서 {len(results)}개 조회 완료",
            'data': {
                'sensors': results[:20],  # 최대 20개
                'count': len(results),
                'queried_at': datetime.now().isoformat(),
            }
        })
    except ConnectionError as e:
        return jsonify({'success': False, 'error': str(e)}), 500
    except Exception as e:
        return jsonify({'success': False, 'error': f'센서 조회 실패: {str(e)}'}), 500

# ==========================================
# 루틴 실행 (smart_routine)
# ==========================================
@app.route('/api/home/routine', methods=['POST'])
def run_routine():
    """HA 자동화/씬/스크립트 실행"""
    data = request.json or {}
    routine_name = data.get('routine_name', '')

    if not routine_name:
        return jsonify({'success': False, 'error': '루틴 이름(routine_name) 필수'}), 400

    try:
        # 1) 씬(scene) 검색
        entity_id = _find_entity(routine_name, 'scene')
        if entity_id:
            ha_request('POST', 'services/scene/turn_on', {'entity_id': entity_id})
            return jsonify({
                'success': True,
                'action': 'smart_routine',
                'summary': f"🎬 씬 '{routine_name}' 실행 완료",
                'data': {'entity_id': entity_id, 'type': 'scene',
                         'executed_at': datetime.now().isoformat()}
            })

        # 2) 스크립트(script) 검색
        entity_id = _find_entity(routine_name, 'script')
        if entity_id:
            ha_request('POST', f"services/script/turn_on", {'entity_id': entity_id})
            return jsonify({
                'success': True,
                'action': 'smart_routine',
                'summary': f"📜 스크립트 '{routine_name}' 실행 완료",
                'data': {'entity_id': entity_id, 'type': 'script',
                         'executed_at': datetime.now().isoformat()}
            })

        # 3) 자동화(automation) 트리거
        entity_id = _find_entity(routine_name, 'automation')
        if entity_id:
            ha_request('POST', 'services/automation/trigger', {'entity_id': entity_id})
            return jsonify({
                'success': True,
                'action': 'smart_routine',
                'summary': f"⚡ 자동화 '{routine_name}' 트리거 완료",
                'data': {'entity_id': entity_id, 'type': 'automation',
                         'executed_at': datetime.now().isoformat()}
            })

        return jsonify({'success': False, 'error': f"루틴을 찾을 수 없습니다: {routine_name}"}), 404

    except ConnectionError as e:
        return jsonify({'success': False, 'error': str(e)}), 500
    except Exception as e:
        return jsonify({'success': False, 'error': f'루틴 실행 실패: {str(e)}'}), 500

# ==========================================
# 엔티티 검색 유틸리티
# ==========================================
def _find_entity(keyword, domain):
    """
    키워드로 HA 엔티티 검색.
    friendly_name 또는 entity_id에 키워드가 포함된 엔티티를 반환.
    """
    try:
        states = ha_request('GET', 'states')
        keyword_lower = keyword.lower().replace(' ', '_')

        for state in states:
            eid = state.get('entity_id', '')
            if not eid.startswith(f"{domain}."):
                continue
            friendly = state.get('attributes', {}).get('friendly_name', '')

            if keyword_lower in eid.lower() or keyword.lower() in friendly.lower():
                return eid

        return None
    except Exception:
        return None

# ==========================================
# 전체 상태 조회
# ==========================================
@app.route('/api/home/status', methods=['GET'])
def home_status():
    """홈 전체 상태 요약"""
    try:
        states = ha_request('GET', 'states')

        summary = {
            'lights': {'on': 0, 'off': 0, 'total': 0},
            'switches': {'on': 0, 'off': 0, 'total': 0},
            'climate': [],
            'sensors': [],
        }

        for state in states:
            eid = state.get('entity_id', '')
            s = state.get('state', '')
            friendly = state.get('attributes', {}).get('friendly_name', eid)

            if eid.startswith('light.'):
                summary['lights']['total'] += 1
                if s == 'on':
                    summary['lights']['on'] += 1
                else:
                    summary['lights']['off'] += 1

            elif eid.startswith('switch.'):
                summary['switches']['total'] += 1
                if s == 'on':
                    summary['switches']['on'] += 1
                else:
                    summary['switches']['off'] += 1

            elif eid.startswith('climate.'):
                summary['climate'].append({
                    'name': friendly,
                    'state': s,
                    'temperature': state.get('attributes', {}).get('temperature', 'N/A'),
                })

            elif eid.startswith('sensor.'):
                device_class = state.get('attributes', {}).get('device_class', '')
                if device_class in ('temperature', 'humidity'):
                    unit = state.get('attributes', {}).get('unit_of_measurement', '')
                    summary['sensors'].append({
                        'name': friendly,
                        'value': f"{s}{unit}",
                        'type': device_class,
                    })

        # 센서 최대 10개만
        summary['sensors'] = summary['sensors'][:10]

        return jsonify({
            'success': True,
            'action': 'home_status',
            'data': summary,
        })
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

# ==========================================
# 서버 시작
# ==========================================
if __name__ == '__main__':
    print("=" * 50)
    print(f"[Jarvis-Home] 스마트홈 에이전트 기동 — http://0.0.0.0:{PORT}")
    print(f"[Jarvis-Home] HA 설정: {HA_CONFIG_PATH}")
    print(f"[Jarvis-Home] 지원: 조명, 가전, 센서, 루틴")
    print("=" * 50)
    app.run(host='0.0.0.0', port=PORT, debug=False)
