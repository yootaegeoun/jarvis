/**
 * JARVIS PC 제어 — Gemini Function Calling 도구 정의
 * [지침서] JARVIS_PROJECT_CHARTER.md Phase 1
 */

export const pcToolDeclarations = [
    {
        name: 'pc_file_search',
        description: '파일 또는 폴더를 검색합니다. 사용자가 특정 파일을 찾고 싶을 때 사용합니다.',
        parameters: {
            type: 'object',
            properties: {
                query: { type: 'string', description: '검색할 파일명 또는 키워드 (예: "보고서", "pdf")' },
                path: { type: 'string', description: '검색 시작 경로 (생략 시 사용자 홈 폴더)' },
                extension: { type: 'string', description: '확장자 필터 (예: "pdf", "xlsx")' },
            },
            required: ['query'],
        },
    },
    {
        name: 'pc_file_manage',
        description: '파일이나 폴더를 이동, 복사, 삭제, 이름 변경하거나 새 폴더를 생성합니다.',
        parameters: {
            type: 'object',
            properties: {
                action: { type: 'string', enum: ['move', 'copy', 'delete', 'rename', 'create_folder'], description: '수행할 작업' },
                source: { type: 'string', description: '원본 파일/폴더 경로' },
                destination: { type: 'string', description: '대상 경로 (이동/복사/이름변경 시)' },
            },
            required: ['action', 'source'],
        },
    },
    {
        name: 'pc_file_organize',
        description: '폴더를 자동으로 정리합니다. 확장자별 분류, 오래된 파일 탐지, 중복 파일 찾기 등을 수행합니다.',
        parameters: {
            type: 'object',
            properties: {
                target_path: { type: 'string', description: '정리할 폴더 경로' },
                strategy: { type: 'string', enum: ['by_extension', 'find_old', 'find_duplicates'], description: '정리 전략' },
                days_old: { type: 'number', description: '며칠 이상 된 파일을 찾을지(find_old 전략 시)' },
            },
            required: ['target_path'],
        },
    },
    {
        name: 'pc_system_info',
        description: '시스템 정보를 조회합니다. CPU, 메모리, 디스크 용량, 네트워크, 실행 중인 프로세스 정보를 확인합니다.',
        parameters: {
            type: 'object',
            properties: {
                category: { type: 'string', enum: ['cpu', 'memory', 'disk', 'network', 'all', 'processes'], description: '조회할 정보 카테고리' },
            },
            required: ['category'],
        },
    },
    {
        name: 'pc_app_control',
        description: '앱을 실행하거나 프로세스를 종료하거나 실행 중인 프로세스 목록을 확인합니다.',
        parameters: {
            type: 'object',
            properties: {
                action: { type: 'string', enum: ['launch', 'kill', 'list'], description: '수행할 작업' },
                target: { type: 'string', description: '앱 이름 또는 프로세스명 (예: "메모장", "chrome.exe")' },
            },
            required: ['action'],
        },
    },
    {
        name: 'pc_cleanup',
        description: '시스템 정리 및 최적화를 수행합니다. 임시 파일 삭제, 휴지통 비우기 등을 합니다.',
        parameters: {
            type: 'object',
            properties: {
                target: { type: 'string', enum: ['temp_files', 'recycle_bin', 'all'], description: '정리 대상' },
                dry_run: { type: 'boolean', description: 'true면 삭제하지 않고 대상만 보고 (미리보기)' },
            },
            required: ['target'],
        },
    },
    {
        name: 'pc_power',
        description: 'PC 전원을 제어합니다. PC 종료(shutdown), 종료 취소(cancel), WOL로 PC 깨우기(wake), 전원 상태 확인(status)을 수행합니다. "PC 꺼줘", "컴퓨터 종료해", "PC 종료 취소", "컴퓨터 켜줘", "PC 얼마나 켜져있어?" 등을 요청할 때 사용합니다.',
        parameters: {
            type: 'object',
            properties: {
                action: { type: 'string', enum: ['shutdown', 'cancel', 'wake', 'status'], description: '수행할 전원 작업 (shutdown: 종료, cancel: 종료 취소, wake: WOL 깨우기, status: 상태 확인)' },
                delay: { type: 'number', description: 'shutdown 시 대기 시간(초), 기본 60초' },
                force: { type: 'boolean', description: 'true면 즉시 강제 종료 (기본: false)' },
            },
            required: ['action'],
        },
    },
    // ==========================================
    // 🆕 자율 도구: 코드 읽기 / 수정 / 터미널
    // ==========================================
    {
        name: 'code_read',
        description: '파일의 내용을 읽어옵니다. 코드 파일, .env 환경변수 파일, 설정 파일(config, json, yaml), 로그 파일 등 어떤 텍스트 파일이든 읽을 수 있습니다. 사용자가 ".env 파일에서 비밀번호 찾아줘", "설정 파일 열어", "이 파일 보여줘", "코드 확인해봐" 등을 요청할 때 반드시 이 도구를 사용하세요. 절대로 파일 내용을 추측하거나 지어내지 마세요.',
        parameters: {
            type: 'object',
            properties: {
                path: { type: 'string', description: '읽을 파일의 전체 경로 (예: "D:\\My_project\\jarvis\\package.json")' },
                start_line: { type: 'number', description: '시작 줄 번호 (생략 시 처음부터)' },
                end_line: { type: 'number', description: '끝 줄 번호 (생략 시 끝까지, 최대 200줄)' },
            },
            required: ['path'],
        },
    },
    {
        name: 'code_edit',
        description: '파일 내용을 수정하거나 새 파일을 생성합니다. 코드 수정, 설정 변경, 새 파일 작성 등에 사용합니다. 사용자가 "이 파일 수정해줘", "포트 번호 바꿔", "새 파일 만들어줘", "이 코드 고쳐줘" 등을 요청할 때 사용합니다.',
        parameters: {
            type: 'object',
            properties: {
                path: { type: 'string', description: '수정/생성할 파일의 전체 경로' },
                action: { type: 'string', enum: ['write', 'replace', 'insert', 'append'], description: '수행할 작업 (write: 전체 덮어쓰기/새파일, replace: 텍스트 치환, insert: 특정 줄에 삽입, append: 끝에 추가)' },
                content: { type: 'string', description: '새 파일 내용 (write/append 시) 또는 삽입할 내용 (insert 시)' },
                search: { type: 'string', description: '찾을 텍스트 (replace 시)' },
                replace: { type: 'string', description: '바꿀 텍스트 (replace 시)' },
                line: { type: 'number', description: '삽입할 줄 번호 (insert 시)' },
            },
            required: ['path', 'action'],
        },
    },
    {
        name: 'pc_terminal',
        description: '터미널(PowerShell/CMD)에서 명령을 실행합니다. npm, git, python 등 모든 CLI 명령을 실행할 수 있습니다. 사용자가 "빌드해줘", "패키지 설치해", "git 상태 보여줘", "서버 실행해" 등을 요청하거나, 문제를 해결하기 위해 명령이 필요할 때 사용합니다.',
        parameters: {
            type: 'object',
            properties: {
                command: { type: 'string', description: '실행할 명령어 (예: "npm run build", "git status", "python script.py")' },
                cwd: { type: 'string', description: '작업 디렉토리 (생략 시 D:\\My_project)' },
                timeout: { type: 'number', description: '실행 제한 시간(초), 기본 30초, 최대 120초' },
            },
            required: ['command'],
        },
    },
    {
        name: 'code_search',
        description: '여러 파일에서 특정 텍스트를 검색합니다. 에러 메시지가 어디서 발생하는지, 특정 함수가 어디서 사용되는지, 설정값이 어디에 있는지 찾을 때 사용합니다. "이 에러 어디서 나와?", "port 3000이 어디 설정돼있어?", "이 함수 쓰는 곳 찾아줘" 등을 요청할 때 사용합니다.',
        parameters: {
            type: 'object',
            properties: {
                query: { type: 'string', description: '검색할 텍스트 또는 패턴' },
                path: { type: 'string', description: '검색할 폴더 경로 (생략 시 D:\\My_project)' },
                extension: { type: 'string', description: '파일 확장자 필터 (예: "ts", "py", "js")' },
                max_results: { type: 'number', description: '최대 결과 수 (기본 30)' },
            },
            required: ['query'],
        },
    },
    {
        name: 'dir_list',
        description: '폴더 안의 파일과 하위 폴더 목록을 보여줍니다. 프로젝트 구조를 파악하거나 특정 폴더에 무엇이 있는지 확인할 때 사용합니다. "이 폴더에 뭐 있어?", "프로젝트 구조 보여줘", "파일 목록 알려줘" 등을 요청할 때 사용합니다.',
        parameters: {
            type: 'object',
            properties: {
                path: { type: 'string', description: '탐색할 폴더 경로' },
                depth: { type: 'number', description: '하위 폴더 깊이 (기본 1, 최대 3)' },
                show_hidden: { type: 'boolean', description: '숨김 파일 표시 여부 (기본 false)' },
            },
            required: ['path'],
        },
    },
    {
        name: 'pc_screenshot',
        description: 'PC 화면을 캡처합니다. 현재 화면이 어떻게 보이는지 확인하거나, 에러 화면을 캡처할 때 사용합니다. "화면 보여줘", "지금 화면 캡처해", "스크린샷 찍어" 등을 요청할 때 사용합니다.',
        parameters: {
            type: 'object',
            properties: {
                region: { type: 'string', description: '캡처 영역 (full: 전체화면, active: 활성 창). 기본: full' },
            },
        },
    },
    {
        name: 'analyze_local_image',
        description: 'PC에 저장된 로컬 이미지 파일을 읽어서 이미지의 내용을 분석하고 설명합니다. 사용자가 "이 이미지 분석해줘", "이 사진에 뭐 있어?", "이 파일 내용이 뭐야" 라며 특정 로컬 이미지 경로를 줄 때 사용합니다.',
        parameters: {
            type: 'object',
            properties: {
                path: { type: 'string', description: '분석할 로컬 이미지 파일의 절대 경로 (예: "C:\\Users\\Main\\Pictures\\test.jpg")' },
                prompt: { type: 'string', description: '이미지에 대해 알고 싶은 내용. 생략 시 기본값 사용.' },
            },
            required: ['path'],
        },
    },
    // ==========================================
    // 🧠 자율 도구: 기억력 (설정 학습)
    // ==========================================
    {
        name: 'remember_preference',
        description: '보스의 설정, 취향, 특별한 지시사항 등을 영구적으로 학습(기억)합니다. 사용자가 "앞으로는 이렇게 해", "내 상황은 이래", "내 취향은 이거야", "이거 꼭 기억해둬", "이 규칙 추가해"라고 말할 때 반드시 이 도구를 사용하여 메모리에 기록하십시오.',
        parameters: {
            type: 'object',
            properties: {
                category: { type: 'string', description: '지침의 분류 (예: "말투", "코딩스타일", "보고방식", "생활루틴", "일반")' },
                preference_key: { type: 'string', description: '기억할 항목의 간결한 핵심 키워드' },
                preference_value: { type: 'string', description: '기억해야 할 구체적인 상세 내용' },
            },
            required: ['category', 'preference_key', 'preference_value'],
        },
    },
    // ==========================================
    // 🆕 자가진단 / 자가복구 도구
    // ==========================================
    {
        name: 'self_diagnose',
        description: '자비스 시스템 전체를 자가 진단합니다. PM2 서비스 상태, 포트 연결, API 연결, TTS, Voice ID 등을 점검합니다. "자가 점검해봐", "시스템 상태 확인해", "서비스 정상이야?", "자가 진단", "뭐가 문제야?", "헬스체크" 등을 요청할 때 사용합니다.',
        parameters: {
            type: 'object',
            properties: {
                scope: { type: 'string', enum: ['full', 'services', 'network', 'tts', 'stt'], description: '진단 범위. full: 전체, services: PM2만, network: 포트/API, tts: TTS만, stt: Voice ID만. 기본: full' },
            },
        },
    },
    {
        name: 'self_repair',
        description: '자비스 서비스를 자가 복구합니다. 특정 서비스 재시작, 전체 재시작, 또는 재빌드가 가능합니다. "Jarvis-TTS 재시작해", "서비스 다시 시작해", "재빌드해줘", "자가 치료해", "고쳐봐" 등을 요청할 때 사용합니다.',
        parameters: {
            type: 'object',
            properties: {
                action: { type: 'string', enum: ['restart_service', 'restart_all', 'rebuild'], description: 'restart_service: 특정 서비스 재시작, restart_all: 전체 재시작, rebuild: 소스코드 빌드 후 재시작' },
                target: { type: 'string', description: '재시작할 서비스 이름 (예: Jarvis-TTS, Jarvis-Web, Jarvis-Engine). restart_service일 때 필수' },
            },
            required: ['action'],
        },
    },
    // ==========================================
    // 🆕 애니(N8N) 제어 도구
    // ==========================================
    {
        name: 'n8n_workflow',
        description: 'N8N(애니) 워크플로우를 관리합니다. 워크플로우 생성, 목록 조회, 상세 조회, 수정, 삭제, 활성화/비활성화가 가능합니다. "워크플로우 만들어줘", "애니한테 자동화 심어줘", "워크플로우 목록 보여줘", "이 워크플로우 켜줘/꺼줘" 등을 요청할 때 사용합니다.',
        parameters: {
            type: 'object',
            properties: {
                workflow_id: { type: 'string', description: '워크플로우 ID (get/update/delete/activate/deactivate 시 필요)' },
                name: { type: 'string', description: '워크플로우 이름 (create/update 시)' },
                nodes: { type: 'array', description: '워크플로우 노드 배열 (create/update 시). 각 노드는 {type, name, parameters, position} 형태', items: { type: 'object', properties: { type: { type: 'string' }, name: { type: 'string' }, parameters: { type: 'object' } } } },
                connections: { type: 'object', description: '노드 간 연결 정보 (create/update 시)' },
            },
            required: ['action'],
        },
    },
    {
        name: 'n8n_execute',
        description: 'N8N 워크플로우를 즉시 실행하거나 Webhook을 트리거합니다. N8N 시작/종료도 관리합니다. Docker가 꺼져있으면 자동으로 켜지지만, **N8N 관련 작업이 모두 끝나면 반드시 stop_n8n으로 종료**하여 메모리를 절약합니다. "워크플로우 실행해", "webhook 호출해", "실행 결과 확인해줘", "애니 켜줘/꺼줘" 등을 요청할 때 사용합니다.',
        parameters: {
            type: 'object',
            properties: {
                action: { type: 'string', enum: ['start_n8n', 'stop_n8n', 'trigger_webhook', 'get_executions', 'get_execution'], description: '수행할 작업. N8N 작업 완료 후 반드시 stop_n8n 호출할 것' },
                webhook_path: { type: 'string', description: 'Webhook 경로 (trigger_webhook 시)' },
                webhook_data: { type: 'object', description: 'Webhook에 보낼 데이터 (trigger_webhook 시)' },
                workflow_id: { type: 'string', description: '워크플로우 ID (get_executions 시)' },
                execution_id: { type: 'string', description: '실행 ID (get_execution 시)' },
                limit: { type: 'number', description: '조회할 실행 수 (기본 10)' },
            },
            required: ['action'],
        },
    },
];

