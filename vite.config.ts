import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';
import dotenv from 'dotenv';
import fs from 'fs';

// Load from Vault
const vaultPath = 'D:\\My_project\\Vault\\.env';
if (fs.existsSync(vaultPath)) {
  dotenv.config({ path: vaultPath });
}

// 다중 API 키 수집 (GEMINI_API_KEY, GEMINI_API_KEY_2, GEMINI_API_KEY_3 ...)
const cleanKey = (k: string) => k.replace(/^["']|["']$/g, '').trim();
const apiKeys: string[] = [];
const mainKey = cleanKey(process.env.GEMINI_API_KEY || '');
if (mainKey) apiKeys.push(mainKey);
for (let i = 2; i <= 5; i++) {
  const k = cleanKey(process.env[`GEMINI_API_KEY_${i}`] || '');
  if (k) apiKeys.push(k);
}

export default defineConfig(({ mode }) => {
  return {
    plugins: [react(), tailwindcss()],
    define: {
      __GEMINI_API_KEY__: JSON.stringify(apiKeys[0] || ''),
      __GEMINI_API_KEYS__: JSON.stringify(apiKeys),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      port: 3100,
      host: '0.0.0.0',
      allowedHosts: ['jarvis.taeguni.com'],
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: {
        ignored: [
          '**/data/**',
          '**/generated/**',
          '**/tokens/**',
          '**/*.log',
          '**/*.py',
          '**/tts-server/**',
          '**/voice-id-server/**',
          '**/data-server/**',
        ],
      },
    },
  };
});

