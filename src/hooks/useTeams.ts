/**
 * useTeams — 팀 목록 실시간 구독 + CRUD 핸들러
 */
import { useState, useEffect, useCallback } from 'react';
import { useAuth } from './useAuth';
import { useToast } from './useToast';
import { useConfirm } from './useConfirm';
import {
    subscribeTeams,
    createTeam,
    updateTeam,
    deleteTeam,
} from '../lib/firestore';
import { initDefaultShiftTypes } from '../lib/firestore/shiftTypes';
import type { Team } from '../types';

export default function useTeams() {
    const { userData } = useAuth();
    const { showToast } = useToast();
    const { confirm } = useConfirm();
    const [teams, setTeams] = useState<Team[]>([]);
    const [loading, setLoading] = useState(true);

    const orgId = userData?.organizationId;

    useEffect(() => {
        if (!orgId) {
            // eslint-disable-next-line react-hooks/set-state-in-effect -- early return guard
            setTeams([]);
            setLoading(false);
            return;
        }
        setLoading(true);
        const unsub = subscribeTeams(orgId, (data) => {
            setTeams(data);
            setLoading(false);
        });
        return unsub;
    }, [orgId]);

    const addTeam = useCallback(async (name: string, jobType: string) => {
        if (!orgId) return null;
        // 중복 이름 체크
        const duplicate = teams.find(t => t.name.trim().toLowerCase() === name.trim().toLowerCase());
        if (duplicate) {
            showToast(`'${name}' 팀이 이미 존재합니다.`, 'error');
            return null;
        }
        try {
            const teamId = await createTeam(orgId, { name, jobType } as any);
            // 기본 근무종류(비, 휴) 자동 생성
            await initDefaultShiftTypes(orgId, teamId);
            showToast(`'${name}' 팀이 생성되었습니다.`, 'success');
            return teamId;
        } catch (err) {
            console.error('팀 생성 실패:', err);
            showToast('팀 생성에 실패했습니다.', 'error');
            return null;
        }
    }, [orgId, teams, showToast]);

    const editTeam = useCallback(async (teamId: string, data: Partial<Team>) => {
        if (!orgId) return;
        try {
            await updateTeam(orgId, teamId, data);
            showToast('팀 정보가 수정되었습니다.', 'success');
        } catch (err) {
            console.error('팀 수정 실패:', err);
            showToast('팀 수정에 실패했습니다.', 'error');
        }
    }, [orgId, showToast]);

    const removeTeam = useCallback(async (teamId: string, teamName: string) => {
        if (!orgId) return;
        if (!(await confirm({ title: '팀 삭제', message: `'${teamName}' 팀을 삭제하시겠습니까?\n팀에 속한 근무종류와 패턴도 함께 삭제됩니다.`, confirmColor: 'danger', confirmText: '삭제' }))) return;
        try {
            await deleteTeam(orgId, teamId);
            showToast(`'${teamName}' 팀이 삭제되었습니다.`, 'success');
        } catch (err) {
            console.error('팀 삭제 실패:', err);
            showToast('팀 삭제에 실패했습니다.', 'error');
        }
    }, [orgId, showToast, confirm]);

    return { teams, loading, orgId, addTeam, editTeam, removeTeam };
}