// ==========================================
// Phase 2: 웹 + 자동화 도구
// ==========================================
export const webToolDeclarations = [
    {
        name: 'web_search',
        description: '구글에서 정보를 검색합니다. 사용자가 특정 정보를 알고 싶을 때, 최신 뉴스를 확인할 때 사용합니다.',
        parameters: {
            type: 'object',
            properties: {
                query: { type: 'string', description: '검색할 키워드나 질문 (예: "오늘 날씨", "파이썬 설치 방법")' },
                limit: { type: 'number', description: '검색 결과 수 (기본: 5)' },
            },
            required: ['query'],
        },
    },
    {
        name: 'web_read',
        description: '특정 웹페이지의 내용을 읽고 요약합니다. URL이 제공되면 해당 페이지를 크롤링합니다.',
        parameters: {
            type: 'object',
            properties: {
                url: { type: 'string', description: '읽을 웹페이지 URL' },
            },
            required: ['url'],
        },
    },
    {
        name: 'web_action',
        description: '웹 브라우저를 자동으로 조작합니다. 특정 사이트에 접속하여 클릭, 입력, 스크린샷 등을 수행합니다.',
        parameters: {
            type: 'object',
            properties: {
                url: { type: 'string', description: '접속할 웹사이트 URL' },
                steps: {
                    type: 'array',
                    description: '수행할 작업 단계 목록',
                    items: {
                        type: 'object',
                        properties: {
                            action: { type: 'string', enum: ['click', 'type', 'screenshot', 'scroll', 'wait'], description: '수행할 액션' },
                            selector: { type: 'string', description: 'CSS 선택자' },
                            value: { type: 'string', description: '입력할 값 (type 액션 시)' },
                        },
                        required: ['action'],
                    },
                },
            },
            required: ['url'],
        },
    },
    {
        name: 'app_install',
        description: '프로그램을 검색, 설치, 삭제합니다. winget 패키지 관리자를 사용합니다.',
        parameters: {
            type: 'object',
            properties: {
                action: { type: 'string', enum: ['search', 'install', 'uninstall'], description: '수행할 작업' },
                package_name: { type: 'string', description: '프로그램 이름 또는 패키지 ID (예: "Visual Studio Code", "7zip")' },
            },
            required: ['action', 'package_name'],
        },
    },
    {
        name: 'trend_monitor',
        description: '트렌드 및 경쟁사를 감시합니다. 키워드 기반 검색 트렌드를 수집하고, 등록된 경쟁사 웹페이지의 변경사항을 감지합니다. "트렌드 확인해줘", "경쟁사 모니터링", "최신 동향 알려줘" 등을 요청할 때 사용합니다.',
        parameters: {
            type: 'object',
            properties: {
                action: { type: 'string', enum: ['scan', 'watchlist_get', 'watchlist_update', 'report'], description: '수행할 작업 (scan: 스캔 실행, watchlist_get: 감시 목록 조회, watchlist_update: 감시 목록 수정, report: 최신 리포트 조회)' },
                keywords: { type: 'array', items: { type: 'string' }, description: '감시할 키워드 목록 (watchlist_update 또는 scan 시)' },
                competitors: {
                    type: 'array', description: '감시할 경쟁사 목록 (watchlist_update 시)',
                    items: {
                        type: 'object',
                        properties: {
                            name: { type: 'string', description: '경쟁사 이름' },
                            url: { type: 'string', description: '경쟁사 URL' },
                        },
                    },
                },
                watchlist_action: { type: 'string', enum: ['add', 'remove', 'set'], description: '감시 목록 수정 방식 (add: 추가, remove: 삭제, set: 전체 교체)' },
            },
        },
    },
];

