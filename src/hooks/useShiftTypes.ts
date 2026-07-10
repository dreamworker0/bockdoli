/**
 * useShiftTypes — 팀별 근무종류 실시간 구독 + CRUD 핸들러
 */
import { useState, useEffect, useCallback } from 'react';
import { useToast } from './useToast';
import { useConfirm } from './useConfirm';
import {
    subscribeShiftTypes,
    createShiftType,
    updateShiftType,
    deleteShiftType,
} from '../lib/firestore';
import { calcShiftTypeFields } from '../lib/calculations';
import type { ShiftType } from '../types';

export default function useShiftTypes(orgId: string | undefined, teamId: string | undefined) {
    const { showToast } = useToast();
    const { confirm } = useConfirm();
    const [shiftTypes, setShiftTypes] = useState<ShiftType[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!orgId || !teamId) {
            // eslint-disable-next-line react-hooks/set-state-in-effect -- early return guard
            setShiftTypes([]);
            setLoading(false);
            return;
        }
        setLoading(true);
        const unsub = subscribeShiftTypes(orgId, teamId, (data) => {
            setShiftTypes(data);
            setLoading(false);
        });
        return unsub;
    }, [orgId, teamId]);

    const addShiftType = useCallback(async (data: {
        code: string;
        name: string;
        startTime: string;
        endTime: string;
        breakHours?: number;
        nightHours?: number;
    }) => {
        if (!orgId || !teamId) return null;
        try {
            // 자동 계산
            const calculated = calcShiftTypeFields(
                data.startTime,
                data.endTime,
                data.breakHours,
                data.nightHours,
            );
            const sortOrder = shiftTypes.length;
            const id = await createShiftType(orgId, teamId, {
                code: data.code,
                name: data.name,
                startTime: data.startTime,
                endTime: data.endTime,
                breakHours: calculated.breakHours,
                actualWorkHours: calculated.actualWorkHours,
                nightHours: calculated.nightHours,
                group: calculated.group,
                sortOrder,
            });
            showToast(`'${data.code}' 근무종류가 추가되었습니다.`, 'success');
            return id;
        } catch (err) {
            console.error('근무종류 추가 실패:', err);
            showToast('근무종류 추가에 실패했습니다.', 'error');
            return null;
        }
    }, [orgId, teamId, shiftTypes.length, showToast]);

    const editShiftType = useCallback(async (typeId: string, data: {
        code?: string;
        name?: string;
        startTime?: string;
        endTime?: string;
        breakHours?: number;
        nightHours?: number;
    }) => {
        if (!orgId || !teamId) return;
        try {
            const existing = shiftTypes.find(st => st.id === typeId);
            const startTime = data.startTime ?? existing?.startTime ?? '09:00';
            const endTime = data.endTime ?? existing?.endTime ?? '18:00';

            const calculated = calcShiftTypeFields(
                startTime,
                endTime,
                data.breakHours,
                data.nightHours,
            );

            await updateShiftType(orgId, teamId, typeId, {
                ...data,
                breakHours: calculated.breakHours,
                actualWorkHours: calculated.actualWorkHours,
                nightHours: calculated.nightHours,
                group: calculated.group,
            });
            showToast('근무종류가 수정되었습니다.', 'success');
        } catch (err) {
            console.error('근무종류 수정 실패:', err);
            showToast('근무종류 수정에 실패했습니다.', 'error');
        }
    }, [orgId, teamId, shiftTypes, showToast]);

    const removeShiftType = useCallback(async (typeId: string, code: string) => {
        if (!orgId || !teamId) return;
        if (!(await confirm({ title: '근무종류 삭제', message: `'${code}' 근무종류를 삭제하시겠습니까?`, confirmColor: 'danger', confirmText: '삭제' }))) return;
        try {
            await deleteShiftType(orgId, teamId, typeId);
            showToast(`'${code}' 근무종류가 삭제되었습니다.`, 'success');
        } catch (err) {
            console.error('근무종류 삭제 실패:', err);
            showToast('근무종류 삭제에 실패했습니다.', 'error');
        }
    }, [orgId, teamId, showToast, confirm]);

    return { shiftTypes, loading, addShiftType, editShiftType, removeShiftType };
}
