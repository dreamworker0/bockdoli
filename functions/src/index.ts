// 전역 함수 옵션 — 각 함수 모듈이 로드(정의)되기 전에 적용돼야 하므로 반드시 첫 import로 둔다
import "./globalOptions";
import { initializeApp } from "firebase-admin/app";

// Firebase Admin 초기화
initializeApp();

// 데이터 백업 & 자동 퍼지
export { backupFirestore } from "./backupFirestore";
export { autoPurgeOrgs } from "./autoPurgeOrgs";

// 기관 영구 삭제 (슈퍼관리자 즉시 삭제 — autoPurgeOrgs와 같은 purgeOrganizationData 사용)
export { permanentDeleteOrg } from "./purgeOrganization";

// 기관 사용 신청 생성 (서버 검증 — 클라이언트 직접 생성 대체)
export { submitOrgApplication } from "./submitOrgApplication";

// 기관 신청 이메일 알림
export { notifyNewApplication } from "./notifyNewApplication";

// 푸시 알림 (내부 모듈 — 직접 export하지 않음)

// AI 비영리 증빙서류 자동 검증
export { autoVerifyDocument, manualAnalyzeDocument } from "./analyzeOrgDocument";

// 기관 승인 안내 발송 (Gmail 이메일 + 카카오 알림톡 — 수동 승인 UI에서 호출)
export { sendOrgApprovalEmail } from "./orgApprovalEmail";

// 기관 반려 안내 발송 (Gmail 이메일 + 카카오 알림톡 — 수동 거절 UI에서 호출)
export { sendOrgRejectionNotice } from "./orgRejectionEmail";

// 의견 답변 발송 (앱 알림 + 푸시 + 이메일 — 슈퍼관리자 '의견 관리'에서 호출)
export { sendFeedbackReply } from "./sendFeedbackReply";

// 초대 코드 검증 + 기관 가입 (역할 서버 결정)
export { joinOrganization } from "./joinOrganization";

// 공휴일 동기화 (매일 06:00 KST)
export { syncHolidays } from "./syncHolidays";

// 요청 승인 시 근무표 자동 반영
export { onRequestApproved } from "./onRequestApproved";

// 요청 알림 (생성 시 관리자 알림, 승인/반려 시 신청자 알림)
export { onRequestCreated, onRequestReviewed } from "./onRequestNotify";