// ==========================================
// Phase 3: 콘텐츠 생성 도구
// ==========================================
export const contentToolDeclarations = [
    {
        name: 'create_document',
        description: 'Word 문서 또는 보고서를 생성합니다. 사용자가 문서, 보고서, 기획서 작성을 요청할 때 사용합니다.',
        parameters: {
            type: 'object',
            properties: {
                doc_type: { type: 'string', enum: ['word', 'report'], description: '문서 유형 (word: 일반 문서, report: 종합 보고서)' },
                title: { type: 'string', description: '문서 제목' },
                content: { type: 'string', description: '문서 내용 (단일 텍스트)' },
                sections: {
                    type: 'array', description: '섹션 목록 (제목+내용 구조)',
                    items: {
                        type: 'object',
                        properties: {
                            title: { type: 'string', description: '섹션 제목' },
                            content: { type: 'string', description: '섹션 내용' },
                        },
                    },
                },
                topic: { type: 'string', description: '보고서 주제 (report 타입 시)' },
            },
            required: ['title'],
        },
    },
    {
        name: 'create_spreadsheet',
        description: 'Excel 스프레드시트를 생성합니다. 표, 데이터 정리, 통계 시트를 만들 때 사용합니다.',
        parameters: {
            type: 'object',
            properties: {
                title: { type: 'string', description: '스프레드시트 제목' },
                headers: { type: 'array', items: { type: 'string' }, description: '열 헤더 목록' },
                rows: { type: 'array', description: '데이터 행 목록 (배열의 배열)', items: { type: 'array', items: { type: 'string' } } },
                sheet_name: { type: 'string', description: '시트 이름 (기본: 시트1)' },
            },
            required: ['title', 'headers'],
        },
    },
    {
        name: 'create_presentation',
        description: 'PowerPoint 프레젠테이션을 생성합니다. 발표자료, 기획 PT를 만들 때 사용합니다.',
        parameters: {
            type: 'object',
            properties: {
                title: { type: 'string', description: '프레젠테이션 제목' },
                slides: {
                    type: 'array', description: '슬라이드 목록',
                    items: {
                        type: 'object',
                        properties: {
                            title: { type: 'string', description: '슬라이드 제목' },
                            content: { type: 'string', description: '슬라이드 내용' },
                            bullets: { type: 'array', items: { type: 'string' }, description: '불릿 포인트 목록' },
                        },
                    },
                },
            },
            required: ['title', 'slides'],
        },
    },
    {
        name: 'create_image',
        description: 'Gemini Imagen으로 이미지를 생성합니다. 사용자가 이미지, 포스터, 배너 등을 만들어달라고 요청할 때 사용합니다.',
        parameters: {
            type: 'object',
            properties: {
                prompt: { type: 'string', description: '생성할 이미지에 대한 설명 (영어 권장)' },
                style: { type: 'string', enum: ['realistic', 'anime', 'oil_painting', 'watercolor', 'minimal'], description: '이미지 스타일' },
                size: { type: 'string', description: '이미지 크기 (예: 1024x1024, 1920x1080)' },
            },
            required: ['prompt'],
        },
    },
    {
        name: 'create_video',
        description: 'Gemini Veo로 동영상을 생성합니다. 사용자가 동영상, 영상 클립을 만들어달라고 요청할 때 사용합니다.',
        parameters: {
            type: 'object',
            properties: {
                prompt: { type: 'string', description: '생성할 동영상에 대한 설명 (영어 권장)' },
                duration: { type: 'number', description: '영상 길이(초), 기본 5초' },
            },
            required: ['prompt'],
        },
    },
    {
        name: 'doc_convert',
        description: '문서 형식을 변환합니다. HWP→PDF/DOCX, DOCX→PDF, XLSX→PDF, PPTX→PDF, 이미지→PDF 등을 지원합니다. 사용자가 문서 변환, 포맷 변환을 요청할 때 사용합니다.',
        parameters: {
            type: 'object',
            properties: {
                source: { type: 'string', description: '변환할 원본 파일의 전체 경로' },
                target_format: { type: 'string', enum: ['pdf', 'docx', 'xlsx', 'pptx', 'odt', 'txt', 'html'], description: '변환할 대상 형식' },
            },
            required: ['source', 'target_format'],
        },
    },
];

