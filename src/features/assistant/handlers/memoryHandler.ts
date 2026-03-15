import { HandlerContext, FCResult, callApiAndReport } from './types';

export const handleMemoryFC = async (
    fc: any,
    ctx: HandlerContext
): Promise<FCResult> => {
    switch (fc.name) {
        case 'remember_preference': {
            return await callApiAndReport({
                ctx,
                apiUrl: 'http://localhost:3101/api/memory/preferences',
                apiBody: fc.args,
                summarySystemPrompt: `보스의 설정이나 지시사항을 방금 영구 메모리에 기록했습니다.
                "${fc.args.preference_key}" 항목에 대해 "${fc.args.preference_value}"라고 저장했습니다.
                이 사실을 파악하고 "보스, 지시사항을 완벽히 숙지하고 메모리에 각인했습니다. 앞으로는 이 지침에 따르겠습니다."라는 톤으로 다짐 단단히 하세요. 비서처럼 대답하십시오.`,
                errorPrefix: '기억 저장',
            });
        }
        default:
            return { handled: false };
    }
};
