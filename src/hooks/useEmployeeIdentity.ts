import { useState, useEffect } from 'react';
import { useAuth } from './useAuth';
import { getEmployees, linkEmployeeToUser } from '../lib/firestore';

/**
 * useEmployeeIdentity
 *
 * Firebase Auth UID로 로그인한 사용자의 실제 Employee document를 찾아서
 * 진짜 employeeId와 teamId를 반환합니다.
 *
 * 매칭 우선순위:
 * 1. Employee.linkedUid === user.uid (정확한 연결)
 * 2. Employee.name === userData.name (이름 기반 fallback → 자동 linkedUid 설정)
 */
export default function useEmployeeIdentity() {
    const { user, userData } = useAuth();
    const orgId = userData?.organizationId;
    const uid = user?.uid;

    const [empInfo, setEmpInfo] = useState<{
        employeeId: string;
        teamId: string;
        employeeName: string;
    } | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!orgId || !uid) {
            // eslint-disable-next-line react-hooks/set-state-in-effect -- early return guard
            setLoading(false);
            return;
        }
        setLoading(true);
        getEmployees(orgId).then(async (employees) => {
            // 1차: linkedUid로 정확한 매칭
            let matched = employees.find(e => e.linkedUid === uid);

            // 2차: 이름 기반 fallback (linkedUid가 없는 경우)
            if (!matched && userData?.name) {
                matched = employees.find(e => e.name === userData.name && !e.linkedUid);
                // 매칭 성공 시 자동으로 linkedUid 설정 (다음부터는 1차로 바로 매칭)
                if (matched) {
                    try {
                        await linkEmployeeToUser(orgId, matched.id, uid);
                    } catch (err) {
                        console.warn('[useEmployeeIdentity] 자동 연결 실패:', err);
                    }
                }
            }

            if (matched) {
                setEmpInfo({
                    employeeId: matched.id,
                    teamId: matched.teamId,
                    employeeName: matched.name,
                });
            }
        }).catch(console.error)
            .finally(() => setLoading(false));
    }, [orgId, uid, userData?.name]);

    // fallback: empInfo가 없으면 userData에서 가져오기
    const teamId = empInfo?.teamId || (userData as Record<string, unknown>)?.teamId as string | undefined;
    const employeeId = empInfo?.employeeId || userData?.id;
    const employeeName = empInfo?.employeeName || userData?.name || '';

    return {
        orgId,
        teamId,
        employeeId,
        employeeName,
        loading,
    };
}
