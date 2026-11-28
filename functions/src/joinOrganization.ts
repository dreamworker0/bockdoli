/**
 * joinOrganization — 초대 코드 검증 + 기관 가입 (onCall)
 *
 * 역할 결정을 서버에서 수행해 클라이언트의 admin 자체 생성을 차단한다.
 * - 기관 신청자 이메일과 일치하면 admin
 * - 기관에 admin이 아직 없으면 첫 가입자가 admin (트랜잭션으로 원자적 결정)
 * - 그 외에는 employee
 */
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { INVITE_CODE_LENGTH } from "./helpers";
import { maskUid } from "./mask";

const db = getFirestore();

// 초대 코드 형식 — 길이는 helpers의 상수와 동기화 (generateInviteCode와 일치)
const INVITE_CODE_RE = new RegExp(`^[A-Z0-9]{${INVITE_CODE_LENGTH}}$`);

export const joinOrganization = onCall(
    // App Check 강제는 globalOptions.ts(전역). 공개 진입점이라 토큰 재사용(리플레이)까지 차단한다.
    { region: "asia-northeast3", consumeAppCheckToken: true },
    async (request) => {
        if (!request.auth) {
            throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
        }
        if (request.auth.token.firebase?.sign_in_provider === "anonymous") {
            throw new HttpsError("permission-denied", "Google 계정으로 로그인 후 다시 시도해주세요.");
        }

        const uid = request.auth.uid;
        const email = request.auth.token.email || "";
        const displayName = (request.auth.token.name as string) || "";
        const { inviteCode } = request.data as { inviteCode?: string };

        // 길이 고정(INVITE_CODE_RE) — CSPRNG 생성 코드만 통과, 예측 가능한 구 코드는 재발급으로 교체
        if (typeof inviteCode !== "string" || !INVITE_CODE_RE.test(inviteCode)) {
            throw new HttpsError("invalid-argument", "유효하지 않은 초대 코드 형식입니다.");
        }

        // 초대 코드로 승인된 기관 조회
        const orgSnap = await db.collection("organizations")
            .where("inviteCode", "==", inviteCode)
            .where("status", "==", "approved")
            .limit(1)
            .get();

        if (orgSnap.empty) {
            throw new HttpsError("not-found", "유효하지 않은 초대 코드입니다.");
        }

        const orgDoc = orgSnap.docs[0];
        const orgId = orgDoc.id;
        const orgData = orgDoc.data();

        // 트랜잭션: 첫 관리자 결정 + 사용자 문서 생성을 원자적으로 처리
        const result = await db.runTransaction(async (tx) => {
            const userRef = db.collection("users").doc(uid);
            const existing = await tx.get(userRef);
            if (existing.exists && existing.data()?.organizationId) {
                throw new HttpsError("already-exists", "이미 기관에 소속된 계정입니다.");
            }

            const membersSnap = await tx.get(
                db.collection("users").where("organizationId", "==", orgId)
            );
            const members = membersSnap.docs.map((d) => d.data());
            const hasAdmin = members.some((m) => m.role === "admin");
            const isApplicant = !!orgData.applicantEmail && orgData.applicantEmail === email;
            const role = isApplicant || !hasAdmin ? "admin" : "employee";

            // 관리자가 사전 등록해 둔 직원과 이메일 매칭 시 이름 승계
            const matchedMember = members.find((m) => m.email === email);

            tx.set(userRef, {
                email,
                name: matchedMember?.name || displayName || "",
                role,
                organizationId: orgId,
                phone: existing.data()?.phone || "",
                createdAt: existing.data()?.createdAt || FieldValue.serverTimestamp(),
            }, { merge: true });

            return { role, organizationId: orgId };
        });

        console.log(`joinOrganization: uid=${maskUid(uid)}, org=${orgId}, role=${result.role}`);
        return result;
    }
);
