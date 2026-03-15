/**
 * PcResultCard — PC 제어 결과 카드 UI
 * Phase 1: 파일 검색 결과, 시스템 정보 등을 카드형으로 표시
 */
import React from 'react';
import { Monitor, HardDrive, FileSearch, FolderOpen, Cpu, Trash2 } from 'lucide-react';

interface PcResultCardProps {
    result: any;
}

const iconMap: Record<string, React.ReactNode> = {
    file_search: <FileSearch size={16} />,
    system_info: <Monitor size={16} />,
    app_list: <Cpu size={16} />,
    app_launch: <Monitor size={16} />,
    app_kill: <Trash2 size={16} />,
    cleanup: <Trash2 size={16} />,
};

export const PcResultCard: React.FC<PcResultCardProps> = ({ result }) => {
    if (!result || !result.success) return null;

    const action = result.action || '';
    const icon = iconMap[action] || <HardDrive size={16} />;
    const data = result.data || {};

    return (
        <div style={{
            background: 'rgba(0, 200, 150, 0.08)',
            border: '1px solid rgba(0, 200, 150, 0.2)',
            borderRadius: '12px',
            padding: '14px 16px',
            marginTop: '8px',
            fontSize: '13px',
        }}>
            {/* 헤더 */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px', color: '#00c896' }}>
                {icon}
                <span style={{ fontWeight: 600 }}>{result.summary}</span>
            </div>

            {/* 파일 목록 */}
            {data.files && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    {data.files.slice(0, 10).map((f: any, i: number) => (
                        <div key={i} style={{
                            display: 'flex', justifyContent: 'space-between',
                            padding: '4px 8px', borderRadius: '6px',
                            background: 'rgba(255,255,255,0.03)',
                        }}>
                            <span>{f.is_dir ? '📁' : '📄'} {f.name}</span>
                            <span style={{ color: '#888', fontSize: '12px' }}>{f.size} · {f.modified}</span>
                        </div>
                    ))}
                    {data.count > 10 && (
                        <div style={{ color: '#888', fontSize: '12px', textAlign: 'center', marginTop: '4px' }}>
                            +{data.count - 10}개 더...
                        </div>
                    )}
                </div>
            )}

            {/* 시스템 정보 — CPU/메모리/디스크 */}
            {data.cpu && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                    <InfoItem label="CPU" value={`${data.cpu.percent}% (${data.cpu.count}코어)`} />
                    {data.memory && <InfoItem label="메모리" value={`${data.memory.percent}% (${data.memory.used} / ${data.memory.total})`} />}
                </div>
            )}

            {data.disk && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '8px' }}>
                    {data.disk.map((d: any, i: number) => (
                        <div key={i} style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 8px', background: 'rgba(255,255,255,0.03)', borderRadius: '6px' }}>
                            <span>💾 {d.device}</span>
                            <span style={{ color: '#888', fontSize: '12px' }}>{d.free} 남음 / {d.total} ({d.percent}%)</span>
                        </div>
                    ))}
                </div>
            )}

            {/* 프로세스 목록 */}
            {data.processes && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    {data.processes.slice(0, 8).map((p: any, i: number) => (
                        <div key={i} style={{
                            display: 'flex', justifyContent: 'space-between',
                            padding: '4px 8px', borderRadius: '6px',
                            background: 'rgba(255,255,255,0.03)',
                        }}>
                            <span>⚙️ {p.name}</span>
                            <span style={{ color: '#888', fontSize: '12px' }}>{p.memory_mb}MB</span>
                        </div>
                    ))}
                </div>
            )}

            {/* 정리 결과 */}
            {data.items && (
                <div>
                    <div style={{ color: '#888', fontSize: '12px', marginBottom: '4px' }}>
                        {data.total_count}개 항목 · {data.total_size}
                        {result.dry_run && ' (미리보기)'}
                    </div>
                </div>
            )}

            {/* 폴더 정리 결과 */}
            {data.moved && data.moved.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    {Object.entries(
                        data.moved.reduce((acc: any, m: any) => {
                            acc[m.category] = (acc[m.category] || 0) + 1;
                            return acc;
                        }, {})
                    ).map(([cat, count]: any) => (
                        <div key={cat} style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 8px', background: 'rgba(255,255,255,0.03)', borderRadius: '6px' }}>
                            <span>📂 {cat}</span>
                            <span style={{ color: '#888', fontSize: '12px' }}>{count}개 파일</span>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

const InfoItem: React.FC<{ label: string; value: string }> = ({ label, value }) => (
    <div style={{ padding: '6px 8px', background: 'rgba(255,255,255,0.03)', borderRadius: '6px' }}>
        <div style={{ color: '#888', fontSize: '11px' }}>{label}</div>
        <div style={{ fontSize: '13px', fontWeight: 500 }}>{value}</div>
    </div>
);
