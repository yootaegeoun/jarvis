/**
 * JARVIS 전체 서비스 PM2 설정 — 통합 ecosystem
 * 
 * 사용법:
 *   pm2 start ecosystem.config.cjs   (전체 서비스 기동)
 *   pm2 save                         (현재 상태 영구 저장)
 *   pm2 resurrect                    (PC 부팅 시 자동 복원)
 * 
 * ⚠️ 새 서비스 추가 시 반드시 여기에도 추가하고 pm2 save 할 것!
 * ⚠️ windowsHide: true — Windows에서 콘솔 창을 숨김 (필수!)
 */

const pythonDefaults = {
  interpreter: 'python',
  autorestart: true,
  max_restarts: 5,
  windowsHide: true,
};

module.exports = {
  apps: [
    // ============================================
    // 1. Jarvis Engine — Vite 프론트엔드 (3100)
    // ============================================
    {
      name: 'Jarvis-Engine',
      script: 'node_modules/vite/bin/vite.js',
      args: '--port 3100 --host 0.0.0.0',
      cwd: 'D:\\My_project\\jarvis',
      autorestart: true,
      max_restarts: 5,
      windowsHide: true,
    },

    // ============================================
    // 2. Jarvis Python 에이전트들 (3101~3106)
    // ============================================
    {
      name: 'Jarvis-Data',
      script: 'jarvis_data_agent.py',
      cwd: 'D:\\My_project\\jarvis',
      ...pythonDefaults,
    },
    {
      name: 'Jarvis-PC',
      script: 'jarvis_pc_agent.py',
      cwd: 'D:\\My_project\\jarvis',
      ...pythonDefaults,
    },
    {
      name: 'Jarvis-Content',
      script: 'jarvis_content_agent.py',
      cwd: 'D:\\My_project\\jarvis',
      ...pythonDefaults,
    },
    {
      name: 'Jarvis-Social',
      script: 'jarvis_social_agent.py',
      cwd: 'D:\\My_project\\jarvis',
      ...pythonDefaults,
    },
    {
      name: 'Jarvis-Home',
      script: 'jarvis_home_agent.py',
      cwd: 'D:\\My_project\\jarvis',
      ...pythonDefaults,
    },
    {
      name: 'Jarvis-Web',
      script: 'jarvis_web_agent.py',
      cwd: 'D:\\My_project\\jarvis',
      ...pythonDefaults,
    },

    // ============================================
    // 3. Edge TTS 서버 (3010) — 자연스러운 음성
    // ============================================
    {
      name: 'Jarvis-TTS',
      script: 'tts-server/server.py',
      cwd: 'D:\\My_project\\jarvis',
      ...pythonDefaults,
    },

    // ============================================
    // 3-1. Voice ID 화자 인식 서버 (3107)
    // ============================================
    {
      name: 'Jarvis-VoiceID',
      script: 'voice-id-server/server.py',
      cwd: 'D:\\My_project\\jarvis',
      ...pythonDefaults,
    },

    // ============================================
    // 4. Navigator (3200)
    // ============================================
    {
      name: 'Navigator-Server',
      script: 'server.js',
      cwd: 'D:\\My_project\\navigator',
      autorestart: true,
      max_restarts: 5,
      windowsHide: true,
    },

    // ============================================
    // 5. 잘산다 어드민 (3300, 3301)
    // ============================================
    {
      name: 'Admin-Frontend',
      script: 'node_modules/vite/bin/vite.js',
      args: '--port 3300 --host 0.0.0.0',
      cwd: 'D:\\My_project\\zalsanda_admin\\frontend',
      autorestart: true,
      max_restarts: 5,
      windowsHide: true,
    },
    {
      name: 'Admin-API',
      script: 'run.py',
      cwd: 'D:\\My_project\\zalsanda_admin\\backend',
      interpreter: 'D:\\My_project\\zalsanda_admin\\backend\\venv\\Scripts\\python.exe',
      autorestart: true,
      max_restarts: 5,
      windowsHide: true,
    },

    // ============================================
    // 6. Gateway (3000)
    // ============================================
    {
      name: 'Gateway',
      script: 'node_modules/next/dist/bin/next',
      args: 'dev',
      cwd: 'D:\\My_project\\gateway',
      autorestart: true,
      max_restarts: 5,
      windowsHide: true,
    },

    // ============================================
    // 7. 말편지 API (3400)
    // ============================================
    {
      name: 'VoiceLetter-API',
      script: 'server/server.js',
      cwd: 'D:\\My_project\\voice_letter_mobile',
      autorestart: true,
      max_restarts: 5,
      windowsHide: true,
    },
  ],
};
