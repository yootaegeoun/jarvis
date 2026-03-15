/**
 * ContentResultCard — 콘텐츠 생성 결과 카드 UI
 * Phase 3: Word/Excel/PPT/Image/Report 결과를 시각적으로 표시
 */
import React from 'react';
import { FileText, Table, Presentation, Image, FileCheck, Download, ExternalLink } from 'lucide-react';

interface ContentResultCardProps {
    result: any;
}

const CONTENT_AGENT_URL = 'http://127.0.0.1:3103';

const contentIconMap: Record<string, { icon: React.ReactNode; color: string; label: string }> = {
    create_word:   { icon: <FileText size={18} />,    color: '#2b7cd0', label: 'Word 문서' },
    create_excel:  { icon: <Table size={18} />,       color: '#1d8348', label: 'Excel 시트' },
    create_ppt:    { icon: <Presentation size={18} />,color: '#d35400', label: 'PowerPoint' },
    create_image:  { icon: <Image size={18} />,       color: '#8e44ad', label: '이미지' },
    create_report: { icon: <FileCheck size={18} />,   color: '#2980b9', label: '보고서' },
    create_video:  { icon: <FileCheck size={18} />,   color: '#9b59b6', label: '동영상' },
    email_send:    { icon: <FileCheck size={18} />,   color: '#1abc9c', label: '이메일' },
    youtube_upload:{ icon: <FileCheck size={18} />,   color: '#e74c3c', label: '유튜브' },
    blog_post:     { icon: <FileCheck size={18} />,   color: '#3498db', label: '블로그' },
    sns_post:      { icon: <FileCheck size={18} />,   color: '#e67e22', label: 'SNS' },
    smart_light:   { icon: <FileCheck size={18} />,   color: '#f1c40f', label: '조명' },
    smart_device:  { icon: <FileCheck size={18} />,   color: '#16a085', label: '가전' },
    smart_sensor:  { icon: <FileCheck size={18} />,   color: '#2ecc71', label: '센서' },
    smart_routine: { icon: <FileCheck size={18} />,   color: '#9b59b6', label: '루틴' },
};

const CONTENT_ACTIONS = [
    'create_word', 'create_excel', 'create_ppt', 'create_image', 'create_video', 'create_report',
    'email_send', 'youtube_upload', 'blog_post', 'sns_post',
    'smart_light', 'smart_device', 'smart_sensor', 'smart_routine',
];

export function isContentResult(result: any): boolean {
    return result && result.success && CONTENT_ACTIONS.includes(result.action);
}

export const ContentResultCard: React.FC<ContentResultCardProps> = ({ result }) => {
    if (!result || !result.success) return null;

    const action = result.action || '';
    const meta = contentIconMap[action] || { icon: <FileCheck size={18} />, color: '#00c896', label: '콘텐츠' };
    const data = result.data || {};

    const downloadUrl = data.filename
        ? `${CONTENT_AGENT_URL}/api/content/download/${data.filename}`
        : null;

    return (
        <div style={{
            background: `linear-gradient(135deg, ${meta.color}12, ${meta.color}06)`,
            border: `1px solid ${meta.color}30`,
            borderRadius: '14px',
            padding: '16px 18px',
            marginTop: '8px',
            fontSize: '13px',
        }}>
            {/* 헤더 */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
                <div style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    width: '36px', height: '36px', borderRadius: '10px',
                    background: `${meta.color}18`, color: meta.color,
                }}>
                    {meta.icon}
                </div>
                <div>
                    <div style={{ fontWeight: 700, fontSize: '14px', color: meta.color }}>
                        {meta.label} 생성 완료
                    </div>
                    <div style={{ fontSize: '11px', color: '#999', marginTop: '2px' }}>
                        {data.title || data.prompt || ''}
                    </div>
                </div>
            </div>

            {/* 메타 정보 */}
            <div style={{
                display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
                gap: '8px', marginBottom: '12px',
            }}>
                {data.filename && (
                    <MetaChip label="파일명" value={data.filename} />
                )}
                {data.page_count != null && (
                    <MetaChip label="페이지" value={`${data.page_count}개`} />
                )}
                {data.slide_count != null && (
                    <MetaChip label="슬라이드" value={`${data.slide_count}장`} />
                )}
                {data.row_count != null && (
                    <MetaChip label="데이터 행" value={`${data.row_count}행`} />
                )}
                {data.column_count != null && (
                    <MetaChip label="열" value={`${data.column_count}열`} />
                )}
                {data.size && (
                    <MetaChip label="크기" value={data.size} />
                )}
                {data.style && (
                    <MetaChip label="스타일" value={data.style} />
                )}
            </div>

            {/* 다운로드 버튼 */}
            {downloadUrl && (
                <a
                    href={downloadUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                        display: 'inline-flex', alignItems: 'center', gap: '6px',
                        padding: '8px 16px', borderRadius: '8px',
                        background: meta.color, color: '#fff',
                        fontSize: '12px', fontWeight: 600,
                        textDecoration: 'none',
                        transition: 'opacity 0.2s',
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.opacity = '0.85')}
                    onMouseLeave={(e) => (e.currentTarget.style.opacity = '1')}
                >
                    <Download size={14} />
                    파일 다운로드
                </a>
            )}

            {/* 파일 경로 */}
            {data.filepath && (
                <div style={{
                    marginTop: '8px', fontSize: '11px', color: '#777',
                    display: 'flex', alignItems: 'center', gap: '4px',
                }}>
                    <ExternalLink size={11} />
                    {data.filepath}
                </div>
            )}
        </div>
    );
};

const MetaChip: React.FC<{ label: string; value: string }> = ({ label, value }) => (
    <div style={{
        padding: '6px 10px', borderRadius: '8px',
        background: 'rgba(255,255,255,0.05)',
        border: '1px solid rgba(255,255,255,0.06)',
    }}>
        <div style={{ fontSize: '10px', color: '#888', marginBottom: '2px' }}>{label}</div>
        <div style={{ fontSize: '12px', fontWeight: 500, wordBreak: 'break-all' }}>{value}</div>
    </div>
);