// ==========================================
// Phase 4: 소셜/플랫폼 자동화 도구
// ==========================================
export const socialToolDeclarations = [
    {
        name: 'email_send',
        description: 'Gmail로 이메일을 발송합니다. 사용자가 이메일, 메일을 보내달라고 요청할 때 사용합니다.',
        parameters: {
            type: 'object',
            properties: {
                to: { type: 'string', description: '수신자 이메일 주소' },
                subject: { type: 'string', description: '이메일 제목' },
                body: { type: 'string', description: '이메일 본문' },
                cc: { type: 'string', description: '참조(CC) 이메일 주소' },
            },
            required: ['to', 'subject', 'body'],
        },
    },
    {
        name: 'youtube_upload',
        description: '유튜브에 동영상을 업로드합니다. 사용자가 유튜브에 영상을 올려달라고 요청할 때 사용합니다.',
        parameters: {
            type: 'object',
            properties: {
                video_path: { type: 'string', description: '업로드할 동영상 파일 경로' },
                title: { type: 'string', description: '동영상 제목' },
                description: { type: 'string', description: '동영상 설명' },
                tags: { type: 'array', items: { type: 'string' }, description: '태그 목록' },
                privacy: { type: 'string', enum: ['private', 'unlisted', 'public'], description: '공개 설정 (기본: private)' },
            },
            required: ['video_path', 'title'],
        },
    },
    {
        name: 'blog_post',
        description: '블로그에 글을 포스팅합니다. 사용자가 블로그에 글을 올려달라고 요청할 때 사용합니다.',
        parameters: {
            type: 'object',
            properties: {
                platform: { type: 'string', enum: ['tistory', 'naver'], description: '블로그 플랫폼' },
                title: { type: 'string', description: '글 제목' },
                content: { type: 'string', description: '글 내용' },
                tags: { type: 'array', items: { type: 'string' }, description: '태그 목록' },
                visibility: { type: 'string', enum: ['0', '3'], description: '공개 설정 (0: 비공개, 3: 공개)' },
            },
            required: ['title', 'content'],
        },
    },
    {
        name: 'sns_post',
        description: 'SNS에 게시물을 포스팅합니다. 사용자가 SNS에 글을 올려달라고 요청할 때 사용합니다.',
        parameters: {
            type: 'object',
            properties: {
                platform: { type: 'string', description: 'SNS 플랫폼 (tistory 등)' },
                content: { type: 'string', description: '게시물 내용' },
                images: { type: 'array', items: { type: 'string' }, description: '첨부 이미지 경로 목록' },
            },
            required: ['platform', 'content'],
        },
    },
    {
        name: 'email_read',
        description: 'Gmail 받은편지함의 미읽은 이메일을 조회하고 AI로 분류합니다. "메일 확인해줘", "이메일 읽어줘", "중요한 메일 있어?" 등을 요청할 때 사용합니다.',
        parameters: {
            type: 'object',
            properties: {
                max_results: { type: 'number', description: '조회할 최대 메일 수 (기본: 10)' },
                classify: { type: 'boolean', description: 'AI 분류 여부 (기본: true). important/fan/spam/normal로 분류합니다.' },
            },
        },
    },
    {
        name: 'youtube_comments',
        description: 'YouTube 채널의 최근 댓글을 조회하고 감정 분석합니다. "댓글 확인해줘", "유튜브 댓글", "악플 있어?" 등을 요청할 때 사용합니다.',
        parameters: {
            type: 'object',
            properties: {
                video_id: { type: 'string', description: '특정 영상 ID (생략 시 전체 채널 댓글)' },
                max_results: { type: 'number', description: '조회할 최대 댓글 수 (기본: 20)' },
                analyze: { type: 'boolean', description: 'AI 감정 분석 여부 (기본: true). positive/negative/question/neutral로 분류합니다.' },
            },
        },
    },
];

