# JARVIS AI ASSISTANT - Local Setup Guide

이 프로젝트는 `D:\My_project\jarvis` 경로에서 실행되도록 최적화되었습니다. 로컬 환경에서 자비스를 실행하기 위한 단계별 안내입니다.

## 1. 필수 요구 사항
- **Node.js**: v18.0.0 이상 설치 필요
- **npm**: Node.js와 함께 설치됨

## 2. 로컬 설치 및 실행 방법

1. **폴더 생성 및 이동**:
   ```bash
   mkdir -p D:\My_project\jarvis
   cd D:\My_project\jarvis
   ```

2. **의존성 설치**:
   ```bash
   npm install
   ```

3. **환경 변수 설정**:
   - 프로젝트 루트에 `.env` 파일을 생성합니다.
   - 아래 내용을 입력하고 본인의 Gemini API Key를 넣으세요.
   ```env
   GEMINI_API_KEY=your_actual_api_key_here
   VITE_APP_URL=http://jarvis.taeguni.com
   PORT=3001
   ```

4. **개발 서버 실행**:
   ```bash
   npm run dev -- --port 3001
   ```
   - 실행 후 브라우저에서 `http://jarvis.taeguni.com` 또는 `http://localhost:3001`으로 접속하십시오.

## 3. 프로젝트 구조
- `/src`: 프론트엔드 소스 코드 (React + Tailwind CSS)
- `/public`: 정적 자산 (아이콘 등)
- `package.json`: 프로젝트 설정 및 의존성 관리

## 4. 주요 기능
- **다크/라이트 모드**: 사이드바 하단에서 전환 가능
- **카메라/음성 분석**: 실시간 멀티모달 AI 분석 지원
- **브랜드 아이덴티티**: JARVIS 공식 가이드라인 준수

---
**보스, 모든 준비가 완료되었습니다. 로컬 환경에서도 최상의 성능을 발휘하도록 구성했습니다.**
