/**
 * requests.ts
 * 직원 요청 (연장근로 / 근무변경) Firestore CRUD
 */
import {
    collection, doc, addDoc, updateDoc, deleteDoc, query,
    where, orderBy, onSnapshot, serverTimestamp, getDocs,
    Timestamp,
} from 'firebase/firestore';
import { db } from '../firebase';
import type { EmployeeRequest, RequestStatus } from '../../types';

function requestsCol(orgId: string) {
    return collection(db, 'organizations', orgId, 'requests');
}

// ========================
// 생성
// ========================

export async function createRequest(
    orgId: string,
    data: Omit<EmployeeRequest, 'id' | 'createdAt'>,
): Promise<string> {
    const docRef = await addDoc(requestsCol(orgId), {
        ...data,
        status: 'pending' as RequestStatus,
        createdAt: serverTimestamp(),
    });
    return docRef.id;
}

// ========================
// 수정 (대기중만 가능)
// ========================

export async function updateRequest(
    orgId: string,
    requestId: string,
    data: Partial<Pick<EmployeeRequest, 'date' | 'hours' | 'reason' | 'currentShift' | 'requestedShift' | 'overtimePosition'>>,
): Promise<void> {
    const ref = doc(requestsCol(orgId), requestId);
    await updateDoc(ref, { ...data });
}

// ========================
// 삭제 (대기중만 가능)
// ========================

export async function deleteRequest(
    orgId: string,
    requestId: string,
): Promise<void> {
    const ref = doc(requestsCol(orgId), requestId);
    await deleteDoc(ref);
}

// ========================
// 상태 변경 (승인/반려)
// ========================

export async function updateRequestStatus(
    orgId: string,
    requestId: string,
    status: RequestStatus,
    reviewedBy: string,
    reviewReason?: string,
): Promise<void> {
    const ref = doc(requestsCol(orgId), requestId);
    await updateDoc(ref, {
        status,
        reviewedBy,
        ...(reviewReason !== undefined && { reviewReason }),
        reviewedAt: serverTimestamp(),
    });
}

// ========================
// 실시간 구독
// ========================

/** 직원 본인 요청 구독 */
export function subscribeMyRequests(
    orgId: string,
    employeeId: string,
    callback: (data: EmployeeRequest[]) => void,
) {
    const q = query(
        requestsCol(orgId),
        where('employeeId', '==', employeeId),
        orderBy('createdAt', 'desc'),
    );
    return onSnapshot(q, (snap) => {
        callback(snap.docs.map(d => ({ id: d.id, ...d.data() } as EmployeeRequest)));
    }, (error) => {
        console.error('[subscribeMyRequests]', error);
    });
}

/** 팀 전체 요청 구독 (관리자용) */
export function subscribeTeamRequests(
    orgId: string,
    teamId: string,
    callback: (data: EmployeeRequest[]) => void,
) {
    const q = query(
        requestsCol(orgId),
        where('teamId', '==', teamId),
        orderBy('createdAt', 'desc'),
    );
    return onSnapshot(q, (snap) => {
        callback(snap.docs.map(d => ({ id: d.id, ...d.data() } as EmployeeRequest)));
    }, (error) => {
        console.error('[subscribeTeamRequests]', error);
    });
}

/** 팀 pending 요청 수 (대시보드 뱃지용) */
export async function getPendingRequestCount(
    orgId: string,
    teamId: string,
): Promise<number> {
    const q = query(
        requestsCol(orgId),
        where('teamId', '==', teamId),
        where('status', '==', 'pending'),
    );
    const snap = await getDocs(q);
    return snap.size;
}

/** 조직 전체 pending 요청 수 실시간 구독 (사이드바 배지용) */
export function subscribePendingRequestCount(
    orgId: string,
    callback: (count: number) => void,
) {
    const q = query(
        requestsCol(orgId),
        where('status', '==', 'pending'),
    );
    return onSnapshot(q, (snap) => {
        callback(snap.size);
    }, (error) => {
        console.error('[subscribePendingRequestCount]', error);
    });
}
