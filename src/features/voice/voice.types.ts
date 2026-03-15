export type VoiceStatus =
  | 'idle'
  | 'listening'
  | 'processing'
  | 'transcribing'
  | 'planning'
  | 'awaiting_confirmation'
  | 'executing'
  | 'speaking'
  | 'error';

export interface VoiceState {
  status: VoiceStatus;
  isMicOn: boolean;
  isSpeaking: boolean;
  interimTranscript: string;
  error?: string;
  isSupported?: boolean;
  lastErrorTime?: number;
  isSoundDetected?: boolean;
}

export type VoiceAction =
  | { type: 'SET_STATUS', payload: VoiceStatus }
  | { type: 'SET_MIC', payload: boolean }
  | { type: 'SET_SPEAKING', payload: boolean }
  | { type: 'SET_TRANSCRIPT', payload: string }
  | { type: 'SET_ERROR', payload: string | undefined };
