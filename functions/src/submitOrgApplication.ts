/**
 * submitOrgApplication — 기관 사용 신청 생성 (onCall)
 *
 * 클라이언트의 organizations 문서 직접 생성을 대체한다. 서버가 필수값·형식을
 * 검증하고 applicantUid/status 등 신뢰 필드를 직접 결정해, 임의 필드 위조와
 * 무제한 pending 문서 생성을 차단한다. (firestore.rules는 create를 잠근다.)
 *
 * 인증: 익명 포함 로그인 필요 — 후속 증빙서류 Storage 업로드가 같은 uid로 이뤄진다.
 * 파일 업로드와 uniqueNumberImageUrl 저장은 기존 클라이언트 흐름을 유지한다.
 *
 * 매 신청마다 새 문서를 생성한다(기존 클라이언트 동작과 동일) — onDocumentCreated
 * 트리거(알림)와 AI 재분석 정합성을 위해 pending 재사용/병합은 하지 않는다.
 * 무제한 생성 방지는 App Check로 대응한다.
 */
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { maskUid } from "./mask";

const db = getFirestore();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** 휴대폰 번호(하이픈·공백 제거 후) — src/lib/formatters.ts isMobilePhone과 같은 규칙 */
const MOBILE_RE = /^(010\d{8}|01[16789]\d{7,8})$/;
const LIMITS = { orgName: 100, applicantName: 50, applicantEmail: 254, applicantPhone: 20 };

function requireField(value: unknown, label: string, max: number): string {
    if (typeof value !== "string" || value.trim().length === 0) {
        throw new HttpsError("invalid-argument", `${label}을(를) 입력해주세요.`);
    }
    const trimmed = value.trim();
    if (trimmed.length > max) {
        throw new HttpsError("invalid-argument", `${label}이(가) 너무 깁니다.`);
    }
    return trimmed;
}

export const submitOrgApplication = onCall(
    // App Check 강제는 globalOptions.ts(전역). 익명 세션 순환 스팸 방어를 위해 토큰 재사용(리플레이)까지 차단한다.
    { region: "asia-northeast3", consumeAppCheckToken: true },
    async (request) => {
        if (!request.auth) {
            throw new HttpsError("unauthenticated", "인증이 필요합니다.");
        }
        const uid = request.auth.uid;
        const data = (request.data ?? {}) as Record<string, unknown>;

        const orgName = requireField(data.orgName, "기관명", LIMITS.orgName);
        const applicantName = requireField(data.applicantName, "신청자 이름", LIMITS.applicantName);
        const applicantEmail = requireField(data.applicantEmail, "이메일", LIMITS.applicantEmail);
        if (!EMAIL_RE.test(applicantEmail)) {
            throw new HttpsError("invalid-argument", "이메일 형식이 올바르지 않습니다.");
        }
        // 휴대폰 번호는 필수 — 승인·반려 결과를 카카오 알림톡으로 보낸다(유선 번호는 받지 못함)
        const applicantPhone = requireField(data.applicantPhone, "휴대폰 번호", LIMITS.applicantPhone);
        if (!MOBILE_RE.test(applicantPhone.replace(/[\s-]/g, ""))) {
            throw new HttpsError("invalid-argument", "카카오톡을 쓰는 휴대폰 번호(010으로 시작)를 입력해주세요.");
        }

        const docRef = await db.collection("organizations").add({
            name: orgName,
            applicantName,
            applicantEmail,
            applicantPhone,
            applicantUid: uid,
            status: "pending",
            aiVerified: false,
            uniqueNumberImageUrl: "",
            createdAt: FieldValue.serverTimestamp(),
        });

        console.log(`submitOrgApplication: org=${docRef.id}, uid=${maskUid(uid)}`);
        return { orgId: docRef.id };
    }
);
