/**
 * Social FC 핸들러 — 소셜/플랫폼 연동 (Port 3104)
 * email_send, email_read, youtube_upload, youtube_comments, blog_post, sns_post
 */

import { HandlerContext, callApiAndReport, FCResult } from './types';

const SOCIAL_API = 'http://127.0.0.1:3104';

const API_MAP: Record<string, string> = {
    email_send: '/api/social/email',
    email_read: '/api/social/email/inbox',
    youtube_upload: '/api/social/youtube',
    youtube_comments: '/api/social/youtube/comments',
    blog_post: '/api/social/blog',
    sns_post: '/api/social/sns',
};

export async function handleSocialFC(
    functionCall: { name: string; args: any },
    ctx: HandlerContext
): Promise<FCResult> {
    console.log(`[SocialHandler] 소셜 명령 감지: ${functionCall.name}`, functionCall.args);

    const apiPath = API_MAP[functionCall.name];
    if (!apiPath) {
        console.warn(`[SocialHandler] 미지원 소셜 도구: ${functionCall.name}`);
        return { handled: false };
    }

    return await callApiAndReport({
        ctx,
        apiUrl: `${SOCIAL_API}${apiPath}`,
        apiBody: functionCall.args || {},
        summarySystemPrompt: '당신은 JARVIS입니다. 소셜/플랫폼 작업 결과를 보스에게 간결하고 명확하게 보고하세요.',
        errorPrefix: '소셜 명령',
    });
}
