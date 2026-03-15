/**
 * Content FC 핸들러 — 콘텐츠 생성 (Port 3103)
 * create_document, create_spreadsheet, create_presentation, create_image, create_video, doc_convert
 */

import { HandlerContext, callApiAndReport, FCResult } from './types';

const CONTENT_API = 'http://127.0.0.1:3103';

const API_MAP: Record<string, string> = {
    create_spreadsheet: '/api/content/excel',
    create_presentation: '/api/content/ppt',
    create_image: '/api/content/image',
    create_video: '/api/content/video',
    doc_convert: '/api/content/convert',
};

export async function handleContentFC(
    functionCall: { name: string; args: any },
    ctx: HandlerContext
): Promise<FCResult> {
    console.log(`[ContentHandler] 콘텐츠 생성 감지: ${functionCall.name}`, functionCall.args);

    // create_document는 doc_type에 따라 분기
    let apiPath: string;
    if (functionCall.name === 'create_document') {
        apiPath = functionCall.args?.doc_type === 'report' ? '/api/content/report' : '/api/content/word';
    } else {
        apiPath = API_MAP[functionCall.name] || '/api/content/word';
    }

    const contentArgs = { ...functionCall.args };
    if (functionCall.name === 'create_document' && contentArgs.doc_type === 'report') {
        contentArgs.topic = contentArgs.topic || contentArgs.title;
    }

    return await callApiAndReport({
        ctx,
        apiUrl: `${CONTENT_API}${apiPath}`,
        apiBody: contentArgs,
        summarySystemPrompt: '당신은 JARVIS입니다. 콘텐츠 생성 결과를 보스에게 간결하고 명확하게 보고하세요. 생성된 파일 경로를 포함하세요.',
        errorPrefix: '콘텐츠 생성',
    });
}
