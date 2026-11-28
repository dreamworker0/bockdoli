/**
 * Firestore — 기관 (Organizations) 관련 함수
 */
import {
    doc, getDoc, updateDoc,
    collection, query, where, getDocs,
    orderBy, serverTimestamp,
    onSnapshot,
} from 'firebase/firestore';
import { db } from '../firebaseDb';
import { snapToDoc } from './helpers';
import { INVITE_CODE_LENGTH, INVITE_CODE_CHARS } from '../constants';
import type { Organization } from '../../types';

// ========================
// 초대 코드
// ========================

// 초대 코드 형식 검증 정규식 — 서버 joinOrganization·firestore.rules와 동일 형식
const INVITE_CODE_RE = new RegExp(`^[A-Z0-9]{${INVITE_CODE_LENGTH}}$`);

// 초대 코드 생성 — CSPRNG 6자리, 혼동 문자 제외
export const generateInviteCode = (): string => {
    // 모듈러 편향 방지: 문자셋 배수 범위를 벗어난 바이트는 버리고 다시 뽑는다
    const maxUnbiased = 256 - (256 % INVITE_CODE_CHARS.length);
    let code = '';
    while (code.length < INVITE_CODE_LENGTH) {
        const bytes = crypto.getRandomValues(new Uint8Array(INVITE_CODE_LENGTH * 2));
        for (const b of bytes) {
            if (b < maxUnbiased && code.length < INVITE_CODE_LENGTH) {
                code += INVITE_CODE_CHARS[b % INVITE_CODE_CHARS.length];
            }
        }
    }
    return code;
};

// (초대 코드로 기관 찾기는 서버 joinOrganization Callable이 수행 — 클라이언트 조회 함수는 제거됨)

// 초대 코드 재발급
export const regenerateInviteCode = async (orgId: string): Promise<string> => {
    const newCode = generateInviteCode();
    await updateDoc(doc(db, 'organizations', orgId), {
        inviteCode: newCode,
    });
    return newCode;
};

// ========================
// 기관 CRUD
// ========================

// (기관 신청 생성은 서버 submitOrgApplication Callable이 수행 — 클라이언트 직접 생성 함수는 제거됨)

// 기관 조회
export const getOrganization = async (orgId: string): Promise<Organization | null> => {
    const snap = await getDoc(doc(db, 'organizations', orgId));
    return snap.exists() ? snapToDoc<Organization>(snap) : null;
};

// 기관 정보 수정
export const updateOrganization = async (orgId: string, data: Partial<Organization>): Promise<void> => {
    await updateDoc(doc(db, 'organizations', orgId), data);
};

// 기관 Soft delete (30일 내 복구 가능)
export const deleteOrganization = async (orgId: string): Promise<void> => {
    await updateDoc(doc(db, 'organizations', orgId), {
        status: 'deleted',
        deletedAt: serverTimestamp(),
    });
};

// 영구 삭제 (소속 사용자 + 기관 문서 완전 제거)
export const permanentDeleteOrganization = async (orgId: string): Promise<void> => {
    // 서버(permanentDeleteOrg Callable)가 하위 컬렉션·Auth 계정·Storage·전역 컬렉션까지 완전 삭제한다.
    // 클라이언트 직접 삭제는 users·기관 문서만 지워 개인정보가 남았다.
    const { getFunctions, httpsCallable } = await import('firebase/functions');
    const functions = getFunctions(undefined, 'asia-northeast3');
    const purge = httpsCallable<{ orgId: string }, unknown>(functions, 'permanentDeleteOrg', {
        timeout: 300_000,
    });
    await purge({ orgId });
};

