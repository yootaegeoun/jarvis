/**
 * JARVIS PC 제어 — 보안 게이트 + Python 백엔드 호출
 * [지침서] JARVIS_PROJECT_CHARTER.md Phase 1
 */

const PC_AGENT_URL = 'http://127.0.0.1:3102/api';

// ==========================================
// 보안 등급 판정
// ==========================================
type SecurityLevel = 'safe' | 'caution' | 'danger' | 'forbidden';

interface SecurityCheck {
    level: SecurityLevel;
    message: string;
    needsApproval: boolean;
}

// 절대 보호 키워드
const FORBIDDEN_PATHS = [
    'ANTI_AGENT_CHARTER.md',
    'IP_Fortress.env',
    'learned_lessons.md',
    'C:\\Windows',
    'C:\\Program Files',
    'C:\\Program Files (x86)',
];

export function checkSecurity(toolName: string, args: any): SecurityCheck {
    // ⛔ 금지: 보호 경로 접근
    const allPaths = [args.source, args.destination, args.path, args.target_path, args.cwd].filter(Boolean);
    for (const p of allPaths) {
        for (const forbidden of FORBIDDEN_PATHS) {
            if (p.includes(forbidden)) {
                return { level: 'forbidden', message: `보호된 경로(${forbidden})에는 접근할 수 없습니다.`, needsApproval: false };
            }
        }
    }

    // 🟢 안전: 조회/검색 전용
    if (toolName === 'pc_file_search') return { level: 'safe', message: '', needsApproval: false };
    if (toolName === 'pc_system_info') return { level: 'safe', message: '', needsApproval: false };
    if (toolName === 'pc_app_control' && args.action === 'list') return { level: 'safe', message: '', needsApproval: false };
    if (toolName === 'pc_cleanup' && args.dry_run === true) return { level: 'safe', message: '', needsApproval: false };

    // 🆕 자율 도구 보안
    if (toolName === 'analyze_local_image') return { level: 'safe', message: '', needsApproval: false };
    if (toolName === 'code_read') return { level: 'safe', message: '', needsApproval: false };
    if (toolName === 'code_edit') return { level: 'caution', message: '', needsApproval: false };
    if (toolName === 'code_search') return { level: 'safe', message: '', needsApproval: false };
    if (toolName === 'dir_list') return { level: 'safe', message: '', needsApproval: false };
    if (toolName === 'pc_screenshot') return { level: 'safe', message: '', needsApproval: false };
    // N8N(애니) 도구
    if (toolName === 'n8n_workflow') {
        if (['list', 'get'].includes(args.action)) return { level: 'safe', message: '', needsApproval: false };
        if (args.action === 'delete') return { level: 'danger', message: `워크플로우 삭제를 요청했습니다. 승인이 필요합니다.`, needsApproval: true };
        return { level: 'caution', message: '', needsApproval: false };
    }
    if (toolName === 'n8n_execute') return { level: 'caution', message: '', needsApproval: false };
    if (toolName === 'pc_terminal') {
        const cmd = (args.command || '').toLowerCase();
        // 위험 명령: rm -rf, format, del /s, 레지스트리 등
        const dangerPatterns = ['rm -rf', 'format ', 'del /s', 'rd /s', 'reg delete', 'shutdown', 'diskpart'];
        if (dangerPatterns.some(p => cmd.includes(p))) {
            return { level: 'danger', message: `위험 명령 감지: "${args.command}". 승인이 필요합니다.`, needsApproval: true };
        }
        return { level: 'caution', message: '', needsApproval: false };
    }

    // ⚡ PC 전원 제어
    if (toolName === 'pc_power') {
        if (args.action === 'status') return { level: 'safe', message: '', needsApproval: false };
        if (args.action === 'cancel') return { level: 'safe', message: '', needsApproval: false };
        if (args.action === 'wake') return { level: 'caution', message: '', needsApproval: false };
        if (args.action === 'shutdown') {
            return { level: 'danger', message: `PC 종료를 요청했습니다. ${args.force ? '(즉시 강제 종료)' : `(${args.delay || 60}초 후 종료)`} 승인이 필요합니다.`, needsApproval: true };
        }
    }

    // Phase 2: 웹 도구
    if (toolName === 'web_search') return { level: 'safe', message: '', needsApproval: false };
    if (toolName === 'web_read') return { level: 'safe', message: '', needsApproval: false };
    if (toolName === 'web_action') return { level: 'caution', message: '', needsApproval: false };
    if (toolName === 'app_install' && args.action === 'search') return { level: 'safe', message: '', needsApproval: false };
    if (toolName === 'app_install' && args.action === 'install') {
        return { level: 'danger', message: `'${args.package_name}' 설치를 요청했습니다. 승인이 필요합니다.`, needsApproval: true };
    }
    if (toolName === 'app_install' && args.action === 'uninstall') {
        return { level: 'danger', message: `'${args.package_name}' 삭제를 요청했습니다. 승인이 필요합니다.`, needsApproval: true };
    }

    // 🔴 위험: 삭제, 프로세스 종료
    if (toolName === 'pc_file_manage' && args.action === 'delete') {
        return { level: 'danger', message: `'${args.source}' 삭제를 요청했습니다. 승인이 필요합니다.`, needsApproval: true };
    }
    if (toolName === 'pc_app_control' && args.action === 'kill') {
        return { level: 'danger', message: `'${args.target}' 프로세스 종료를 요청했습니다. 승인이 필요합니다.`, needsApproval: true };
    }
    if (toolName === 'pc_cleanup' && args.dry_run !== true) {
        return { level: 'danger', message: '시스템 정리(삭제)를 요청했습니다. 승인이 필요합니다.', needsApproval: true };
    }

    // 🟡 주의: 이동/복사/이름변경/앱실행/폴더정리 등
    return { level: 'caution', message: '', needsApproval: false };
}

