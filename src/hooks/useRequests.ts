/**
 * useRequests — 요청 실시간 구독 + 생성/승인/반려
 */
import { useState, useEffect, useCallback } from 'react';
import { useAuth } from './useAuth';
import { useToast } from './useToast';
import {
    createRequest,
    updateRequestStatus,
    deleteRequest,
    subscribeMyRequests,
    subscribeTeamRequests,
} from '../lib/firestore/requests';
import type { EmployeeRequest, RequestType, RequestStatus } from '../types';

interface UseRequestsOptions {
    /** 직원 모드이면 employeeId, 관리자 모드이면 undefined */
    employeeId?: string;
    teamId?: string;
}

export default function useRequests(orgId: string | undefined, options: UseRequestsOptions) {
    const { user } = useAuth();
    const { showToast } = useToast();
    const [requests, setRequests] = useState<EmployeeRequest[]>([]);
    const [loading, setLoading] = useState(true);

    // 실시간 구독
    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- early return guard
        if (!orgId) { setLoading(false); return; }

        setLoading(true);
        let unsub: (() => void) | undefined;

        if (options.employeeId) {
            // 직원 모드: 본인 요청
            unsub = subscribeMyRequests(orgId, options.employeeId, (data) => {
                setRequests(data);
                setLoading(false);
            });
        } else if (options.teamId) {
            // 관리자 모드: 팀 요청
            unsub = subscribeTeamRequests(orgId, options.teamId, (data) => {
                setRequests(data);
                setLoading(false);
            });
        } else {
            setLoading(false);
        }

        return () => unsub?.();
    }, [orgId, options.employeeId, options.teamId]);

    // 요청 생성
    const submitRequest = useCallback(async (data: {
        type: RequestType;
        employeeId: string;
        teamId: string;
        date: string;
        reason: string;
        hours?: number;
        overtimePosition?: 'before' | 'after';
        currentShift?: string;
        requestedShift?: string;
        swapTargetEmployeeId?: string;
    }) => {
        if (!orgId || !user) return null;
        try {
            const id = await createRequest(orgId, {
                ...data,
                status: 'pending',
                createdBy: user.uid,
            });
            showToast('요청이 제출되었습니다.', 'success');
            return id;
        } catch (err) {
            console.error('요청 생성 실패:', err);
            showToast('요청 제출에 실패했습니다.', 'error');
            return null;
        }
    }, [orgId, user, showToast]);

    // 승인
    const approve = useCallback(async (requestId: string, reason?: string) => {
        if (!orgId || !user) return;
        try {
            await updateRequestStatus(orgId, requestId, 'approved', user.uid, reason);
            showToast('요청이 승인되었습니다.', 'success');
        } catch (err) {
            console.error('승인 실패:', err);
            showToast('승인 처리에 실패했습니다.', 'error');
        }
    }, [orgId, user, showToast]);

    // 반려
    const reject = useCallback(async (requestId: string, reason: string) => {
        if (!orgId || !user) return;
        try {
            await updateRequestStatus(orgId, requestId, 'rejected', user.uid, reason);
            showToast('요청이 반려되었습니다.', 'success');
        } catch (err) {
            console.error('반려 실패:', err);
            showToast('반려 처리에 실패했습니다.', 'error');
        }
    }, [orgId, user, showToast]);

    // 삭제 (대기중만)
    const removeRequest = useCallback(async (requestId: string) => {
        if (!orgId) return;
        try {
            await deleteRequest(orgId, requestId);
            showToast('요청이 삭제되었습니다.', 'success');
        } catch (err) {
            console.error('삭제 실패:', err);
            showToast('삭제에 실패했습니다.', 'error');
        }
    }, [orgId, showToast]);

    // 필터 헬퍼
    const pendingRequests = requests.filter(r => r.status === 'pending');
    const processedRequests = requests.filter(r => r.status !== 'pending');

    return {
        requests, loading,
        pendingRequests, processedRequests,
        submitRequest, approve, reject, removeRequest,
    };
}
