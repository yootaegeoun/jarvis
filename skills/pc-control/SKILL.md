---
name: PC 제어
description: 파일 관리, 앱 제어, 시스템 정보 조회 등 PC 제어를 수행합니다
tools: [pc_file_search, pc_file_manage, pc_file_organize, pc_system_info, pc_app_control, pc_cleanup]
trigger: [파일, 폴더, 앱, 프로그램, 시스템, 디스크, 정리, 삭제, 복사, 이동, 열어, 닫아, 실행]
---

## 수행 방법
1. 파일/폴더 작업: pc_file_manage (생성, 복사, 이동, 삭제)
2. 파일 검색: pc_file_search (이름, 확장자, 경로로 검색)
3. 앱 제어: pc_app_control (실행, 종료, 목록)
4. 시스템 정보: pc_system_info (CPU, 메모리, 디스크)
5. 정리: pc_cleanup (임시 파일, 캐시 정리)

## 보안 규칙
- ⛔ 보호 경로(ANTI_AGENT_CHARTER.md, IP_Fortress.env, Windows 시스템 폴더) 접근 금지
- 🔴 삭제/프로세스 종료는 반드시 보스 승인 후 실행
- 정리(cleanup)는 먼저 dry_run으로 미리보기 제공
