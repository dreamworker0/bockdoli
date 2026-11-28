/**
 * purgeOrganization — 기관 데이터 영구 삭제 (개인정보 파기)
 *
 * purgeOrganizationData(orgId)는 autoPurgeOrgs(30일 경과 자동 퍼지)와
 * permanentDeleteOrg(슈퍼관리자 즉시 영구 삭제)가 함께 쓰는 단일 경로다.
 *
 * 삭제 범위:
 *  1. 소속 사용자 — Firebase Auth 계정 + users 문서
 *     (슈퍼관리자 계정은 삭제하지 않고 organizationId 연결만 끊음)
 *  2. 신청자 익명 계정 (applicantUid가 익명일 때만)
 *  3. 전역 컬렉션 — sharedLinks·rosterHistory(orgId), notifications(organizationId·소속 사용자 targetUid)
 *  4. Storage — organizations/{orgId}/ 하위 전체
 *  5. organizations/{orgId} 문서와 모든 하위 컬렉션 (recursiveDelete)
 *
 * 기관 문서를 맨 마지막에 지우므로, 중간에 실패해도 다시 실행하면 남은 데이터를 이어서 지운다(멱등).
 */
import { getFirestore, type Query, type QueryDocumentSnapshot } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";
import { getStorage } from "firebase-admin/storage";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { log } from "./helpers";
import { maskUid } from "./mask";

const FN = "purgeOrganization";

/** Auth deleteUsers 1회 최대 건수 */
const AUTH_DELETE_CHUNK = 1000;
/** Auth getUsers 1회 최대 건수 */
const AUTH_LOOKUP_CHUNK = 100;

/**
 * 시스템 관리자 이메일 — firestore.rules·storage.rules의 isSuperAdmin, src/hooks/useAuth.tsx와 동일하게 유지.
 * 이 계정은 users 문서 role이 superAdmin이 아니어도 슈퍼관리자로 인정되므로 퍼지에서 반드시 제외한다.
 */
const SYSTEM_ADMIN_EMAIL = "ehsheh@gmail.com";

/**
 * 퍼지에서 제외할 슈퍼관리자 UID — users 문서 role, Auth custom claim role,
 * 검증된 시스템 관리자 이메일 중 하나라도 해당하면 보호한다.
 */
async function findSuperAdminUids(userDocs: QueryDocumentSnapshot[]): Promise<Set<string>> {
    const protectedUids = new Set<string>();
    userDocs.forEach((d) => {
        if (d.data().role === "superAdmin") protectedUids.add(d.id);
    });
    const uids = userDocs.map((d) => d.id);
    for (let i = 0; i < uids.length; i += AUTH_LOOKUP_CHUNK) {
        const { users } = await getAuth().getUsers(
            uids.slice(i, i + AUTH_LOOKUP_CHUNK).map((uid) => ({ uid }))
        );
        users.forEach((u) => {
            const isSystemAdmin = u.email === SYSTEM_ADMIN_EMAIL && u.emailVerified;
            if (isSystemAdmin || u.customClaims?.role === "superAdmin") protectedUids.add(u.uid);
        });
    }
    return protectedUids;
}

export interface PurgeResult {
    usersDeleted: number;
    authAccountsDeleted: number;
    globalDocsDeleted: number;
}

/** Firestore 문서 ID로 쓸 수 있는 orgId인지 (경로 조작 차단) */
function isValidOrgId(orgId: unknown): orgId is string {
    return typeof orgId === "string" && orgId.length > 0 && orgId.length <= 128 && !orgId.includes("/");
}

/** 쿼리 결과 문서를 BulkWriter로 삭제하고 삭제 건수를 돌려준다 */
async function deleteQueryDocs(query: Query): Promise<number> {
    const snap = await query.get();
    if (snap.empty) return 0;
    const writer = getFirestore().bulkWriter();
    snap.docs.forEach((d) => { void writer.delete(d.ref); });
    await writer.close();
    return snap.size;
}

/** Auth 계정 일괄 삭제 — 이미 없는 계정(user-not-found)은 성공으로 본다 */
async function deleteAuthAccounts(uids: string[]): Promise<number> {
    let deleted = 0;
    for (let i = 0; i < uids.length; i += AUTH_DELETE_CHUNK) {
        const chunk = uids.slice(i, i + AUTH_DELETE_CHUNK);
        const result = await getAuth().deleteUsers(chunk);
        const realErrors = result.errors.filter((e) => e.error.code !== "auth/user-not-found");
        if (realErrors.length > 0) {
            const first = realErrors[0];
            throw new Error(
                `Auth 계정 삭제 실패 ${realErrors.length}건 (예: ${maskUid(chunk[first.index])}: ${first.error.code})`
            );
        }
        deleted += chunk.length - result.errors.length;
    }
    return deleted;
}

/**
 * 기관 데이터를 영구 삭제한다. 실패 시 예외를 던진다(호출 측에서 재시도·오류 보고).
 */
