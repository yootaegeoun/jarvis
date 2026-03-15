/**
 * JARVIS Phase 2 — 안티 에스컬레이션 서비스
 * 
 * 자비스가 직접 처리하기 어려운 복잡한 작업을
 * G드라이브 회의실(agent_hub)을 통해 안티(Anti)에게 위임합니다.
 * 
 * [지침서] 2계층 지능 구조:
 *   자비스 → 간단한 작업 (직접 실행)
 *   안티   → 복잡한 작업 (에스컬레이션)
 * 
 * [회의실 경로] G:\내 드라이브\My_project\agent_hub
 */

const PC_AGENT_URL = 'http://127.0.0.1:3102/api';

// 에스컬레이션 카테고리
export type EscalationCategory =
    | 'coding'        // 코드 작성/수정/디버깅
    | 'analysis'      // 대규모 데이터 분석
    | 'document'      // 복잡한 문서 작성
    | 'automation'    // 워크플로우 자동화
    | 'research'      // 심층 리서치
    | 'other';        // 기타

export interface EscalationRequest {
    title: string;          // 작업 제목
    description: string;    // 상세 설명
    category: EscalationCategory;
    priority: 'low' | 'medium' | 'high' | 'urgent';
    context?: string;       // 추가 컨텍스트 (대화 이력 등)
    attachments?: string[]; // 첨부파일 경로
}

export interface EscalationResult {
    success: boolean;
    taskId: string;
    filePath: string;
    message: string;
    error?: string;
}

// 에스컬레이션 판별 키워드
const ESCALATION_KEYWORDS = {
    coding: ['코딩', '코드', '프로그래밍', '개발', '버그', '에러 수정', '함수', '클래스', '리팩토링', 'git'],
    analysis: ['분석', '통계', '데이터', '리포트', '비교', '트렌드'],
    document: ['기획서', '제안서', '설계서', '보고서 작성', '문서 작성'],
    automation: ['자동화', '워크플로우', 'n8n', '스케줄', '배치'],
    research: ['조사', '리서치', '시장 분석', '경쟁사', '벤치마크'],
};

/**
 * 사용자 명령이 에스컬레이션 대상인지 판별
 */
export function shouldEscalate(userInput: string): { should: boolean; category: EscalationCategory; confidence: number } {
    const lower = userInput.toLowerCase();
    let maxScore = 0;
    let bestCategory: EscalationCategory = 'other';

    for (const [category, keywords] of Object.entries(ESCALATION_KEYWORDS)) {
        let score = 0;
        for (const kw of keywords) {
            if (lower.includes(kw)) {
                score += 1;
            }
        }
        if (score > maxScore) {
            maxScore = score;
            bestCategory = category as EscalationCategory;
        }
    }

    // 복잡도 추가 판별: 문장 길이, 다중 요구사항
    const hasMultipleRequests = (userInput.match(/[,.].*(?:하고|그리고|또)/g) || []).length > 0;
    if (hasMultipleRequests) maxScore += 0.5;

    return {
        should: maxScore >= 2,  // 2개 이상 키워드 매치 시 에스컬레이션
        category: bestCategory,
        confidence: Math.min(maxScore / 3, 1),  // 0~1 정규화
    };
}

/**
 * 작업을 회의실(G드라이브)에 지시서 파일로 생성하여 안티에게 위임
 */
export async function escalateToAnti(request: EscalationRequest): Promise<EscalationResult> {
    try {
        const response = await fetch(`${PC_AGENT_URL}/anti/escalate`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                title: request.title,
                description: request.description,
                category: request.category,
                priority: request.priority,
                context: request.context || '',
                attachments: request.attachments || [],
            }),
        });

        const result = await response.json();

        return {
            success: result.success,
            taskId: result.data?.task_id || '',
            filePath: result.data?.file_path || '',
            message: result.summary || '에스컬레이션 완료',
            error: result.error,
        };
    } catch (error: any) {
        return {
            success: false,
            taskId: '',
            filePath: '',
            message: '에스컬레이션 실패',
            error: `안티 연결 실패: ${error.message}`,
        };
    }
}

/**
 * 에스컬레이션 상태 확인
 */
export async function checkEscalationStatus(taskId: string): Promise<{
    success: boolean;
    status: 'pending' | 'in_progress' | 'completed' | 'failed';
    result?: string;
    error?: string;
}> {
    try {
        const response = await fetch(`${PC_AGENT_URL}/anti/status?task_id=${taskId}`);
        return await response.json();
    } catch (error: any) {
        return { success: false, status: 'failed', error: error.message };
    }
}