// ==========================================
// Python 백엔드 호출
// ==========================================
interface PcApiResponse {
    success: boolean;
    action?: string;
    summary?: string;
    data?: any;
    error?: string;
    security_level?: string;
    dry_run?: boolean;
}

// ==========================================
// API 경로 매핑 (공통)
// ==========================================
const ROUTE_MAP: Record<string, { method: string; pathFn: (args: any) => string }> = {
    pc_file_search:   { method: 'POST', pathFn: () => '/file/search' },
    pc_file_manage:   { method: 'POST', pathFn: () => '/file/manage' },
    pc_file_organize: { method: 'POST', pathFn: () => '/file/organize' },
    pc_system_info:   { method: 'GET',  pathFn: (args) => `/system/info?category=${args.category || 'all'}` },
    pc_app_control:   { method: 'POST', pathFn: () => '/app/control' },
    pc_cleanup:       { method: 'POST', pathFn: () => '/cleanup' },
    // PC 전원 제어
    pc_power:         { method: 'POST', pathFn: (args) => {
        if (args.action === 'shutdown') return '/pc/shutdown';
        if (args.action === 'cancel') return '/pc/shutdown/cancel';
        if (args.action === 'wake') return '/pc/wake';
        if (args.action === 'status') return '/pc/power/status';
        return '/pc/power/status';
    }},
    // Phase 2
    web_search:       { method: 'POST', pathFn: () => '/web/search' },
    web_read:         { method: 'POST', pathFn: () => '/web/read' },
    web_action:       { method: 'POST', pathFn: () => '/web/action' },
    app_install:      { method: 'POST', pathFn: () => '/app/install' },
    // 🆕 자율 도구
    analyze_local_image: { method: 'POST', pathFn: () => '/file/read_base64' },
    code_read:        { method: 'POST', pathFn: () => '/code/read' },
    code_edit:        { method: 'POST', pathFn: () => '/code/edit' },
    pc_terminal:      { method: 'POST', pathFn: () => '/terminal/run' },
    code_search:      { method: 'POST', pathFn: () => '/code/search' },
    dir_list:         { method: 'POST', pathFn: () => '/dir/list' },
    pc_screenshot:    { method: 'POST', pathFn: () => '/screenshot' },
    // N8N(애니) 제어
    n8n_workflow:     { method: 'POST', pathFn: () => '/n8n/workflow' },
    n8n_execute:      { method: 'POST', pathFn: () => '/n8n/execute' },
};

async function callPcApi(toolName: string, args: any): Promise<PcApiResponse> {
    const route = ROUTE_MAP[toolName];
    if (!route) return { success: false, error: `알 수 없는 도구: ${toolName}` };

    try {
        const apiPath = route.pathFn(args);
        // pc_power status는 GET
        const method = (toolName === 'pc_power' && args.action === 'status') ? 'GET' : route.method;
        const url = `${PC_AGENT_URL}${apiPath}`;
        const options: RequestInit = {
            method,
            headers: { 'Content-Type': 'application/json' },
        };
        if (method === 'POST') {
            options.body = JSON.stringify(args);
        }
        const response = await fetch(url, options);
        return await response.json();
    } catch (error: any) {
        return { success: false, error: `PC 에이전트 연결 실패: ${error.message}` };
    }
}

export async function callPcAgent(toolName: string, args: any): Promise<PcApiResponse> {
    // 보안 체크
    const security = checkSecurity(toolName, args);

    if (security.level === 'forbidden') {
        return { success: false, error: security.message, security_level: 'forbidden' };
    }

    // 🔴 위험: 미리보기 강제 (dry_run 변환)
    let modifiedArgs = { ...args };
    if (security.needsApproval) {
        if (toolName === 'pc_cleanup') modifiedArgs.dry_run = true;
        if (toolName === 'pc_file_organize') modifiedArgs.dry_run = true;
    }

    const result = await callPcApi(toolName, modifiedArgs);

    // 승인 필요 표시 추가
    if (security.needsApproval) {
        result.security_level = 'danger';
        (result as any).needs_approval = true;
        (result as any).approval_message = security.message;
        (result as any).original_args = args;
    }

    return result;
}

// 승인 후 실제 실행 (dry_run 없이)
export async function executePcCommand(toolName: string, args: any): Promise<PcApiResponse> {
    return callPcApi(toolName, args);
}
