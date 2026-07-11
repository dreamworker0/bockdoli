/**
 * submitOrgApplication — 기관 사용 신청 생성 (onCall)
 *
 * 클라이언트의 organizations 문서 직접 생성을 대체한다. 서버가 필수값·형식을
 * 검증하고 applicantUid/status 등 신뢰 필드를 직접 결정해, 임의 필드 위조와
 * 무제한 pending 문서 생성을 차단한다. (firestore.rules는 create를 잠근다.)
 *
 * 인증: 익명 포함 로그인 필요 — 후속 증빙서류 Storage 업로드가 같은 uid로 이뤄진다.
 * 파일 업로드와 uniqueNumberImageUrl 저장은 기존 클라이언트 흐름을 유지한다.
 */
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore, FieldValue } from "firebase-admin/firestore";

const db = getFirestore();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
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
    { region: "asia-northeast3" },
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
        // 전화번호는 선택
        let applicantPhone = "";
        if (data.applicantPhone != null && data.applicantPhone !== "") {
            applicantPhone = requireField(data.applicantPhone, "연락처", LIMITS.applicantPhone);
        }

        // uid당 미처리(pending) 신청은 하나로 제한 — 재제출 시 기존 문서를 재사용(스팸 방지)
        const existing = await db.collection("organizations")
            .where("applicantUid", "==", uid)
            .where("status", "==", "pending")
            .limit(1)
            .get();

        if (!existing.empty) {
            const docRef = existing.docs[0].ref;
            await docRef.update({ orgName, name: orgName, applicantName, applicantEmail, applicantPhone });
            return { orgId: docRef.id, reused: true };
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

        console.log(`submitOrgApplication: org=${docRef.id}, uid=${uid}`);
        return { orgId: docRef.id, reused: false };
    }
);
