/**
 * ApprovalModal — 🔴 위험 명령 승인 팝업
 * Phase 1: 삭제/종료 등 위험 명령 시 보스 확인 요청
 */
import React from 'react';
import { ShieldAlert, Check, X } from 'lucide-react';

interface ApprovalModalProps {
    message: string;
    onApprove: () => void;
    onReject: () => void;
}

export const ApprovalModal: React.FC<ApprovalModalProps> = ({ message, onApprove, onReject }) => {
    return (
        <div style={{
            position: 'fixed',
            top: 0, left: 0, right: 0, bottom: 0,
            background: 'rgba(0, 0, 0, 0.6)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            zIndex: 9999,
            backdropFilter: 'blur(4px)',
        }}>
            <div style={{
                background: '#1a1a2e',
                border: '1px solid rgba(255, 100, 100, 0.3)',
                borderRadius: '16px',
                padding: '28px 32px',
                maxWidth: '420px',
                width: '90%',
                boxShadow: '0 20px 60px rgba(0, 0, 0, 0.5)',
            }}>
                {/* 아이콘 + 제목 */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
                    <div style={{
                        background: 'rgba(255, 100, 100, 0.15)',
                        borderRadius: '12px',
                        padding: '10px',
                        display: 'flex',
                    }}>
                        <ShieldAlert size={24} color="#ff6b6b" />
                    </div>
                    <div>
                        <div style={{ fontSize: '16px', fontWeight: 700, color: '#ff6b6b' }}>보스, 확인이 필요합니다</div>
                        <div style={{ fontSize: '12px', color: '#888', marginTop: '2px' }}>위험 등급 명령</div>
                    </div>
                </div>

                {/* 메시지 */}
                <div style={{
                    background: 'rgba(255, 100, 100, 0.05)',
                    border: '1px solid rgba(255, 100, 100, 0.15)',
                    borderRadius: '10px',
                    padding: '14px 16px',
                    fontSize: '14px',
                    lineHeight: '1.6',
                    color: '#ccc',
                    marginBottom: '20px',
                }}>
                    {message}
                </div>

                {/* 버튼 */}
                <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                    <button
                        onClick={onReject}
                        style={{
                            background: 'rgba(255, 255, 255, 0.06)',
                            border: '1px solid rgba(255, 255, 255, 0.1)',
                            borderRadius: '10px',
                            padding: '10px 20px',
                            color: '#aaa',
                            cursor: 'pointer',
                            fontSize: '14px',
                            display: 'flex', alignItems: 'center', gap: '6px',
                            transition: 'all 0.2s',
                        }}
                        onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(255,255,255,0.1)')}
                        onMouseLeave={(e) => (e.currentTarget.style.background = 'rgba(255,255,255,0.06)')}
                    >
                        <X size={16} /> 거부
                    </button>
                    <button
                        onClick={onApprove}
                        style={{
                            background: 'linear-gradient(135deg, #ff6b6b 0%, #ee5a24 100%)',
                            border: 'none',
                            borderRadius: '10px',
                            padding: '10px 24px',
                            color: '#fff',
                            cursor: 'pointer',
                            fontSize: '14px',
                            fontWeight: 600,
                            display: 'flex', alignItems: 'center', gap: '6px',
                            transition: 'all 0.2s',
                            boxShadow: '0 4px 15px rgba(255, 107, 107, 0.3)',
                        }}
                        onMouseEnter={(e) => (e.currentTarget.style.transform = 'translateY(-1px)')}
                        onMouseLeave={(e) => (e.currentTarget.style.transform = 'translateY(0)')}
                    >
                        <Check size={16} /> 승인
                    </button>
                </div>
            </div>
        </div>
    );
};
