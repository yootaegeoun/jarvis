export const cameraService = {
  /** 카메라 시작 (전면/후면 선택 가능) */
  startCamera: async (videoRef: React.RefObject<HTMLVideoElement | null>, facingMode: 'user' | 'environment' = 'user') => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode },
        audio: false
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      return stream;
    } catch (err) {
      console.error("Camera error:", err);
      throw err;
    }
  },

  stopCamera: (videoRef: React.RefObject<HTMLVideoElement | null>) => {
    if (videoRef.current && videoRef.current.srcObject) {
      const tracks = (videoRef.current.srcObject as MediaStream).getTracks();
      tracks.forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }
  },

  /** 스냅샷 캡처 → base64 JPEG */
  captureFrame: (videoRef: React.RefObject<HTMLVideoElement | null>) => {
    if (!videoRef.current) return null;
    const canvas = document.createElement('canvas');
    canvas.width = videoRef.current.videoWidth;
    canvas.height = videoRef.current.videoHeight;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(videoRef.current, 0, 0);
      return canvas.toDataURL('image/jpeg').split(',')[1];
    }
    return null;
  },

  /** 스트림에서 스냅샷 캡처 (video 엘리먼트 없이) */
  captureFromStream: (stream: MediaStream): string | null => {
    const video = document.createElement('video');
    video.srcObject = stream;
    video.autoplay = true;
    video.playsInline = true;

    const track = stream.getVideoTracks()[0];
    if (!track) return null;

    const settings = track.getSettings();
    const canvas = document.createElement('canvas');
    canvas.width = settings.width || 640;
    canvas.height = settings.height || 480;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg', 0.85).split(',')[1];
    }
    return null;
  },

  /** 동영상 녹화 시작 */
  startRecording: (stream: MediaStream): { recorder: MediaRecorder; chunks: Blob[] } => {
    const chunks: Blob[] = [];
    const recorder = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp9' });

    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };

    recorder.start(1000); // 1초 단위 chunk
    return { recorder, chunks };
  },

  /** 동영상 녹화 중단 → Blob URL 반환 */
  stopRecording: (recorder: MediaRecorder, chunks: Blob[]): Promise<string> => {
    return new Promise((resolve) => {
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: 'video/webm' });
        resolve(URL.createObjectURL(blob));
      };
      recorder.stop();
    });
  },

  /** 전/후면 카메라 전환 */
  switchCamera: async (
    videoRef: React.RefObject<HTMLVideoElement | null>,
    currentStream: MediaStream | null,
    currentFacing: 'user' | 'environment'
  ): Promise<{ stream: MediaStream; facing: 'user' | 'environment' }> => {
    // 현재 스트림 정지
    if (currentStream) {
      currentStream.getTracks().forEach(t => t.stop());
    }
    const newFacing = currentFacing === 'user' ? 'environment' : 'user';
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: newFacing },
      audio: false
    });
    if (videoRef.current) {
      videoRef.current.srcObject = stream;
    }
    return { stream, facing: newFacing };
  }
};
