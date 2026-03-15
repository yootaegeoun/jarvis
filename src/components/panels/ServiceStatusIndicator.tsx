/**
 * ServiceStatusIndicator — 자비스 자가 진단 UI
 * 사이드바 하단에 서비스 헬스 표시 + 재시작 기능
 */
import React, { useEffect, useState, useCallback, useRef } from 'react';
import { Activity, RefreshCw, CheckCircle, AlertTriangle, XCircle } from 'lucide-react';
import {
    type SystemHealth,
    type ServiceStatus,
    startHealthMonitor,
    stopHealthMonitor,
    onHealthChange,
    runHealthCheck,
    restartService,
} from '../../services/healthMonitor';

interface ServiceStatusIndicatorProps {
    isDarkMode: boolean;
}

const statusConfig = {
    healthy:  { icon: <CheckCircle size={12} />,   color: '#00c896', bgColor: 'rgba(0, 200, 150, 0.12)' },
    degraded: { icon: <AlertTriangle size={12} />,  color: '#f59e0b', bgColor: 'rgba(245, 158, 11, 0.12)' },
    critical: { icon: <XCircle size={12} />,         color: '#ef4444', bgColor: 'rgba(239, 68, 68, 0.12)' },
};

const serviceStatusIcon = {
    online:  <CheckCircle size={10} style={{ color: '#00c896' }} />,
    offline: <XCircle size={10} style={{ color: '#ef4444' }} />,
    unknown: <Activity size={10} style={{ color: '#888' }} />,
};

export const ServiceStatusIndicator: React.FC<ServiceStatusIndicatorProps> = ({ isDarkMode }) => {
    const [health, setHealth] = useState<SystemHealth | null>(null);
    const [expanded, setExpanded] = useState(false);
    const [restarting, setRestarting] = useState<string | null>(null);
    const containerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        startHealthMonitor(30000);
        const unsubscribe = onHealthChange(setHealth);
        return () => {
            unsubscribe();
            stopHealthMonitor();
        };
    }, []);

    // 바깥 클릭 시 팝업 닫기
    useEffect(() => {
        if (!expanded) return;
        const handleClickOutside = (e: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
                setExpanded(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [expanded]);

    const handleRestart = useCallback(async (serviceName: string) => {
        setRestarting(serviceName);
        const result = await restartService(serviceName);
        setRestarting(null);
        if (!result.success) {
            console.error(`[SelfRepair] ${result.message}`);
        }
    }, []);

    const handleRefresh = useCallback(async () => {
        await runHealthCheck();
    }, []);

    if (!health) return null;

    const config = statusConfig[health.overall] || statusConfig.healthy;

    return (
        <div style={{ position: 'relative' }} ref={containerRef}>
            {/* 상태 뱃지 — 항상 "자가진단" 표시 */}
            <button
                onClick={() => setExpanded(!expanded)}
                style={{
                    display: 'flex', alignItems: 'center', gap: '6px',
                    padding: '4px 10px', borderRadius: '8px',
                    background: config.bgColor,
                    border: 'none', cursor: 'pointer',
                    fontSize: '11px', fontWeight: 600,
                    color: config.color,
                    transition: 'all 0.2s',
                }}
                title="서비스 상태 보기"
            >
                {config.icon}
                <span>자가진단</span>
            </button>

            {/* 확장 패널 — 위쪽으로 열림 */}
            {expanded && (
                <div style={{
                    position: 'absolute', bottom: '40px', left: 0,
                    minWidth: '280px', padding: '14px',
                    borderRadius: '12px',
                    background: isDarkMode ? '#222' : '#fff',
                    border: `1px solid ${isDarkMode ? '#333' : '#e2e8f0'}`,
                    boxShadow: '0 8px 32px rgba(0,0,0,0.3)',
                    zIndex: 200,
                }}>
                    {/* 헤더 */}
                    <div style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                        marginBottom: '12px', paddingBottom: '8px',
                        borderBottom: `1px solid ${isDarkMode ? '#333' : '#e2e8f0'}`,
                    }}>
                        <span style={{ fontWeight: 700, fontSize: '13px', color: isDarkMode ? '#fff' : '#1a1a1a' }}>
                            🩺 자가 진단
                        </span>
                        <button
                            onClick={handleRefresh}
                            style={{
                                display: 'flex', alignItems: 'center', gap: '4px',
                                padding: '3px 8px', borderRadius: '6px',
                                background: isDarkMode ? '#333' : '#f1f5f9',
                                border: 'none', cursor: 'pointer',
                                fontSize: '10px', color: isDarkMode ? '#aaa' : '#64748b',
                            }}
                        >
                            <RefreshCw size={10} /> 새로고침
                        </button>
                    </div>

                    {/* 서비스 목록 */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        {health.services.map((svc: ServiceStatus) => (
                            <div key={svc.name} style={{
                                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                                padding: '8px 10px', borderRadius: '8px',
                                background: isDarkMode ? '#2a2a2a' : '#f8fafc',
                            }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    {serviceStatusIcon[svc.status]}
                                    <div>
                                        <div style={{ fontSize: '12px', fontWeight: 600, color: isDarkMode ? '#ddd' : '#333' }}>
                                            {svc.name}
                                        </div>
                                        <div style={{ fontSize: '10px', color: '#888' }}>
                                            :{svc.port} · {svc.status === 'online' ? `${svc.responseTime}ms` : (svc.error || '연결 불가')}
                                        </div>
                                    </div>
                                </div>

                                {svc.status === 'offline' && (
                                    <button
                                        onClick={() => handleRestart(svc.name)}
                                        disabled={restarting === svc.name}
                                        style={{
                                            padding: '3px 10px', borderRadius: '6px',
                                            background: restarting === svc.name ? '#555' : '#ef4444',
                                            border: 'none', cursor: restarting === svc.name ? 'wait' : 'pointer',
                                            fontSize: '10px', fontWeight: 600, color: '#fff',
                                            transition: 'all 0.2s',
                                        }}
                                    >
                                        {restarting === svc.name ? '재시작 중...' : '🔧 수리'}
                                    </button>
                                )}
                                {svc.status === 'online' && (
                                    <span style={{ fontSize: '10px', color: '#00c896', fontWeight: 600 }}>정상</span>
                                )}
                            </div>
                        ))}
                    </div>

                    {/* 마지막 체크 시각 */}
                    <div style={{ marginTop: '10px', fontSize: '9px', color: '#888', textAlign: 'right' }}>
                        마지막 점검: {health.lastFullCheck ? new Date(health.lastFullCheck).toLocaleTimeString('ko-KR') : '-'}
                    </div>
                </div>
            )}
        </div>
    );
};
