/**
 * ⚠️ DEPRECATED — 이 파일은 현재 사용되지 않습니다.
 * commandOrchestrator.ts에서 Web Agent(3106)를 직접 호출하고 있어
 * 이 래퍼 모듈은 더 이상 import되지 않습니다.
 * 향후 필요 시 삭제 또는 재활용 가능.
 * 
 * JARVIS Phase 2 — 웹 브라우징 서비스
 * 구글 검색, 웹페이지 읽기, 웹 자동화
 * 
 * 이 모듈은 프론트엔드에서 Jarvis-PC 백엔드를 경유하여 웹 작업을 수행합니다.
 * Node.js 서버사이드가 아닌 HTTP API 호출 방식입니다.
 */

const PC_AGENT_URL = 'http://127.0.0.1:3102/api';

export interface WebSearchResult {
    title: string;
    url: string;
    snippet: string;
}

export interface WebReadResult {
    url: string;
    title: string;
    content: string;      // 요약된 텍스트
    contentLength: number;
}

export interface AppInstallResult {
    success: boolean;
    package_name: string;
    action: string;
    output: string;
}

/**
 * 구글 검색 → 결과 반환
 */
export async function webSearch(query: string, limit: number = 5): Promise<{
    success: boolean;
    results?: WebSearchResult[];
    error?: string;
}> {
    try {
        const response = await fetch(`${PC_AGENT_URL}/web/search`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ query, limit }),
        });
        return await response.json();
    } catch (error: any) {
        return { success: false, error: `웹 검색 연결 실패: ${error.message}` };
    }
}

/**
 * 웹페이지 내용 읽기/요약
 */
export async function webRead(url: string): Promise<{
    success: boolean;
    data?: WebReadResult;
    error?: string;
}> {
    try {
        const response = await fetch(`${PC_AGENT_URL}/web/read`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url }),
        });
        return await response.json();
    } catch (error: any) {
        return { success: false, error: `웹 읽기 연결 실패: ${error.message}` };
    }
}

/**
 * 프로그램 설치/삭제 (winget)
 */
export async function appInstall(action: 'install' | 'uninstall' | 'search', packageName: string): Promise<{
    success: boolean;
    data?: AppInstallResult;
    error?: string;
}> {
    try {
        const response = await fetch(`${PC_AGENT_URL}/app/install`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action, package_name: packageName }),
        });
        return await response.json();
    } catch (error: any) {
        return { success: false, error: `프로그램 관리 연결 실패: ${error.message}` };
    }
}

/**
 * 웹 자동화 — URL 접속 후 클릭/입력/스크린샷 등 수행
 */
export interface WebActionStep {
    action: 'click' | 'type' | 'screenshot' | 'scroll' | 'wait';
    selector?: string;
    value?: string;
}

export async function webAction(url: string, steps: WebActionStep[] = []): Promise<{
    success: boolean;
    data?: {
        url: string;
        title: string;
        steps_executed: any[];
        page_preview: string;
    };
    error?: string;
}> {
    try {
        const response = await fetch(`${PC_AGENT_URL}/web/action`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url, steps }),
        });
        return await response.json();
    } catch (error: any) {
        return { success: false, error: `웹 자동화 연결 실패: ${error.message}` };
    }
}

