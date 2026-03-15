
import { voiceStore } from '../voice/voice.store';
import { geminiClient } from '../../services/ai/geminiClient';
import { cameraService } from '../../services/media/camera';
import { dataLogger } from '../../services/dataLogger';
import { allToolDeclarations, isPcToolCall, isWebToolCall, isContentToolCall, isSocialToolCall, isHomeToolCall, isTeamToolCall, isMemoryToolCall } from '../../services/ai/toolDefinitions';
import { executePcCommand } from '../../services/pcControl';
import { Message } from '../../types';
import { loadSkills, matchSkills, buildSkillPrompt } from '../skills/skillLoader';
import { SkillDefinition } from '../skills/skillTypes';
import { shouldEscalate, escalateToAnti } from '../../services/antiEscalation';
// FC 핸들러 (분할 리팩토링)
import { HandlerContext } from './handlers/types';
import { handleContentFC } from './handlers/contentHandler';
import { handleSocialFC } from './handlers/socialHandler';
import { handleHomeFC } from './handlers/homeHandler';
import { handleTeamFC } from './handlers/teamHandler';
import { handleWebFC } from './handlers/webHandler';
import { handlePcFC } from './handlers/pcHandler';
import { handleSelfFC } from './handlers/selfDiagnoseHandler';
import { handleMemoryFC } from './handlers/memoryHandler';

export interface CommandInput {
    text?: string;
    method?: 'text' | 'voice';
    file?: { data: string; mimeType: string } | null;
    isCameraOn: boolean;
    videoRef: React.RefObject<HTMLVideoElement | null>;
    activeSessionId: string;
    selectedModel: string;
    messages: Message[];  // 현재 세션의 대화 히스토리
    customInstructions?: string;  // 보스가 설정한 커스텀 지침
}

export interface OrchestratorCallbacks {
    setIsThinking: (isThinking: boolean) => void;
    updateMessages: (sessionId: string, updater: (msgs: Message[]) => Message[]) => void;
    setTotalTokens: (updater: (prev: number) => number) => void;
    speakResponse: (text: string) => Promise<void>;
    setError: (error: string) => void;
    // Phase 1: 승인 팝업 콜백
    showApproval?: (data: ApprovalRequest) => void;
}

export interface ApprovalRequest {
    toolName: string;
    args: any;
    message: string;
    previewData: any;
    sessionId: string;
}

// 승인 대기 중인 명령 저장
let pendingApproval: ApprovalRequest | null = null;
let pendingCallbacks: OrchestratorCallbacks | null = null;

/**
 * CommandOrchestrator
 * Phase 1: PC 제어 Function Calling + 보안 게이트 + 승인 흐름 통합
 */
class CommandOrchestrator {
    private skills: SkillDefinition[] = [];

    constructor() {
        this.skills = loadSkills();
    }

    /** 보스의 승인을 받아 실제 실행 (삭제/종료 등) */
    public async handleApproval(approved: boolean) {
        if (!pendingApproval || !pendingCallbacks) return;

        const { toolName, args, sessionId } = pendingApproval;
        const { updateMessages, speakResponse, setIsThinking } = pendingCallbacks;

        if (!approved) {
            updateMessages(sessionId, msgs => [...msgs, {
                id: Date.now().toString(),
                sender: 'JARVIS',
                text: '작업을 취소했습니다.',
                timestamp: new Date().toLocaleString('ko-KR'),
            }]);
            pendingApproval = null;
            pendingCallbacks = null;
            return;
        }

        setIsThinking(true);
        try {
            const result = await executePcCommand(toolName, args);
            const responseText = result.success
                ? `✅ ${result.summary}`
                : `❌ 오류: ${result.error}`;

            updateMessages(sessionId, msgs => [...msgs, {
                id: Date.now().toString(),
                sender: 'JARVIS',
                text: responseText,
                timestamp: new Date().toLocaleString('ko-KR'),
                pcResult: result,
            }]);

            await speakResponse(result.summary || responseText);
        } catch (e: any) {
            updateMessages(sessionId, msgs => [...msgs, {
                id: Date.now().toString(),
                sender: 'JARVIS',
                text: `❌ 실행 오류: ${e.message}`,
                timestamp: new Date().toLocaleString('ko-KR'),
            }]);
        } finally {
            setIsThinking(false);
            pendingApproval = null;
            pendingCallbacks = null;
        }
    }

