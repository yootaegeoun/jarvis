import { Message, ChatSession, AppSettings } from '../../types';

export interface AssistantState {
  selectedModel: string;
  isThinking: boolean;
  totalTokens: number;
  settings: AppSettings;
  sessions: ChatSession[];
  activeSessionId: string;
}

export type AssistantAction = 
  | { type: 'SET_MODEL', payload: string }
  | { type: 'SET_THINKING', payload: boolean }
  | { type: 'SET_TOKENS', payload: number }
  | { type: 'ADD_SESSION', payload: ChatSession }
  | { type: 'SWITCH_SESSION', payload: string }
  | { type: 'UPDATE_MESSAGES', payload: { sessionId: string, messages: Message[] } };