// ==========================================
// Phase 5: 스마트홈 도구
// ==========================================
export const homeToolDeclarations = [
    {
        name: 'smart_light',
        description: '조명을 제어합니다. 사용자가 조명을 켜달라/꺼달라/밝기 조절 등을 요청할 때 사용합니다.',
        parameters: {
            type: 'object',
            properties: {
                room: { type: 'string', description: '방 이름 (예: 거실, 안방, 부어)' },
                action: { type: 'string', enum: ['on', 'off', 'toggle'], description: '동작 (기본: toggle)' },
                brightness: { type: 'number', description: '밝기 (0~255)' },
            },
            required: ['room'],
        },
    },
    {
        name: 'smart_device',
        description: '가전제품을 제어합니다. 사용자가 에어컨, 선풍기, 스위치 등을 제어할 때 사용합니다.',
        parameters: {
            type: 'object',
            properties: {
                device: { type: 'string', description: '기기 이름 (예: 에어컨, 선풍기, TV)' },
                action: { type: 'string', enum: ['on', 'off', 'toggle'], description: '동작 (기본: toggle)' },
                value: { type: 'string', description: '값 (예: 온도 24)' },
            },
            required: ['device'],
        },
    },
    {
        name: 'smart_sensor',
        description: '센서 데이터를 조회합니다. 온도, 습도, 조도 등을 확인할 때 사용합니다.',
        parameters: {
            type: 'object',
            properties: {
                sensor_type: { type: 'string', description: '센서 종류 (temperature, humidity, illuminance)' },
                room: { type: 'string', description: '방 이름' },
            },
        },
    },
    {
        name: 'smart_routine',
        description: '스마트홈 루틴(씨/스크립트/자동화)을 실행합니다. 사용자가 "외출 모드", "잠자기 모드" 등을 요청할 때 사용합니다.',
        parameters: {
            type: 'object',
            properties: {
                routine_name: { type: 'string', description: '루틴 이름 (예: 외출, 취침, 영화감상)' },
            },
            required: ['routine_name'],
        },
    },
];