export async function purgeOrganizationData(orgId: string): Promise<PurgeResult> {
    if (!isValidOrgId(orgId)) {
        throw new Error("유효하지 않은 orgId");
    }

    const db = getFirestore();
    const orgRef = db.doc(`organizations/${orgId}`);
    const orgSnap = await orgRef.get();
    const applicantUid = orgSnap.exists ? (orgSnap.data()?.applicantUid as string | undefined) : undefined;

    // 1. 소속 사용자 — 슈퍼관리자 계정은 시스템 관리자이므로 제외
    const usersSnap = await db.collection("users").where("organizationId", "==", orgId).get();
    const protectedUids = await findSuperAdminUids(usersSnap.docs);
    const memberDocs = usersSnap.docs.filter((d) => !protectedUids.has(d.id));
    const protectedDocs = usersSnap.docs.filter((d) => protectedUids.has(d.id));
    const memberUids = memberDocs.map((d) => d.id);

    // 2. 신청자 계정 — 익명 계정(제공자 없음)이고 구성원이 아닐 때만 함께 삭제
    const authUids = [...memberUids];
    if (applicantUid && !authUids.includes(applicantUid)) {
        try {
            const applicant = await getAuth().getUser(applicantUid);
            if (applicant.providerData.length === 0) authUids.push(applicantUid);
        } catch (err) {
            if ((err as { code?: string }).code !== "auth/user-not-found") throw err;
        }
    }
    const authAccountsDeleted = await deleteAuthAccounts(authUids);

    // 3. 전역 컬렉션 정리 (users 문서보다 먼저 — 재실행 시 uid 목록을 다시 얻을 수 있게)
    let globalDocsDeleted = 0;
    globalDocsDeleted += await deleteQueryDocs(db.collection("sharedLinks").where("orgId", "==", orgId));
    globalDocsDeleted += await deleteQueryDocs(db.collection("rosterHistory").where("orgId", "==", orgId));
    globalDocsDeleted += await deleteQueryDocs(db.collection("notifications").where("organizationId", "==", orgId));
    for (const uid of memberUids) {
        globalDocsDeleted += await deleteQueryDocs(db.collection("notifications").where("targetUid", "==", uid));
    }

    // users 문서 삭제 — 제외한 슈퍼관리자 문서는 지우지 않고 삭제된 기관 연결만 끊는다
    const writer = db.bulkWriter();
    memberDocs.forEach((d) => { void writer.delete(d.ref); });
    protectedDocs.forEach((d) => { void writer.update(d.ref, { organizationId: null }); });
    await writer.close();

    // 4. Storage 파일 (고유번호증 사본 등)
    await getStorage().bucket().deleteFiles({ prefix: `organizations/${orgId}/` });

    // 5. 기관 문서 + 모든 하위 컬렉션 (teams·rosters·employees·requests 등)
    await db.recursiveDelete(orgRef);

    const result: PurgeResult = {
        usersDeleted: memberDocs.length,
        authAccountsDeleted,
        globalDocsDeleted,
    };
    log("INFO", FN, `기관 영구 삭제 완료: ${orgId}`, { ...result });
    return result;
}

/**
 * permanentDeleteOrg — 슈퍼관리자 전용 즉시 영구 삭제 (soft delete된 기관만)
 */
export const permanentDeleteOrg = onCall(
    {
        region: "asia-northeast3",
        timeoutSeconds: 300,
        memory: "512MiB",
    },
    async (request) => {
        if (!request.auth) {
            throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
        }

        const db = getFirestore();
        if (request.auth.token.role !== "superAdmin") {
            const callerDoc = await db.doc(`users/${request.auth.uid}`).get();
            if (callerDoc.data()?.role !== "superAdmin") {
                throw new HttpsError("permission-denied", "슈퍼관리자만 호출할 수 있습니다.");
            }
        }

        const { orgId } = (request.data ?? {}) as { orgId?: unknown };
        if (!isValidOrgId(orgId)) {
            throw new HttpsError("invalid-argument", "orgId가 필요합니다.");
        }

        // 운영 중인 기관을 실수로 지우지 않도록 soft delete(status=deleted)된 기관만 허용
        const orgSnap = await db.doc(`organizations/${orgId}`).get();
        if (!orgSnap.exists) {
            throw new HttpsError("not-found", "해당 기관이 존재하지 않습니다.");
        }
        if (orgSnap.data()?.status !== "deleted") {
            throw new HttpsError("failed-precondition", "삭제 처리된 기관만 영구 삭제할 수 있습니다.");
        }

        try {
            return await purgeOrganizationData(orgId);
        } catch (err) {
            log("ERROR", FN, `영구 삭제 실패: ${orgId}`, { error: (err as Error).message });
            throw new HttpsError("internal", "영구 삭제 중 오류가 발생했습니다. 다시 시도하면 남은 데이터를 이어서 삭제합니다.");
        }
    }
);