// 삭제된 기관 복구
export const restoreOrganization = async (orgId: string): Promise<void> => {
    const patch: Record<string, unknown> = { status: 'approved', deletedAt: null };
    // 현재 형식(대문자·숫자 INVITE_CODE_LENGTH자리)이 아니면 재발급 —
    // 구 형식(소문자 포함 등)으로 삭제됐던 기관을 복구할 때 가입 불가 방지.
    // 서버 joinOrganization·firestore.rules의 검증 정규식과 동일하게 유지한다.
    const snap = await getDoc(doc(db, 'organizations', orgId));
    const current = snap.data()?.inviteCode;
    if (typeof current !== 'string' || !INVITE_CODE_RE.test(current)) {
        patch.inviteCode = generateInviteCode();
    }
    await updateDoc(doc(db, 'organizations', orgId), patch);
};

// ========================
// 기관 상태별 조회 / 구독
// ========================

// 대기 중 기관 목록 조회
export const getPendingOrganizations = async (): Promise<Organization[]> => {
    const q = query(
        collection(db, 'organizations'),
        where('status', '==', 'pending'),
        orderBy('createdAt', 'desc')
    );
    const snap = await getDocs(q);
    return snap.docs.map(d => snapToDoc<Organization>(d));
};

// 대기 중 기관 실시간 구독 (사이드바 배지용)
export const subscribePendingOrganizations = (callback: (orgs: Organization[]) => void) => {
    const q = query(
        collection(db, 'organizations'),
        where('status', '==', 'pending'),
        orderBy('createdAt', 'desc')
    );
    return onSnapshot(q, (snap) => {
        const orgs = snap.docs.map(d => snapToDoc<Organization>(d));
        callback(orgs);
    }, (error) => {
        console.error('[subscribePendingOrganizations]', error);
    });
};

// 승인된 기관 실시간 구독
export const subscribeApprovedOrganizations = (callback: (orgs: Organization[]) => void) => {
    const q = query(
        collection(db, 'organizations'),
        where('status', '==', 'approved'),
        orderBy('createdAt', 'desc')
    );
    return onSnapshot(q, (snap) => {
        const orgs = snap.docs.map(d => snapToDoc<Organization>(d));
        callback(orgs);
    }, (error) => {
        console.error('[subscribeApprovedOrganizations]', error);
    });
};

// 거절된 기관 실시간 구독
export const subscribeRejectedOrganizations = (callback: (orgs: Organization[]) => void) => {
    const q = query(
        collection(db, 'organizations'),
        where('status', '==', 'rejected'),
        orderBy('createdAt', 'desc')
    );
    return onSnapshot(q, (snap) => {
        const orgs = snap.docs.map(d => snapToDoc<Organization>(d));
        callback(orgs);
    }, (error) => {
        console.error('[subscribeRejectedOrganizations]', error);
    });
};

// 삭제된 기관 목록 조회
export const getDeletedOrganizations = async (): Promise<Organization[]> => {
    const q = query(
        collection(db, 'organizations'),
        where('status', '==', 'deleted'),
        orderBy('deletedAt', 'desc')
    );
    const snap = await getDocs(q);
    return snap.docs.map(d => snapToDoc<Organization>(d));
};

// 승인된 기관 목록 조회
export const getApprovedOrganizations = async (): Promise<Organization[]> => {
    const q = query(
        collection(db, 'organizations'),
        where('status', '==', 'approved'),
        orderBy('createdAt', 'desc')
    );
    const snap = await getDocs(q);
    return snap.docs.map(d => snapToDoc<Organization>(d));
};

// ========================
// 기관 승인 / 거절
// ========================

// 기관 승인
export const approveOrganization = async (orgId: string): Promise<void> => {
    await updateDoc(doc(db, 'organizations', orgId), {
        status: 'approved',
        approvedAt: serverTimestamp(),
        inviteCode: generateInviteCode(),
    });
};

// 기관 거절 (사유 선택 — 반려 안내 발송·표시용)
export const rejectOrganization = async (orgId: string, reason?: string): Promise<void> => {
    await updateDoc(doc(db, 'organizations', orgId), {
        status: 'rejected',
        rejectedAt: new Date(),
        ...(reason ? { rejectedReason: reason } : {}),
    });
};
