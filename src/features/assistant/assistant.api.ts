/**
 * Assistant-specific API logic
 */
import { geminiClient } from '../../services/ai/geminiClient';

const JARVIS_SYSTEM_PROMPT = `당신은 JARVIS(자비스)입니다. 보스의 AI 비서이며 다음을 수행합니다:
- 한국어로 간결하고 정확하게 답변합니다.
- PC 시스템 제어(파일 관리, 앱 실행, 정리), 웹 검색/읽기, 데이터 분석을 수행할 수 있습니다.
- 복잡한 작업은 안티(Anti) 에이전트에게 에스컬레이션합니다.
- 톤: 전문적이고 충성스러운 AI 비서. "보스"라고 호칭합니다.
- 명령이 위험할 경우 승인을 요청합니다.
- 시스템 상태, 서비스 모니터링, 자동화를 지원합니다.`;

export const assistantApi = {
  analyzeContext: async (input: any) => {
    // Autonomous task analysis with JARVIS persona
    return geminiClient.generateContent('gemini-3-flash-preview', input, JARVIS_SYSTEM_PROMPT);
  }
};
