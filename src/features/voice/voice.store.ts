import { VoiceState, VoiceStatus } from './voice.types';

type Listener = () => void;

class VoiceStore {
  private listeners: Set<Listener> = new Set();

  public state: VoiceState = {
    status: 'idle',
    isMicOn: false,
    isSpeaking: false,
    interimTranscript: '',
    isSupported: true,
    isSoundDetected: false
  };

  public subscribe(listener: Listener) {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  private notify() {
    this.listeners.forEach(l => l());
  }

  public setSoundDetected(isDetected: boolean) {
    this.state.isSoundDetected = isDetected;
    this.notify();
  }

  public setStatus(status: VoiceStatus) {
    this.state.status = status;
    this.notify();
  }

  public setMic(isOn: boolean) {
    this.state.isMicOn = isOn;
    if (!isOn) this.state.status = 'idle';
    else if (this.state.status === 'idle') this.state.status = 'listening';
    this.notify();
  }

  public setSpeaking(isSpeaking: boolean) {
    this.state.isSpeaking = isSpeaking;
    if (isSpeaking) this.state.status = 'speaking';
    else if (this.state.status === 'speaking') this.state.status = 'idle';
    this.notify();
  }

  public setSupported(isSupported: boolean) {
    this.state.isSupported = isSupported;
    this.notify();
  }

  public setTranscript(text: string) {
    this.state.interimTranscript = text;
    this.notify();
  }

  private _errorTimer: ReturnType<typeof setTimeout> | null = null;

  public setError(error: string | undefined) {
    // 기존 타이머 정리
    if (this._errorTimer) { clearTimeout(this._errorTimer); this._errorTimer = null; }

    this.state.error = error;
    if (error) {
      this.state.status = 'error';
      this.state.lastErrorTime = Date.now();

      // 5초 후 자동 해제
      this._errorTimer = setTimeout(() => {
        this.state.error = undefined;
        if (this.state.status === 'error') {
          this.state.status = this.state.isMicOn ? 'listening' : 'idle';
        }
        this.notify();
      }, 5000);
    }
    this.notify();
  }
}

export const voiceStore = new VoiceStore();

// Hook for components
import { useState, useEffect } from 'react';
export function useVoiceStatus() {
  const [state, setState] = useState(voiceStore.state);

  useEffect(() => {
    return voiceStore.subscribe(() => {
      setState({ ...voiceStore.state });
    });
  }, []);

  return state;
}
