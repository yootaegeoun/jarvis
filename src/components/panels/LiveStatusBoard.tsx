import React from 'react';
import { motion } from 'motion/react';
import { useExecutionStatus } from '../../features/execution/useExecutionStatus';
import { taskExecutionEngine } from '../../features/execution/executionEngine';
import { executionStore } from '../../features/execution/executionStore';
import { useVoiceStatus } from '../../features/voice/voice.store';

interface LiveStatusBoardProps {
  isDarkMode: boolean;
  cpuUsage: number;
  memUsage: string;
  memPercent: number;
  totalTokens: number;
}

export const LiveStatusBoard: React.FC<LiveStatusBoardProps> = ({
  isDarkMode,
  cpuUsage,
  memUsage,
  memPercent,
  totalTokens
}) => {
  const { activeTask, proposedTask, executionLogs } = useExecutionStatus();
  const voiceState = useVoiceStatus();

  // Helper for voice status display
  const getVoiceStatusInfo = () => {
    switch (voiceState.status) {
      case 'idle': return { label: 'IDLE', color: 'text-white/20' };
      case 'listening': return { label: 'LISTENING', color: 'text-emerald-500' };
      case 'transcribing': return { label: 'TRANSCRIBING', color: 'text-blue-500' };
      case 'planning': return { label: 'PLANNING', color: 'text-purple-500' };
      case 'awaiting_confirmation': return { label: 'AWAITING RESPONSE', color: 'text-amber-500' };
      case 'executing': return { label: 'EXECUTING', color: 'text-emerald-400' };
      case 'speaking': return { label: 'SPEAKING', color: 'text-white' };
      case 'error': return { label: 'ERROR', color: 'text-red-500' };
      default: return { label: 'IDLE', color: 'text-white/20' };
    }
  };

  const voiceStatus = getVoiceStatusInfo();

  const handleTestTask = () => {
    if (activeTask) return;
    taskExecutionEngine.runTask({
      id: `task-${Date.now()}`,
      title: '시스템 자원 정밀 분석',
      status: 'idle',
      steps: [
        { id: '1', type: 'DIAGNOSTIC_CHECK', title: 'CPU 클러스터 진단', status: 'idle', order: 1, retryCount: 0 },
        { id: '2', type: 'GENERAL_ACTION', title: '클라우드 가용 영역 검증', status: 'idle', order: 2, retryCount: 0 },
        { id: '3', type: 'DIAGNOSTIC_CHECK', title: '보안 레이어 무결성 스캔', status: 'idle', order: 3, retryCount: 0 },
        { id: '4', type: 'GENERAL_ACTION', title: '최종 분석 보고서 생성', status: 'idle', order: 4, retryCount: 0 }
      ],
      progress: 0,
      context: {},
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });
  };

  const handleConfirmTask = () => {
    if (proposedTask) {
      taskExecutionEngine.runTask(proposedTask);
      executionStore.setProposedTask(null);
    }
  };

  const handleCancelTask = () => {
    executionStore.setProposedTask(null);
  };

  const activeStep = activeTask?.steps.find(s => s.status === 'running');
  const completedCount = activeTask?.steps.filter(s => s.status === 'completed').length || 0;
  const failedCount = activeTask?.steps.filter(s => s.status === 'failed').length || 0;
  const totalCount = activeTask?.steps.length || 0;

  return (
    <div className="space-y-6 px-8">
      {/* Voice Status Indicator */}
      <div className={`p-4 rounded-xl border-2 border-dashed transition-all duration-300 ${isDarkMode ? 'bg-white/[0.02] border-white/5' : 'bg-slate-50 border-slate-200'}`}>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-3">
            <div className="relative">
              <div className={`size-2.5 rounded-full ${voiceStatus.color.replace('text-', 'bg-')} animate-pulse`} />
              {voiceState.status !== 'idle' && (
                <div className={`absolute -inset-1 rounded-full ${voiceStatus.color.replace('text-', 'bg-')} opacity-20 animate-ping`} />
              )}
            </div>
            <div className="flex flex-col">
              <span className={`text-[8px] font-black uppercase tracking-[0.2em] ${isDarkMode ? 'text-white/20' : 'text-slate-400'}`}>Voice Engine</span>
              <span className={`text-[11px] font-black system-mono ${voiceStatus.color}`}>{voiceStatus.label}</span>
            </div>
          </div>

          <div className="flex flex-col items-end">
            <span className={`text-[8px] font-bold ${voiceState.isSupported ? 'text-emerald-500/50' : 'text-red-500'}`}>
              {voiceState.isSupported ? 'BROWSER SUPPORT OK' : 'UNSUPPORTED BROWSER'}
            </span>
            <span className={`text-[8px] font-bold ${voiceState.isMicOn ? 'text-blue-500/50' : (isDarkMode ? 'text-white/10' : 'text-slate-300')}`}>
              {voiceState.isMicOn ? 'MIC ACTIVE' : 'MIC OFF'}
            </span>
            {voiceState.isMicOn && (
              <span className={`text-[8px] font-bold ${voiceState.isSoundDetected ? 'text-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]' : (isDarkMode ? 'text-white/10' : 'text-slate-300')}`}>
                {voiceState.isSoundDetected ? 'SOUND DETECTED' : 'SILENCE'}
              </span>
            )}
          </div>
        </div>

        {voiceState.error && (
          <div className="mb-3 p-2 rounded bg-red-500/5 border border-red-500/10">
            <div className="flex justify-between mb-1">
              <span className="text-[8px] font-black text-red-500 uppercase">Last Error</span>
              {voiceState.lastErrorTime && (
                <span className="text-[8px] text-red-500/40">
                  {new Date(voiceState.lastErrorTime).toLocaleTimeString([], { hour12: false })}
                </span>
              )}
            </div>
            <div className="text-[9px] text-red-400 leading-tight font-medium">
              {voiceState.error}
            </div>
          </div>
        )}

        {voiceState.interimTranscript && (
          <div className={`p-2 rounded bg-white/[0.03] text-[9px] italic font-medium leading-tight ${isDarkMode ? 'text-white/40' : 'text-slate-400'}`}>
            "{voiceState.interimTranscript}"
          </div>
        )}
      </div>

      {/* CPU Usage */}
      <div className="space-y-2">
        <div className="flex justify-between items-end">
          <span className={`system-mono text-[10px] uppercase font-bold ${isDarkMode ? 'text-white/40' : 'text-slate-400'}`}>CPU</span>
          <span className={`system-mono text-[13px] font-bold ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>{cpuUsage}%</span>
        </div>
        <div className={`w-full h-1 overflow-hidden rounded-full ${isDarkMode ? 'bg-white/5' : 'bg-slate-100'}`}>
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${cpuUsage}%` }}
            className={`h-full ${isDarkMode ? 'bg-white shadow-[0_0_8px_rgba(255,255,255,0.3)]' : 'bg-blue-600 shadow-[0_0_8px_rgba(37,99,235,0.3)]'}`}
          />
        </div>
      </div>

      {/* Memory Usage */}
      <div className="space-y-2">
        <div className="flex justify-between items-end">
          <span className={`system-mono text-[10px] uppercase font-bold ${isDarkMode ? 'text-white/40' : 'text-slate-400'}`}>MEM</span>
          <span className={`system-mono text-[13px] font-bold ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>{memUsage}</span>
        </div>
        <div className={`w-full h-1 overflow-hidden rounded-full ${isDarkMode ? 'bg-white/5' : 'bg-slate-100'}`}>
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${memPercent}%` }}
            className={`h-full ${isDarkMode ? 'bg-white shadow-[0_0_8px_rgba(255,255,255,0.3)]' : 'bg-blue-600 shadow-[0_0_8px_rgba(37,99,235,0.3)]'}`}
          />
        </div>
      </div>

      {/* Token Usage (Radial) */}
      <div className="pt-2">
        <div className="flex items-center gap-6">
          <div className="relative size-16">
            <svg className="w-full h-full transform -rotate-90">
              <circle className={isDarkMode ? 'text-white/5' : 'text-slate-100'} cx="32" cy="32" fill="transparent" r="28" stroke="currentColor" strokeWidth="4"></circle>
              <motion.circle
                initial={{ strokeDashoffset: 176 }}
                animate={{ strokeDashoffset: Math.max(0, 176 - (totalTokens / 1000000) * 176) }}
                className={isDarkMode ? 'text-white' : 'text-blue-600'}
                cx="32"
                cy="32"
                fill="transparent"
                r="28"
                stroke="currentColor"
                strokeDasharray="176"
                strokeWidth="4"
              ></motion.circle>
            </svg>
            <div className="absolute inset-0 flex items-center justify-center">
              <span className={`system-mono text-[11px] font-bold ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>
                {Math.min(100, Math.round((totalTokens / 1000000) * 100))}%
              </span>
            </div>
          </div>
          <div className="flex-1">
            <div className={`text-[9px] system-mono tracking-tight uppercase font-bold ${isDarkMode ? 'text-white/40' : 'text-slate-400'}`}>토큰 사용량</div>
            <div className={`text-[14px] system-mono font-bold ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>
              {totalTokens.toLocaleString()}
            </div>
          </div>
        </div>
      </div>

      {/* Autonomous Task Progress (Real Integration) */}
      <div className={`mt-6 pt-6 border-t ${isDarkMode ? 'border-white/5' : 'border-slate-100'}`}>
        <div className="flex justify-between items-center mb-4">
          <div
            className={`text-[10px] font-bold uppercase tracking-[0.2em] ${isDarkMode ? 'text-white/20' : 'text-slate-400'}`}
          >
            자율 작업 현황
          </div>
          {!activeTask && (
            <button
              onClick={handleTestTask}
              className={`text-[9px] font-bold px-2 py-0.5 rounded border ${isDarkMode ? 'border-white/10 text-white/40 hover:text-white' : 'border-slate-200 text-slate-400 hover:text-slate-900'}`}
            >
              TEST EXEC
            </button>
          )}
        </div>

        {proposedTask && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className={`p-4 rounded-xl border-2 border-dashed mb-6 bg-blue-500/5 ${isDarkMode ? 'border-blue-500/20' : 'border-blue-200'}`}
          >
            <div className={`text-[10px] font-black uppercase tracking-widest mb-3 ${isDarkMode ? 'text-blue-400' : 'text-blue-600'}`}>
              플래너: 작업 제안됨
            </div>
            <div className="space-y-3">
              <div className={`text-[11px] font-bold ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>
                {proposedTask.title}
              </div>
              <div className="space-y-1.5 border-l-2 border-white/5 pl-3 py-1">
                {proposedTask.steps.map(s => (
                  <div key={s.id} className="flex items-center gap-2">
                    <div className="size-1 rounded-full bg-white/20" />
                    <span className="text-[9px] text-white/40">{s.title}</span>
                  </div>
                ))}
              </div>
              <div className="flex gap-2 pt-2">
                <button
                  onClick={handleConfirmTask}
                  className="flex-1 py-1.5 rounded-lg bg-blue-600 text-white text-[10px] font-bold uppercase transition-all hover:bg-blue-500"
                >
                  Confirm Plan
                </button>
                <button
                  onClick={handleCancelTask}
                  className={`flex-1 py-1.5 rounded-lg border text-[10px] font-bold uppercase transition-all ${isDarkMode ? 'border-white/10 text-white/40 hover:bg-white/5' : 'border-slate-200 text-slate-400 hover:bg-slate-50'}`}
                >
                  Discard
                </button>
              </div>
            </div>
          </motion.div>
        )}

        {activeTask ? (
          <div className="space-y-4">
            <div className="space-y-1">
              <div className="flex justify-between items-center">
                <span className={`text-[11px] font-bold ${isDarkMode ? 'text-white/70' : 'text-slate-600'}`}>{activeTask.title}</span>
                <span className={`text-[10px] system-mono font-bold ${activeTask.status === 'running' ? (isDarkMode ? 'text-emerald-500' : 'text-emerald-600') : (isDarkMode ? 'text-white/40' : 'text-slate-400')}`}>
                  {activeTask.status.toUpperCase()}
                </span>
              </div>
              {activeStep && (
                <div className="space-y-2 mt-2">
                  <div className="flex items-center gap-2">
                    <div className={`text-[8px] px-1.5 py-0.5 rounded font-black uppercase tracking-tighter ${isDarkMode ? 'bg-white/10 text-white/50' : 'bg-slate-100 text-slate-500'}`}>
                      {activeStep.type}
                    </div>
                    <div className={`text-[10px] font-medium truncate ${isDarkMode ? 'text-white/30' : 'text-slate-400'}`}>
                      {activeStep.title}
                    </div>
                  </div>

                  {/* Operator Specific Metadata Display */}
                  {activeStep.metadata && (
                    <div className="flex flex-wrap gap-x-3 gap-y-1 pl-1">
                      {activeStep.metadata.sourceCount !== undefined && (
                        <div className="flex items-center gap-1.5">
                          <span className="text-[8px] font-bold text-white/20 uppercase">Sources</span>
                          <span className={`text-[9px] font-bold ${isDarkMode ? 'text-blue-400' : 'text-blue-600'}`}>{activeStep.metadata.sourceCount}</span>
                        </div>
                      )}
                      {activeStep.metadata.title && (
                        <div className="flex items-center gap-1.5 max-w-[150px]">
                          <span className="text-[8px] font-bold text-white/20 uppercase">Title</span>
                          <span className={`text-[9px] font-bold truncate ${isDarkMode ? 'text-white/60' : 'text-slate-600'}`}>{activeStep.metadata.title}</span>
                        </div>
                      )}
                      {activeStep.metadata.contentLength !== undefined && (
                        <div className="flex items-center gap-1.5">
                          <span className="text-[8px] font-bold text-white/20 uppercase">Size</span>
                          <span className={`text-[9px] font-bold ${isDarkMode ? 'text-white/60' : 'text-slate-600'}`}>{(activeStep.metadata.contentLength / 1024).toFixed(1)}KB</span>
                        </div>
                      )}
                    </div>
                  )}

                  {activeStep.error && (
                    <div className="p-3 rounded-lg bg-red-500/5 border border-red-500/10 mt-1 space-y-2">
                      <div className="flex justify-between items-start">
                        <div className="text-[8px] font-black text-red-500 uppercase tracking-widest">
                          {activeStep.diagnostics?.category || 'Execution Error'}
                        </div>
                        {activeStep.retryCount > 0 && (
                          <div className={`text-[8px] font-bold px-1 rounded ${isDarkMode ? 'bg-amber-500/20 text-amber-500' : 'bg-amber-100 text-amber-700'}`}>
                            RETRY #{activeStep.retryCount}
                          </div>
                        )}
                      </div>
                      <div className="text-[10px] text-red-500/90 leading-tight font-medium">
                        {activeStep.diagnostics?.reason || activeStep.error}
                      </div>
                      {activeStep.diagnostics?.suggestedAction && (
                        <div className={`pt-2 border-t mt-1 ${isDarkMode ? 'border-white/5' : 'border-slate-200'}`}>
                          <div className={`text-[8px] font-bold uppercase ${isDarkMode ? 'text-white/20' : 'text-slate-400'}`}>Suggested Action</div>
                          <div className={`text-[9px] font-bold ${isDarkMode ? 'text-blue-400' : 'text-blue-600'}`}>
                            {activeStep.diagnostics.suggestedAction}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
              {!activeStep && activeTask.status === 'completed' && (
                <div className={`text-[10px] ${isDarkMode ? 'text-emerald-500/50' : 'text-emerald-600/50'}`}>모든 단계 완료</div>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-[10px] font-bold system-mono uppercase tracking-tighter">
                <span className={isDarkMode ? 'text-white/40' : 'text-slate-400'}>
                  단계: {completedCount}/{totalCount}
                </span>
                <span className={isDarkMode ? 'text-emerald-500' : 'text-emerald-600'}>{activeTask.progress}%</span>
              </div>
              <div className={`w-full h-1 overflow-hidden rounded-full ${isDarkMode ? 'bg-white/5' : 'bg-slate-100'}`}>
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${activeTask.progress}%` }}
                  className={`h-full ${activeTask.status === 'failed' ? 'bg-red-500' : (isDarkMode ? 'bg-emerald-500' : 'bg-emerald-600')}`}
                />
              </div>
            </div>

            {/* Execution Logs Area (Simplified) */}
            <div className={`p-3 rounded-lg border h-32 overflow-y-auto custom-scrollbar flex flex-col gap-1.5 ${isDarkMode ? 'bg-white/[0.02] border-white/5' : 'bg-slate-50 border-slate-200'}`}>
              {executionLogs.map(log => (
                <div key={log.id} className="flex gap-2 text-[9px] leading-tight">
                  <span className={`system-mono shrink-0 opacity-40 ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>{log.timestamp}</span>
                  <span className={`font-bold uppercase tracking-tighter ${log.level === 'error' ? 'text-red-500' :
                    log.level === 'success' ? 'text-emerald-500' :
                      log.level === 'warn' ? 'text-amber-500' : (isDarkMode ? 'text-white/60' : 'text-slate-600')
                    }`}>
                    [{log.taskId.split('-')[0]}]
                  </span>
                  <span className={isDarkMode ? 'text-white/40' : 'text-slate-500'}>{log.message}</span>
                </div>
              ))}
              {executionLogs.length === 0 && <div className="text-[9px] italic opacity-30 text-center py-4">대기 중...</div>}
            </div>
          </div>
        ) : (
          <div className={`p-8 text-center border-2 border-dashed rounded-xl ${isDarkMode ? 'border-white/5' : 'border-slate-100'}`}>
            <p className={`text-[10px] font-bold uppercase tracking-widest ${isDarkMode ? 'text-white/10' : 'text-slate-200'}`}>
              활성 작업 없음
            </p>
          </div>
        )}
      </div>

      {/* Diagnostics State */}
      <div className={`mt-2 pt-4 border-t ${isDarkMode ? 'border-white/5' : 'border-slate-100'}`}>
        <div className="flex items-center gap-2">
          <div className={`size-1.5 rounded-full animate-pulse ${activeTask?.status === 'failed' ? 'bg-red-500' : (activeTask?.status === 'running' ? 'bg-emerald-500' : 'bg-slate-500')}`} />
          <span className={`text-[10px] font-bold uppercase tracking-widest ${isDarkMode ? 'text-white/40' : 'text-slate-400'}`}>
            시스템 무결성: {activeTask?.status === 'failed' ? '오류 감지' : '정상'}
          </span>
        </div>
      </div>
    </div>
  );
};
