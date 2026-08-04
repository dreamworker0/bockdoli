// FCM Service Worker에 .env의 Firebase 설정을 빌드 시 자동 주입
import { readFileSync, writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { config } from 'dotenv';
import { cleanEnv } from '../src/lib/env';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = join(__dirname, '..');

// .env 로드
config({ path: join(rootDir, '.env') });

const template = readFileSync(
    join(rootDir, 'public', 'firebase-messaging-sw.template.js'),
    'utf-8'
);

// cleanEnv 필수 — BOM이 섞인 값이 SW 설정에 그대로 구워지면 백그라운드 푸시가 조용히 깨진다
const output = template
    .replace('__FIREBASE_API_KEY__', cleanEnv(process.env.VITE_FIREBASE_API_KEY) || '')
    .replace('__FIREBASE_AUTH_DOMAIN__', cleanEnv(process.env.VITE_FIREBASE_AUTH_DOMAIN) || '')
    .replace('__FIREBASE_PROJECT_ID__', cleanEnv(process.env.VITE_FIREBASE_PROJECT_ID) || '')
    .replace('__FIREBASE_STORAGE_BUCKET__', cleanEnv(process.env.VITE_FIREBASE_STORAGE_BUCKET) || '')
    .replace('__FIREBASE_MESSAGING_SENDER_ID__', cleanEnv(process.env.VITE_FIREBASE_MESSAGING_SENDER_ID) || '')
    .replace('__FIREBASE_APP_ID__', cleanEnv(process.env.VITE_FIREBASE_APP_ID) || '');

writeFileSync(
    join(rootDir, 'public', 'firebase-messaging-sw.js'),
    output,
    'utf-8'
);

console.log('✅ firebase-messaging-sw.js generated from template');
