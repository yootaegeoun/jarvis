# JARVIS 프로젝트 지침서 (JARVIS_PROJECT_CHARTER.md)

**[최종 개정일: 2026-03-10]**
**[관리 책임자: 안티(Anti)]**
**[승인권자: 보스(Boss)]**

---

## 철학

> **"사용자는 명령만 한다. 나머지는 JARVIS가 한다."**

---

## 시스템 정의

JARVIS는 자연어 음성 인터페이스 기반의 **완전 자율형 개인 AI 비서 시스템**이다.

| 구성 | 역할 | 기술 |
|------|------|------|
| 🧠 **뇌** (Intelligence) | 명령 이해, 판단, 실행 계획 수립 | Claude/Gemini API |
| 👁️ **눈/귀** (Perception) | 음성인식(STT), 카메라, 웹 크롤링 | Web Speech API, MediaDevices |
| 🤲 **손/발** (Action) | PC 제어, 파일 관리, 웹 조작, 콘텐츠 생성, 에이전트 지휘 | Python, Puppeteer |
| 👄 **입** (Output) | 음성 응답(TTS) | Gemini TTS + 브라우저 TTS |
| 🏠 **몸** (Integration) | 스마트홈 기기 제어 | Home Assistant API |

---

## 핵심 기능 목록

- 자연어 음성 명령으로 PC 전반 제어
- 파일 검색 및 관리 자동화
- 프로그램 설치 및 시스템 설정
- 웹 브라우징, 회원가입, 설정 대행
- 정보 크롤링 및 요약 보고
- 외부 AI 에이전트 지휘 및 명령 위임 (안티 에스컬레이션)
- 스마트홈 기기 음성 제어
- 문서 작성 자동화 (Word, PPT, Excel)
- 이미지 생성 (AI 모델 연동)
- 동영상 생성 (AI 모델 연동)
- 블로그 자동 포스팅 (네이버, 티스토리 등)
- 유튜브 자동 업로드 및 등록 자동화

---

## 2계층 지능 구조

| 계층 | 담당 | 처리 방식 |
|------|------|----------|
| **자비스** | 간단한 작업 | Python 백엔드 직접 실행 |
| **안티** | 복잡한 작업 | 회의실(G-Drive) 기반 에스컬레이션 |

---

## 로드맵

| 단계 | 이름 | 상태 | 핵심 내용 |
|------|------|------|----------|
| Phase 1 | 기초 체력 | ✅ 완료 | PC 파일 관리, 시스템 정보, 앱 실행 |
| Phase 2 | 손/발 확장 | ✅ 완료 | 웹 검색, 크롤링, 웹 자동화, 프로그램 설치, 안티 연동 |
| Phase 3 | 전문 기술 | ✅ 완료 | 문서(Word/Excel/PPT)/이미지/보고서 생성 |
| Phase 4 | 사회 활동 | ✅ 완료 | Gmail, 유튜브 업로드, 티스토리 블로그, SNS |
| Phase 5 | 스마트홈 | ✅ 완료 | Home Assistant 연동: 조명, 가전, 센서, 루틴 |

---

## Phase 1 상세 설계 — PC 기초 제어 ✅ 완료

### 아키텍처

```
보스 (음성/텍스트) → 프론트엔드 → Gemini Function Calling (의도 분석)
    ↓ 일반 대화 → Gemini 답변 (기존 유지)
    ↓ PC 명령 → pcControl.ts (보안 판정) → jarvis_pc_agent.py (실행)
    → 결과 → 보스에게 보고
```

### Gemini Function Calling 도구

| 도구 | 기능 | 매개변수 |
|------|------|---------|
| `pc_file_search` | 파일/폴더 검색 | query, path, extension |
| `pc_file_manage` | 이동/복사/삭제/이름변경 | action, source, destination |
| `pc_file_organize` | 폴더 자동 정리 | target_path, strategy, days_old |
| `pc_system_info` | 시스템 정보 조회 | category (cpu/memory/disk/all) |
| `pc_app_control` | 앱 실행/종료/목록 | action, target |
| `pc_cleanup` | 임시파일/캐시 정리 | target, dry_run |

