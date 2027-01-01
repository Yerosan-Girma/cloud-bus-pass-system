import fs from 'node:fs';
import { defineConfig } from '@playwright/test';

for (const envPath of ['.env', 'backend/.env']) {
  if (fs.existsSync(envPath) && typeof process.loadEnvFile === 'function') {
    process.loadEnvFile(envPath);
  }
}

const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const localChannel =
  process.env.PW_CHANNEL ||
  (fs.existsSync(chromePath) ? 'chrome' : fs.existsSync(edgePath) ? 'msedge' : undefined);

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 45000,
  use: {
    baseURL: process.env.FRONTEND_URL || 'http://localhost:5173',
    ...(process.env.PW_EXECUTABLE ? { launchOptions: { executablePath: process.env.PW_EXECUTABLE } } : {}),
    trace: 'on-first-retry',
    ...(localChannel ? { channel: localChannel } : {})
  }
});