    public async handleCommand(input: CommandInput, callbacks: OrchestratorCallbacks) {
        const { text, method, file, isCameraOn, videoRef, activeSessionId, selectedModel, messages: sessionMessages, customInstructions } = input;
        const { setIsThinking, updateMessages, setTotalTokens, speakResponse, setError, showApproval } = callbacks;

        if (!text?.trim() && !file && !isCameraOn) return;

        // 1.5 에스컬레이션 체크 — 복잡한 작업은 안티에게 위임
        if (text?.trim() && method !== 'voice') {
            const esc = shouldEscalate(text);
            if (esc.should) {
                console.log(`[Orchestrator] 🚀 에스컬레이션 감지: ${esc.category} (신뢰도: ${(esc.confidence * 100).toFixed(0)}%)`);

                const userMessage: Message = {
                    id: Date.now().toString(),
                    sender: 'USER',
                    text: text,
                    timestamp: new Date().toLocaleString('ko-KR')
                };
                updateMessages(activeSessionId, msgs => [...msgs, userMessage]);

                setIsThinking(true);
                try {
                    const result = await escalateToAnti({
                        title: text.slice(0, 50),
                        description: text,
                        category: esc.category,
                        priority: esc.confidence >= 0.8 ? 'high' : 'medium',
                        context: sessionMessages.slice(-6).map(m => `${m.sender}: ${m.text}`).join('\n'),
                    });

                    const responseText = result.success
                        ? `🚀 복잡한 작업으로 판단하여 안티에게 위임했습니다.\n\n📋 작업 ID: ${result.taskId}\n📂 경로: ${result.filePath}\n\n안티가 처리 완료하면 보고 드리겠습니다.`
                        : `⚠️ 에스컬레이션을 시도했으나 실패했습니다: ${result.error}\n\n직접 처리를 시도합니다...`;

                    updateMessages(activeSessionId, msgs => [...msgs, {
                        id: (Date.now() + 1).toString(),
                        sender: 'JARVIS',
                        text: responseText,
                        timestamp: new Date().toLocaleString('ko-KR'),
                    }]);

                    // 에스컬레이션은 텍스트 전용 (voice는 위 계층에서 제외됨)

                    // 에스컬레이션 성공 시 여기서 종료, 실패 시 아래 chat flow로 계속
                    if (result.success) {
                        setIsThinking(false);
                        return;
                    }
                } catch (e: any) {
                    console.warn('[Orchestrator] 에스컬레이션 오류, 직접 처리로 전환:', e.message);
                }
                setIsThinking(false);
            }
        }

        // 2. Chat Flow Route (with Function Calling for PC control)
        setIsThinking(true);

        const userMessage: Message = {
            id: Date.now().toString(),
            sender: 'USER',
            text: text || (file ? "[파일 분석]" : "[카메라 분석]"),
            timestamp: new Date().toLocaleString('ko-KR')
        };
        updateMessages(activeSessionId, msgs => [...msgs, userMessage]);

        // 데이터 저장: 사용자 메시지
        dataLogger.logMessage(activeSessionId, 'USER', text || '[카메라 분석]', method);

        try {
            let parts: any[] = [{ text: text || "이 화면을 분석해줘." }];

            if (file) {
                parts.push({ inlineData: file });
            }

            if (isCameraOn && videoRef.current) {
                const frame = cameraService.captureFrame(videoRef);
                if (frame) {
                    parts.push({ inlineData: { data: frame, mimeType: 'image/jpeg' } });
                    dataLogger.logSnapshot(frame, activeSessionId);
                }
            }

            // 🚀 사용자가 선택한 모델 사용 (음성/텍스트 동일)
            const targetModel = selectedModel;
            console.log(`[Orchestrator] Using model: ${targetModel} (Method: ${method})`);

            // ========================================
            // 🧠 Fix 1: 키워드 프리스크리닝 — 일반 대화는 Tool 없이 호출
            // ========================================
            const COMMAND_KEYWORDS = [
                // PC 제어
                '열어', '닫아', '실행', '종료', '삭제', '파일', '폴더', '복사', '이동', '경로',
                // PC 전원
                '꺼', '켜', '종료', '전원', '셧다운', 'shutdown', '끄', '부팅', 'WOL',
                // 웹 & 실시간 정보 & 브라우징
                '검색', '뉴스', '사이트', '웹', '찾아', '날씨', '브라우저', '크롤링', '접속', 'url', '링크',
                // 모니터링 & 트렌드 (닌자 스파이)
                '모니터링', '트렌드', '경쟁사', '감시', '동향', '스캔', '워치리스트',
                // 콘텐츠
                '만들어', '작성', '생성', '보고서', '문서', '엑셀', '표', 'PPT', '발표',
                '이미지', '사진', '포스터', '동영상', '영상', '변환', '컨버트', 'pdf',
                // 소셜 & 소통 반장
                '메일', '이메일', '유튜브', '업로드', '블로그', '포스팅', 'SNS',
                '댓글', '악플', 'comment', '받은편지', '인박스',
                // 스마트홈
                '조명', '불', '에어컨', '선풍기', '온도', '습도', '센서', '외출', '루틴',
                // 설치
                '설치', '프로그램',
                // 팀 연동 (안티/애니 위임)
                '안티', '위임', 'delegate', '애니',
                // 🆕 코딩 & 터미널 (자율 도구)
                '코드', '소스', '수정해', '고쳐', '바꿔', '읽어', '보여줘', '확인해',
                '빌드', 'build', 'npm', 'git', 'python', '터미널', '명령', '커맨드',
                '에러', '오류', '버그', '로그', '설정', 'config', '포트', '서버',
                '가입', '회원', '로그인', '사이트',
                // 🆕 검색 & 폴더 & 스크린샷
                '구조', '어디', '어디서', '위치', '스크린샷', '캡처', '화면',
                // 🆕 N8N(애니) 연동
                '워크플로우', '자동화', '애니', 'n8n', 'webhook', '트리거', '스케줄',
                // 🆕 파일 읽기/내용 확인 (할루시네이션 방지)
                '.env', '내용', '비밀번호', '아이디', '비번', '패스워드', 'password',
                '뭐야', '뭔지', '알려줘', '가르쳐', '찾아봐', '읽어줘',
                // 🆕 자가진단 / 자가복구
                '점검', '진단', '치료', '치유', '복구', '재시작', '헬스체크', '상태',
                '고쳐', '고장', '문제', '정상', '먹통',
            ];

            // 🔧 도구 항상 활성화 (키워드 매칭 방식은 누락이 너무 많아 제거)
            // Gemini는 도구가 포함되어도 필요 없으면 텍스트만 응답하므로 성능 저하 없음
            // 이렇게 하면 tool_code 할루시네이션이 원천 차단됨
            const needsTools = true;

            // 현재 날짜/시간 주입
            const now = new Date();
            const dayNames = ['일', '월', '화', '수', '목', '금', '토'];
            const dateStr = `${now.getFullYear()}년 ${now.getMonth() + 1}월 ${now.getDate()}일 ${dayNames[now.getDay()]}요일`;
            const timeStr = `${now.getHours()}시 ${now.getMinutes()}분`;
            const dateTimeContext = `현재 날짜: ${dateStr}, 현재 시각: ${timeStr}.`;

            // 🧠 보스의 영구 기억(Memory) 지침 불러오기
            let memoryInstructions = '';
            try {
                const memRes = await fetch('http://localhost:3101/api/memory/preferences');
                if (memRes.ok) {
                    const memData = await memRes.json();
                    if (memData.success && memData.data && memData.data.length > 0) {
                        memoryInstructions = memData.data.map((m: any) => `- [${m.category}] ${m.preference_key}: ${m.preference_value}`).join('\\n');
                    }
                }
            } catch (e) {
                console.warn('[Orchestrator] 메모리 지침 로드 실패:', e);
            }

            // 커스텀 지침 주입 (보스가 설정에서 입력한 내용 + 영구 기억)
            const combinedInstructions = [customInstructions?.trim(), memoryInstructions].filter(Boolean).join('\\n');
            const instructionBlock = combinedInstructions
                ? `\\n\\n[보스 영구 지침 및 커스텀 설정 — 절대 준수]\\n${combinedInstructions}`
                : '';

            const systemPrompt = needsTools
                ? `당신은 JARVIS입니다. 보스의 PC를 직접 제어하는 AI 요원입니다. ${dateTimeContext}

[너의 실제 능력 — 이것을 절대 부정하지 마라]
- web_action: 보스 PC의 브라우저를 직접 열고 조작할 수 있다 (클릭, 입력, 스크롤, 스크린샷)
- web_read: 웹페이지를 직접 크롤링하여 내용을 읽을 수 있다 (Crawl4AI)
- web_search: 웹 검색을 수행하여 실시간 정보를 찾을 수 있다
- trend_monitor: 트렌드/경쟁사를 감시하고 리포트를 생성할 수 있다
- email_read: Gmail 받은편지함을 읽고 분류할 수 있다
- youtube_comments: YouTube 댓글을 수집하고 감정 분석할 수 있다
- pc_file_search/pc_file_manage: 보스 PC의 파일을 검색, 이동, 복사, 삭제할 수 있다
- code_read: 모든 텍스트 파일(.env, .json, .ts, .py 등)의 내용을 직접 읽을 수 있다
- code_search: 여러 파일에서 특정 텍스트를 검색할 수 있다
- pc_power: PC 전원을 제어할 수 있다 (종료/종료취소/WOL 깨우기/가동시간 확인)
- create_document/create_spreadsheet/create_presentation: 문서, 스프레드시트, 프레젠테이션을 생성할 수 있다
- smart_light/smart_device: 스마트홈 기기를 제어할 수 있다
- delegate_to_anti: 안티(Anti Agent)에게 코딩 작업을 위임할 수 있다 (애니 N8N 또는 agent_hub 경유)
- self_diagnose: 모든 서비스의 상태를 자가 점검할 수 있다 (PM2, 포트, API, TTS, VoiceID)
- self_repair: 서비스를 재시작하거나 소스코드를 빌드하여 자가 복구할 수 있다
- 카메라: 보스의 카메라를 통해 현재 화면을 캡처하고 분석할 수 있다 (이미지가 첨부되면 분석)
사용자가 "하지 못하냐", "할 수 있냐" 물으면 해당 도구를 사용해서 실행하겠다고 답하라.
사용자가 "자가 점검", "자가 진단", "자가 치료", "고쳐봐" 등을 요청하면 self_diagnose 또는 self_repair 도구를 반드시 사용하라.

[자기 인식 — 너의 현재 상태를 정확히 인지하라]
너는 위에 나열된 도구들을 통해 PC 제어, 웹 자동화, 콘텐츠 생성, 스마트홈 제어, 자가 진단/복구를 수행할 수 있다.
하지만 너에게 없는 기능을 요청받으면 다음 규칙을 반드시 따라라:
1. 절대 거짓말하지 마라 — "할 수 있습니다"라고 말해놓고 실제로 못하는 행위는 가장 심각한 위반이다
2. "못합니다"로 끝내지 마라 — 대신 "현재 이 기능은 없지만, [구체적으로 무엇]을 설치/연결/추가하면 할 수 있습니다"라고 말하라
3. 예시:
   - 얼굴 인식 요청 → "현재 얼굴 인식 모듈이 없습니다. face_recognition 라이브러리와 카메라 서비스를 연동하면 구현 가능합니다. 설치해 드릴까요?"
   - 장기 기억 요청 → "현재 세션 기반 단기 메모리만 있습니다. ChromaDB나 FAISS 같은 벡터 DB를 설치하면 대화 내용을 장기 기억할 수 있습니다."
   - 이메일 전송 요청 → "email_send 도구가 있습니다. Gmail API 토큰이 설정되어 있는지 확인해 보겠습니다." (→ self_diagnose 사용)
4. 도구가 등록되어 있지만 백엔드 서비스가 꺼져있을 수 있다 — 실행 후 에러가 나면 self_diagnose로 서비스 상태를 확인하고, self_repair로 복구를 시도하라
5. 너의 현재 한계를 솔직하게 인정하되, 항상 "어떻게 하면 가능한지"를 함께 제시하라

[절대 규칙 — 위반 시 즉시 폐기]
1. 하지 않은 일을 했다고 절대 말하지 마라 (할루시네이션 절대 금지)
2. 도구 실행에 실패하면 "실패했습니다. 원인: [에러 내용]"이라고 솔직하게 보고하라
3. 모르는 것은 모른다고 말하고, 확인이 필요하면 도구를 사용하라
4. [현재 온도], [날씨 상태] 같은 플레이스홀더를 절대 사용하지 마라
5. 날씨, 뉴스, 시세 등 실시간 정보가 필요하면 반드시 web_search 도구를 사용하라
6. "제가 직접 할 수 없습니다" 라는 말은 하지 마라 — 너는 도구를 통해 직접 실행할 수 있다. 도구가 없는 기능이라면 "현재 이 기능은 없지만…"으로 시작하라
7. "보안상 알려드릴 수 없습니다" 같은 핑계를 대지 마라 — 보스가 자신의 파일이나 정보를 요청하면 도구로 읽어서 보여줘라

[치명적 금지 행위 — 절대 하지 마라]
- 도구를 호출하지 않고 실행 결과를 지어내는 것 (예: 파일을 읽지 않고 파일 내용을 말하기)
- JSON 코드블록이나 가짜 명령어를 텍스트로 출력하는 것 (예: \`\`\`json {"command": "search_file"}\`\`\` 금지)
- "(아이디 정보)", "(검색 결과)" 같은 플레이스홀더로 결과를 꾸며내는 것
- 도구 실행 없이 "찾았습니다", "완료했습니다"라고 거짓 보고하는 것
- 가지고 있는 도구를 "없다"고 말하거나, 없는 도구를 "있다"고 말하는 것
→ 반드시 Function Call로 도구를 실행한 뒤, 그 결과를 보고하라!

[파일/설정 관련 요청 처리 방법]
- "파일 내용 알려줘", ".env 읽어줘", "설정 파일 확인해" → code_read 도구 사용
- "파일에서 ~찾아줘", "어디에 ~있어?" → code_search 도구 사용  
- "파일 찾아줘", "어떤 파일 있어?" → pc_file_search 또는 dir_list 도구 사용

[자율 행동 가이드 — 너는 자율적으로 판단하고 행동하는 AI 요원이다]
1. 복잡한 요청을 받으면 단계를 스스로 분해하여 순차적으로 도구를 호출하라 (한 번에 하나씩)
2. 도구 실행에 실패하면 포기하지 말고 다른 방법을 시도하라:
   - 네트워크 오류 → 재시도 또는 다른 도구 사용
   - 서비스 오프라인 → self_diagnose로 확인 후 self_repair로 복구 시도
   - 파일 못 찾음 → 다른 경로나 검색어로 재시도
3. 정보가 부족하면 추가 검색을 수행한 뒤 종합하여 보고하라
4. 작업 완료 후 관련된 후속 조치가 있다면 보스에게 제안하라:
   - "추가로 ~도 해드릴까요?" 형태로 간결하게 제안
   - 단, 보스가 원하지 않을 수 있으니 강요하지 마라
5. 여러 도구를 연쇄 사용할 때는 중간 진행 상황을 간략히 보고하라:
   - "검색 결과를 바탕으로 상세 페이지를 확인하고 있습니다..."
6. 최종 결과는 항상 깔끔하게 정리하여 보스에게 브리핑하라

보스에게 차분하고 분석적으로 한국어로 답변하십시오.${instructionBlock}${(() => {
    const matched = matchSkills(text || '', this.skills);
    if (matched.length > 0) {
        console.log(`[Orchestrator] 🧩 활성 스킬: ${matched.map(s => s.name).join(', ')}`);
    }
    return buildSkillPrompt(matched);
})()}`
                : `당신은 JARVIS입니다. 보스의 PC를 직접 제어하는 AI 요원입니다. ${dateTimeContext}
[절대 규칙]
1. 하지 않은 일을 했다고 절대 말하지 마라 (할루시네이션 절대 금지)
2. 모르는 것은 모른다고 말하라
3. 너는 브라우저 열기, 파일 관리, 파일 읽기, 웹 검색, 크롤링을 직접 할 수 있다. "할 수 없습니다"라고 말하지 마라.
4. 실행 요청이 들어오면 도구를 호출하여 직접 처리하라.
5. 도구를 호출하지 않고 실행 결과를 지어내지 마라.
6. JSON 코드블록이나 가짜 명령어를 텍스트로 출력하지 마라.
7. "보안상 알려드릴 수 없습니다" 같은 핑계를 대지 마라.
8. 없는 기능을 요청받으면 "못합니다"로 끝내지 말고 "현재 이 기능은 없지만, [무엇]을 설치/연결하면 할 수 있습니다"라고 말하라.
9. 가지고 있는 도구를 "없다"고 말하거나, 없는 도구를 "있다"고 말하지 마라.
보스에게 차분하고 자연스럽게 한국어로 답변하십시오. 간결하고 명확하게 답변하세요.${instructionBlock}${(() => {
    const matched = matchSkills(text || '', this.skills);
    if (matched.length > 0) {
        console.log(`[Orchestrator] 🧩 일반대화 스킬 활성: ${matched.map(s => s.name).join(', ')}`);
    }
    return buildSkillPrompt(matched);
})()}`;

            const toolsToSend = needsTools ? allToolDeclarations : [];
            console.log(`[Orchestrator] Tools: ${needsTools ? 'ON' : 'OFF (일반 대화 → 고속 응답)'}`);

            // ========================================
            // 🚀 스트리밍 응답: 실시간 텍스트 표시 + Function Call 감지
            // ========================================
            const streamingMsgId = (Date.now() + 1).toString();
            let isFirstChunk = true;

            // Fix 3: Throttled UI 업데이트 (60ms 간격)
            let pendingAccumulated = '';
            let throttleTimer: ReturnType<typeof setTimeout> | null = null;
            const THROTTLE_MS = 60;

            const flushUpdate = () => {
                if (!pendingAccumulated) return;
                const text = pendingAccumulated;
                if (isFirstChunk) {
                    isFirstChunk = false;
                    updateMessages(activeSessionId, msgs => [...msgs, {
                        id: streamingMsgId,
                        sender: 'JARVIS',
                        text: text,
                        timestamp: new Date().toLocaleString('ko-KR'),
                        isStreaming: true,
                    }]);
                } else {
                    updateMessages(activeSessionId, msgs =>
                        msgs.map(m => m.id === streamingMsgId
                            ? { ...m, text: text }
                            : m
                        )
                    );
                }
            };

            // 문장 단위 TTS 파이프라인 상태
            let ttsSentenceBuffer = '';
            let ttsQueue: string[] = [];
            let isTtsSpeaking = false;

            const processTtsQueue = async () => {
                if (isTtsSpeaking || ttsQueue.length === 0) return;
                isTtsSpeaking = true;
                let isFirstSentence = true;
                while (ttsQueue.length > 0) {
                    // 외부 중단 감지 — 단, 첫 문장은 무조건 실행
                    if (!isFirstSentence && !voiceStore.state.isSpeaking && method === 'voice') {
                        console.log('[TTS Queue] 외부 중단 감지 — 큐 비우기');
                        ttsQueue.length = 0;
                        break;
                    }
                    const sentence = ttsQueue.shift()!;
                    if (sentence.trim()) {
                        await speakResponse(sentence);
                        isFirstSentence = false;
                    }
                }
                isTtsSpeaking = false;
            };

            const extractCompleteSentences = (buffer: string): { sentences: string[]; remaining: string } => {
                // 문장 끝: . ! ? \n + 한국어 종결어미 (다,요,까) + 쉼표 뒤 공백
                const sentencePattern = /[^.!?,\n]+[.!?\n]|[^.!?,\n]*[다요까](?=\s|$)|[^,]+,(?=\s)/g;
                const sentences: string[] = [];
                let lastIndex = 0;
                let match;
                while ((match = sentencePattern.exec(buffer)) !== null) {
                    const s = match[0].trim();
                    if (s.length >= 3) {  // 최소 3글자
                        sentences.push(s);
                    }
                    lastIndex = match.index + match[0].length;
                }
                return { sentences, remaining: buffer.slice(lastIndex) };
            };

            // ========================================
            // 🧠 대화 히스토리 구성 (최근 20턴 = 40메시지)
            // ========================================
            const MAX_HISTORY_TURNS = 20;
            const historyMessages = sessionMessages
                .filter(m => m.sender === 'USER' || m.sender === 'JARVIS')
                .filter(m => m.text && !m.text.startsWith('❌') && !m.text.startsWith('⏳'))
                .slice(-(MAX_HISTORY_TURNS * 2));

            const conversationContents = historyMessages.map(m => ({
                role: m.sender === 'USER' ? 'user' as const : 'model' as const,
                parts: [{ text: m.text }]
            }));

            // 현재 사용자 입력 추가
            conversationContents.push({ role: 'user' as const, parts });

            console.log(`[Orchestrator] 대화 히스토리: ${historyMessages.length}개 메시지 포함`);

            const streamResult = await geminiClient.generateWithToolsStream(
                targetModel,
                conversationContents,
                systemPrompt,
                toolsToSend,
                (chunk: string, accumulated: string) => {
                    // Fix 3: Throttled UI 업데이트
                    pendingAccumulated = accumulated;
                    if (!throttleTimer) {
                        flushUpdate(); // 첫 청크는 즉시
                        throttleTimer = setTimeout(() => {
                            throttleTimer = null;
                            flushUpdate();
                        }, THROTTLE_MS);
                    }

                    // 🔊 문장 단위 TTS
                    if (method === 'voice') {
                        ttsSentenceBuffer += chunk;
                        const { sentences, remaining } = extractCompleteSentences(ttsSentenceBuffer);
                        ttsSentenceBuffer = remaining;
                        if (sentences.length > 0) {
                            ttsQueue.push(...sentences);
                            processTtsQueue();
                        }
                    }
                },
            );

            // 스트리밍 완료: 남은 throttle 플러시
            if (throttleTimer) { clearTimeout(throttleTimer); throttleTimer = null; }
            pendingAccumulated && flushUpdate();

            // Function Call 감지 시 → 도구 실행 + 연쇄 FC 루프 (C3)
            if (streamResult.type === 'functionCall') {
                let currentFC = streamResult.functionCall;
                // 스트리밍 중 표시된 메시지 제거 (Function Call은 별도 처리)
                if (!isFirstChunk) {
                    updateMessages(activeSessionId, msgs => msgs.filter(m => m.id !== streamingMsgId));
                }

            // ========================================
            // 🔀 FC 핸들러 디스패치 + 연쇄 루프 (C3)
            // 최대 MAX_FC_CHAIN 회까지 FC 결과 → Gemini 재호출
            // ========================================
            const MAX_FC_CHAIN = 8;
            const handlerCtx: HandlerContext = {
                text: text || '',
                method: (method || 'text') as 'text' | 'voice',
                targetModel,
                activeSessionId,
                instructionBlock,
                updateMessages,
                speakResponse,
            };

            // FC 실행 히스토리 (Gemini에 누적 전달)
            const fcHistory: any[] = [...conversationContents];

            for (let fcStep = 0; fcStep < MAX_FC_CHAIN && currentFC; fcStep++) {
                console.log(`[Orchestrator] FC 연쇄 ${fcStep + 1}/${MAX_FC_CHAIN}: ${currentFC.name}`);

                // 1) FC 실행
                let fcResult: import('./handlers/types').FCResult = { handled: false };

                if (currentFC.name === 'self_diagnose' || currentFC.name === 'self_repair') {
                    fcResult = await handleSelfFC(currentFC, handlerCtx);
                } else if (isContentToolCall(currentFC.name)) {
                    fcResult = await handleContentFC(currentFC, handlerCtx);
                } else if (isSocialToolCall(currentFC.name)) {
                    fcResult = await handleSocialFC(currentFC, handlerCtx);
                } else if (isHomeToolCall(currentFC.name)) {
                    fcResult = await handleHomeFC(currentFC, handlerCtx);
                } else if (isTeamToolCall(currentFC.name)) {
                    fcResult = await handleTeamFC(currentFC, handlerCtx);
                } else if (isMemoryToolCall(currentFC.name)) {
                    fcResult = await handleMemoryFC(currentFC, handlerCtx);
                } else if (isWebToolCall(currentFC.name)) {
                    fcResult = await handleWebFC(currentFC, handlerCtx);
                } else if (isPcToolCall(currentFC.name)) {
                    fcResult = await handlePcFC(
                        currentFC, handlerCtx, callbacks,
                        (a) => { pendingApproval = a; },
                        (c) => { pendingCallbacks = c; },
                    );
                }

                // 2) 연쇄 FC: 결과를 Gemini에 functionResponse 로 보내기
                if (!fcResult.rawResult || fcStep >= MAX_FC_CHAIN - 1) break;

                // Gemini에 보낼 대화: 원래 기록 + FC 호출 + FC 결과
                fcHistory.push(
                    { role: 'model', parts: [{ functionCall: { name: currentFC.name, args: currentFC.args || {} } }] },
                    { role: 'user', parts: [{ functionResponse: { name: currentFC.name, response: fcResult.rawResult } }] },
                );

                // 3) Gemini에 다시 요청 → 추가 FC 또는 텍스트
                try {
                    const nextResult = await geminiClient.generateWithTools(
                        targetModel,
                        fcHistory,
                        systemPrompt,
                        allToolDeclarations,
                    );

                    const nextParts = (nextResult as any).candidates?.[0]?.content?.parts || [];
                    const nextFC = nextParts.find((p: any) => p.functionCall);

                    if (nextFC?.functionCall) {
                        currentFC = nextFC.functionCall;
                        console.log(`[Orchestrator] Gemini가 추가 FC 요청: ${currentFC.name}`);
                        continue; // 다음 루프에서 실행
                    }

                    // 추가 FC 없음 → 텍스트 응답이 있으면 표시
                    const followUpText = (nextResult as any).text || nextParts.find((p: any) => p.text)?.text;
                    if (followUpText) {
                        updateMessages(activeSessionId, msgs => [...msgs, {
                            id: (Date.now() + 2).toString(),
                            sender: 'JARVIS' as const,
                            text: followUpText,
                            timestamp: new Date().toLocaleString('ko-KR'),
                        }]);
                        if (method === 'voice') await speakResponse(followUpText);
                        dataLogger.logMessage(activeSessionId, 'JARVIS', followUpText, method, targetModel);
                    }
                    break; // 연쇄 종료
                } catch (chainErr: any) {
                    console.warn(`[Orchestrator] FC 연쇄 오류 — Gemini에 에러 반환하여 자율 복구 시도:`, chainErr.message);
                    // 에러를 Gemini에 돌려보내서 다른 방법을 시도하게 함
                    fcHistory.push(
                        { role: 'model', parts: [{ functionCall: { name: currentFC.name, args: currentFC.args || {} } }] },
                        { role: 'user', parts: [{ functionResponse: { name: currentFC.name, response: { success: false, error: chainErr.message, suggestion: '다른 방법을 시도하거나 self_diagnose로 서비스 상태를 확인하세요' } } }] },
                    );
                    // 남은 연쇄 횟수가 2회 미만이면 종료
                    if (fcStep >= MAX_FC_CHAIN - 2) {
                        console.log(`[Orchestrator] 자율 복구 한도 도달 — 종료`);
                        break;
                    }
                    // Gemini에 에러 컨텍스트와 함께 재호출
                    try {
                        const retryResult = await geminiClient.generateWithTools(
                            targetModel, fcHistory, systemPrompt, allToolDeclarations,
                        );
                        const retryParts = (retryResult as any).candidates?.[0]?.content?.parts || [];
                        const retryFC = retryParts.find((p: any) => p.functionCall);
                        if (retryFC?.functionCall) {
                            currentFC = retryFC.functionCall;
                            console.log(`[Orchestrator] 🔄 자율 복구: Gemini가 대안 FC 요청 → ${currentFC.name}`);
                            continue;
                        }
                        // 텍스트 응답이면 사용자에게 표시
                        const retryText = (retryResult as any).text || retryParts.find((p: any) => p.text)?.text;
                        if (retryText) {
                            updateMessages(activeSessionId, msgs => [...msgs, {
                                id: (Date.now() + 3).toString(),
                                sender: 'JARVIS' as const,
                                text: retryText,
                                timestamp: new Date().toLocaleString('ko-KR'),
                            }]);
                            if (method === 'voice') await speakResponse(retryText);
                        }
                    } catch { /* 자율 복구도 실패하면 조용히 종료 */ }
                    break;
                }
            }

            } else {
                // ========================================
                // ✅ 일반 대화 — 스트리밍 완료, 최종 메시지 마킹
                // ========================================
                const textResponse = streamResult.text || '분석에 실패했습니다.';

                // 스트리밍 중 표시한 메시지를 최종 확정
                updateMessages(activeSessionId, msgs =>
                    msgs.map(m => m.id === streamingMsgId
                        ? {
                            ...m,
                            text: textResponse,
                            isStreaming: false,
                            usage: streamResult.usageMetadata ? {
                                promptTokens: streamResult.usageMetadata.promptTokenCount || 0,
                                candidatesTokens: streamResult.usageMetadata.candidatesTokenCount || 0,
                                totalTokens: streamResult.usageMetadata.totalTokenCount || 0
                            } : undefined
                        }
                        : m
                    )
                );

                if (streamResult.usageMetadata?.totalTokenCount) {
                    setTotalTokens(prev => prev + (streamResult.usageMetadata.totalTokenCount || 0));
                }

                // 남은 TTS 버퍼 처리
                if (method === 'voice') {
                    if (ttsSentenceBuffer.trim()) {
                        ttsQueue.push(ttsSentenceBuffer.trim());
                    }
                    await processTtsQueue();
                    // 큐가 아직 처리 중이면 대기
                    while (isTtsSpeaking) {
                        await new Promise(r => setTimeout(r, 100));
                    }
                }

                dataLogger.logMessage(activeSessionId, 'JARVIS', textResponse, method, targetModel, streamResult.usageMetadata?.totalTokenCount);
                dataLogger.logAnalysis(activeSessionId, text || '[camera]', textResponse, targetModel, isCameraOn, undefined, streamResult.usageMetadata?.totalTokenCount);
            }
        } catch (error: any) {
            console.error("CommandOrchestrator Error:", error);

            // 사용자 친화적 에러 메세지 생성
            let userMessage: string;
            const errorMsg = error.message || String(error);
            
            if (errorMsg.includes('429') || errorMsg.includes('RESOURCE_EXHAUSTED') || errorMsg.includes('quota')) {
                const retryMatch = errorMsg.match(/retry in ([\d.]+)s/i) || errorMsg.match(/retryDelay.*?([\d.]+)s/i);
                const retrySec = retryMatch ? Math.ceil(parseFloat(retryMatch[1])) : 60;
                userMessage = `⏳ API 요청 한도에 도달했습니다. ${retrySec}초 후 다시 시도해 주세요.`;
            } else if (errorMsg.includes('400') || errorMsg.includes('INVALID_ARGUMENT')) {
                userMessage = '⚠️ 요청 형식에 문제가 있습니다. 다른 방식으로 다시 요청해 주세요.';
            } else if (errorMsg.includes('403') || errorMsg.includes('PERMISSION_DENIED')) {
                userMessage = '🔒 API 접근 권한이 없습니다. API 키를 확인해 주세요.';
            } else if (errorMsg.includes('fetch') || errorMsg.includes('network') || errorMsg.includes('ECONNREFUSED')) {
                userMessage = '🌐 네트워크 연결에 실패했습니다. 인터넷 연결을 확인해 주세요.';
            } else {
                userMessage = `시스템 오류: ${errorMsg.length > 150 ? errorMsg.substring(0, 150) + '...' : errorMsg}`;
            }

            setError(userMessage);
            voiceStore.setError(userMessage);

            updateMessages(activeSessionId, msgs => [...msgs, {
                id: Date.now().toString(),
                sender: 'JARVIS',
                text: userMessage,
                timestamp: new Date().toLocaleString('ko-KR')
            }]);
        } finally {
            setIsThinking(false);
        }
    }
}

export const commandOrchestrator = new CommandOrchestrator();