### 보안 4단계

| 등급 | 처리 | 예시 |
|------|------|------|
| 🟢 안전 | 즉시 실행 | 파일 검색, 시스템 정보 조회 |
| 🟡 주의 | 요약 후 자동 진행 | 폴더 정리, 앱 실행 |
| 🔴 위험 | **보스 승인 필수** | 파일 삭제, 프로세스 종료 |
| ⛔ 금지 | **절대 차단** | 시스템 폴더, 헌법 파일 접근 |

### 구현 파일

| 파일 | 내용 | 상태 |
|------|------|------|
| `jarvis_pc_agent.py` | Python PC 서버 (port 3102) | ✅ |
| `toolDefinitions.ts` | Function Calling 도구 6개 | ✅ |
| `pcControl.ts` | 보안 게이트 | ✅ |
| `PcResultCard.tsx` | 결과 카드 UI | ✅ |
| `ApprovalModal.tsx` | 승인 팝업 | ✅ |
| `geminiClient.ts` | generateWithTools 추가 | ✅ |
| `commandOrchestrator.ts` | PC 명령 라우팅 | ✅ |

---

## Phase 2 상세 설계 — 웹 + 자동화

### 아키텍처

```
보스 "OO 검색해줘"
    ↓
Gemini Function Calling → web_search / web_read / web_action / app_install
    ↓
┌─────────────────────────────────────────────────┐
│ webBrowsing.ts (프론트엔드 서비스)                │
│  ├─ 구글 MCP → 검색 결과 반환                    │
│  ├─ Puppeteer MCP → 웹페이지 읽기/조작           │
│  └─ jarvis_pc_agent.py → winget 프로그램 설치     │
└─────────────────────────────────────────────────┘
    ↓
결과 → Gemini 자연어 요약 → 보스에게 보고
```

### 추가 도구 정의

| 도구 | 기능 | 매개변수 |
|------|------|---------|
| `web_search` | 구글 검색 → 결과 요약 | query, limit |
| `web_read` | 웹페이지 내용 읽기/요약 | url |
| `web_action` | 웹 자동화 (로그인/클릭/입력) | url, steps |
| `app_install` | 프로그램 설치/삭제 (winget) | action, package_name |

### 구현 파일

| 구분 | 파일 | 내용 |
|------|------|------|
| 신규 | `src/services/webBrowsing.ts` | 구글 MCP + Puppeteer 통합 |
| 수정 | `toolDefinitions.ts` | 웹 도구 4개 추가 |
| 수정 | `commandOrchestrator.ts` | 웹 명령 라우팅 추가 |
| 수정 | `jarvis_pc_agent.py` | winget 설치/삭제 API 추가 |
| 신규 | `src/services/antiEscalation.ts` | 안티 에스컬레이션 연동 |

### 구현 순서

| 순서 | 작업 |
|------|------|
| 1 | `webBrowsing.ts` — 구글 MCP 연동 |
| 2 | `toolDefinitions.ts` — 웹 도구 추가 |
| 3 | `jarvis_pc_agent.py` — winget API 추가 |
| 4 | `commandOrchestrator.ts` — 웹 라우팅 |
| 5 | `antiEscalation.ts` — 안티 연동 |
| 6 | 통합 테스트 |

---

## Phase 3 상세 설계 — 콘텐츠 생성

### 추가 도구 정의

| 도구 | 기능 | 매개변수 |
|------|------|---------|
| `create_document` | Word/PPT/Excel 생성 | type, title, content |
| `create_image` | AI 이미지 생성 | prompt, style, size |
| `create_video` | AI 동영상 생성 | prompt, duration |
| `create_report` | 크롤링→분석→보고서 | topic, sources |

### 구현 파일

| 구분 | 파일 | 내용 |
|------|------|------|
| 신규 | `jarvis_content_agent.py` | 문서/이미지/영상 생성 Python 서버 |
| 수정 | `toolDefinitions.ts` | 콘텐츠 도구 4개 추가 |
| 수정 | `commandOrchestrator.ts` | 콘텐츠 명령 라우팅 |