// ==========================================
// Phase 6: 팀 연동 도구 (자비스→애니→안티)
// ==========================================
export const teamToolDeclarations = [
    {
        name: 'delegate_to_anti',
        description: '안티(Anti Agent)에게 코딩 작업을 위임합니다. 보스가 외부에서 자비스를 통해 안티에게 작업을 시킬 때 사용합니다. "안티한테 ~시켜", "코드 수정해줘", "프로젝트에 ~추가해줘" 등을 요청할 때 사용합니다.',
        parameters: {
            type: 'object',
            properties: {
                task: { type: 'string', description: '안티에게 위임할 작업 내용 (구체적으로 작성)' },
                project: { type: 'string', description: '대상 프로젝트 이름 (예: jarvis, maingate, navigator)' },
                priority: { type: 'string', enum: ['urgent', 'normal', 'low'], description: '우선순위 (기본: normal)' },
            },
            required: ['task'],
        },
    },
];

/** 모든 도구 통합 (Phase 1~6) */
export const allToolDeclarations = [...pcToolDeclarations, ...webToolDeclarations, ...contentToolDeclarations, ...socialToolDeclarations, ...homeToolDeclarations, ...teamToolDeclarations];

/** 모든 도구 이름 */
export const ALL_TOOL_NAMES = allToolDeclarations.map(t => t.name);
export const PC_TOOL_NAMES = pcToolDeclarations.map(t => t.name);
export const WEB_TOOL_NAMES = webToolDeclarations.map(t => t.name);
export const CONTENT_TOOL_NAMES = contentToolDeclarations.map(t => t.name);
export const SOCIAL_TOOL_NAMES = socialToolDeclarations.map(t => t.name);
export const HOME_TOOL_NAMES = homeToolDeclarations.map(t => t.name);
export const TEAM_TOOL_NAMES = teamToolDeclarations.map(t => t.name);
export const MEMORY_TOOL_NAMES = ['remember_preference'];

/** 도구 호출 판별 */
export function isPcToolCall(functionName: string): boolean {
    return PC_TOOL_NAMES.includes(functionName);
}

export function isWebToolCall(functionName: string): boolean {
    return WEB_TOOL_NAMES.includes(functionName);
}

export function isContentToolCall(functionName: string): boolean {
    return CONTENT_TOOL_NAMES.includes(functionName);
}

export function isSocialToolCall(functionName: string): boolean {
    return SOCIAL_TOOL_NAMES.includes(functionName);
}

export function isHomeToolCall(functionName: string): boolean {
    return HOME_TOOL_NAMES.includes(functionName);
}

export function isTeamToolCall(functionName: string): boolean {
    return TEAM_TOOL_NAMES.includes(functionName);
}

export function isToolCall(functionName: string): boolean {
    return ALL_TOOL_NAMES.includes(functionName);
}

export function isMemoryToolCall(functionName: string): boolean {
    return MEMORY_TOOL_NAMES.includes(functionName);
}

