import React from 'react';

export interface Usage {
  promptTokens: number;
  candidatesTokens: number;
  totalTokens: number;
}

export interface Message {
  id: string;
  sender: 'JARVIS' | 'USER';
  text: string;
  timestamp: string;
  usage?: Usage;
  pcResult?: any;           // Phase 1: PC 제어 결과 데이터
  needsApproval?: boolean;  // Phase 1: 🔴 위험 명령 승인 필요 여부
  isStreaming?: boolean;    // 🚀 스트리밍 중 여부 (실시간 텍스트 표시)
}

export interface ChatSession {
  id: string;
  title: string;
  messages: Message[];
  icon?: React.ReactNode;
}

export interface AppSettings {
  language: string;
  hardwareAcceleration: boolean;
  responseStyle: string;
  voiceEnabled: boolean;
  volume: number;
  micSensitivity: number;
  customInstructions: string;
}

export interface VoiceState {
  isMicOn: boolean;
  isSpeaking: boolean;
  interimTranscript: string;
}

export interface VisionState {
  isCameraOn: boolean;
  isRecording: boolean;
  selectedFile: { data: string; mimeType: string } | null;
}

export interface TaskState {
  status: 'idle' | 'running' | 'completed' | 'failed';
  progress: number;
  activeStep?: string;
}

export interface DiagnosticsLogEntry {
  id: string;
  timestamp: string;
  level: 'info' | 'warn' | 'error' | 'debug';
  message: string;
  source: string;
}