### 사용 라이브러리

| 라이브러리 | 용도 | 비용 |
|-----------|------|------|
| `python-docx` | Word 생성 | 무료 |
| `openpyxl` | Excel 생성 | 무료 |
| `python-pptx` | PPT 생성 | 무료 |
| Gemini Imagen | 이미지 생성 | 무료 티어 |

---

## Phase 4 상세 설계 — 플랫폼 자동화

### 추가 도구 정의

| 도구 | 기능 | 매개변수 |
|------|------|---------|
| `blog_post` | 블로그 자동 포스팅 | platform, title, content, tags |
| `youtube_upload` | 유튜브 업로드 | video_path, title, description, tags |
| `sns_post` | SNS 포스팅 | platform, content, images |
| `email_send` | 이메일 발송 | to, subject, body |

### 구현 파일

| 구분 | 파일 | 내용 |
|------|------|------|
| 신규 | `jarvis_social_agent.py` | 블로그/유튜브/SNS/이메일 Python 서버 |
| 수정 | `toolDefinitions.ts` | 소셜 도구 4개 추가 |
| 수정 | `commandOrchestrator.ts` | 소셜 명령 라우팅 |

### 필요 API

| 플랫폼 | API | 비용 |
|--------|-----|------|
| 네이버 블로그 | 네이버 API + Puppeteer | 무료 |
| 티스토리 | 티스토리 Open API | 무료 |
| 유튜브 | YouTube Data API v3 | 무료 |
| Gmail | Gmail API | 무료 |

---

## Phase 5 상세 설계 — 스마트홈

### 추가 도구 정의

| 도구 | 기능 | 매개변수 |
|------|------|---------|
| `smart_light` | 조명 제어 | room, action, brightness |
| `smart_device` | 가전 제어 | device, action, value |
| `smart_sensor` | 센서 조회 | sensor_type, room |
| `smart_routine` | 루틴 실행 | routine_name |

### 구현 파일

| 구분 | 파일 | 내용 |
|------|------|------|
| 신규 | `jarvis_home_agent.py` | Home Assistant 연동 Python 서버 |
| 수정 | `toolDefinitions.ts` | 스마트홈 도구 4개 추가 |
| 수정 | `commandOrchestrator.ts` | 스마트홈 라우팅 |

### 필요 장비

| 장비 | 역할 | 비용 |
|------|------|------|
| Home Assistant | IoT 허브 (오픈소스) | 무료 |
| 라즈베리파이/NAS | HA 실행 기기 | 보유 시 무료 |
| IoT 기기 | 조명/센서/가전 | 기기별 상이 |

---

## 서비스 포트 규정

> 헌법 v3.2 포트 규정 준수 — 자비스 블록: **3100~3199**

| 서비스 | 포트 | PM2 이름 | Phase |
|--------|------|---------|-------|
| Jarvis Vite (FE) | 3100 | Jarvis-Engine | 기존 ✅ |
| Jarvis-Data | 3101 | Jarvis-Data | 기존 ✅ |
| Jarvis-PC | 3102 | Jarvis-PC | Phase 1 ✅ |
| Jarvis-Content | 3103 | Jarvis-Content | Phase 3 ✅ |
| Jarvis-Social | 3104 | Jarvis-Social | Phase 4 ✅ |
| Jarvis-Home | 3105 | Jarvis-Home | Phase 5 ✅ |
| Jarvis-Web | 3106 | Jarvis-Web | Phase 2+ ✅ |

---

## 안티 기동 프로토콜

1. 자비스 관련 작업 착수 전 본 지침서(`JARVIS_PROJECT_CHARTER.md`) 복기
2. 운영 헌법(`ANTI_AGENT_CHARTER.md`) 보안 원칙 확인
3. 현재 Phase 진행 상태 확인 후 작업 개시
4. **반드시 보스에게 보고 → 승인 후 실행**



