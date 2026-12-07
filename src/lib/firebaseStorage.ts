/**
 * Cloud Storage 인스턴스
 *
 * firebaseDb.ts(Firestore)에서 분리한 이유 — 번들 최적화.
 * Storage는 기관 신청 서류 업로드(useOrgApplication)와 의견 보내기 첨부(FeedbackForm)에서만
 * 쓴다. firebaseDb.ts에 함께 두면 Firestore를 쓰는 모든 화면이 Storage SDK까지 받게 되고,
 * firebase-db 청크(최대 단일 청크 예산 대상)도 그만큼 커진다.
 * vite.config.js의 firebase-storage 청크 그룹과 짝을 이룬다.
 */
import { getStorage } from 'firebase/storage';
import app from './firebase';

export const storage = getStorage(app);
