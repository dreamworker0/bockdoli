/**
 * sharedLinks.ts
 * 공유 근무표 링크 CRUD — 토큰 기반 비로그인 열람
 *
 * 보안 설계:
 * - 링크 문서에 근무표 스냅샷(이름 + 표시 코드만)을 내장해 비로그인은 이 문서 하나만 읽는다
 *   (rosters 컬렉션은 기관 구성원 전용으로 유지)
 * - expiresAt 만료는 firestore.rules가 강제한다 (만료/expiresAt 부재 시 읽기 거부)
 * - 링크 문서는 수정 불가(rules에서 update 금지) — 내용이 바뀌면 재발급한다
 */
import { db } from '../firebaseDb';
import {
    doc,
    setDoc,
    getDoc,
    serverTimestamp,
    Timestamp,
} from 'firebase/firestore';
import type { MonthlyRoster } from '../../types';

/** 공유 스냅샷의 직원 행 — 표시에 필요한 최소 정보만 담는다 (employeeId 등 제외) */
export interface SharedRosterEmployee {
    employeeName: string;
    days: { code: string }[];
}

export interface SharedLink {
    id: string;           // = token
    orgId: string;
    teamId: string;
    teamName: string;
    year: number;
    month: number;
    createdBy: string;    // = auth uid (firestore.rules가 본인임을 검증)
    createdAt?: unknown;  // serverTimestamp — 조회 시 Timestamp
    expiresAt: Timestamp; // firestore.rules가 만료 검증 (필수, 최대 90일)
    roster: SharedRosterEmployee[];
}

export interface CreateSharedLinkParams {
    orgId: string;
    teamId: string;
    teamName: string;
    year: number;
    month: number;
    createdBy: string;
    roster: MonthlyRoster;
}

const COL = 'sharedLinks';

/** 공유 링크 유효 기간(일) — firestore.rules의 상한(90일) 이내여야 한다 */
export const SHARED_LINK_VALID_DAYS = 30;

/** 근무표에서 공유용 스냅샷 추출 — 이름과 표시 코드만 남긴다 */
export function buildRosterSnapshot(roster: MonthlyRoster): SharedRosterEmployee[] {
    return roster.employees.map((emp) => ({
        employeeName: emp.employeeName,
        days: emp.days.map((cell) => ({ code: cell.code })),
    }));
}

/** 공유 링크 생성 (토큰을 ID로 사용, 기본 30일 유효) */
export async function createSharedLink(params: CreateSharedLinkParams): Promise<SharedLink> {
    const { roster, ...meta } = params;
    // UUID v4에서 하이픈 제거 → 32 hex (122비트 CSPRNG 엔트로피)
    const token = crypto.randomUUID().replace(/-/g, '');
    const link: SharedLink = {
        id: token,
        ...meta,
        expiresAt: Timestamp.fromMillis(
            Date.now() + SHARED_LINK_VALID_DAYS * 24 * 60 * 60 * 1000,
        ),
        roster: buildRosterSnapshot(roster),
    };
    await setDoc(doc(db, COL, token), {
        ...link,
        createdAt: serverTimestamp(),
    });
    return link;
}

/** 토큰으로 공유 링크 조회 — 부재/만료 시 null (만료는 규칙이 permission-denied로 차단) */
export async function getSharedLink(token: string): Promise<SharedLink | null> {
    try {
        const snap = await getDoc(doc(db, COL, token));
        if (!snap.exists()) return null;
        return { ...snap.data(), id: snap.id } as SharedLink;
    } catch (err) {
        // instanceof 검사는 번들 경계에서 깨질 수 있어 code 프로퍼티로 판별
        const code = (err as { code?: unknown } | null)?.code;
        if (code === 'permission-denied') return null;
        throw err;
    }
}
