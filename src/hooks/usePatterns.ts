/**
 * usePatterns — 팀별 패턴 실시간 구독 + CRUD 핸들러
 */
import { useState, useEffect, useCallback } from 'react';
import { useToast } from './useToast';
import { useConfirm } from './useConfirm';
import {
    subscribePatterns,
    createPattern,
    updatePattern,
    deletePattern,
} from '../lib/firestore';
import type { Pattern, PatternType } from '../types';

export default function usePatterns(orgId: string | undefined, teamId: string | undefined) {
    const { showToast } = useToast();
    const { confirm } = useConfirm();
    const [patterns, setPatterns] = useState<Pattern[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!orgId || !teamId) {
            // eslint-disable-next-line react-hooks/set-state-in-effect -- early return guard
            setPatterns([]);
            setLoading(false);
            return;
        }
        setLoading(true);
        const unsub = subscribePatterns(orgId, teamId, (data) => {
            setPatterns(data);
            setLoading(false);
        });
        return unsub;
    }, [orgId, teamId]);

    const addPattern = useCallback(async (
        type: PatternType,
        data: string[] | Record<string, string[]>,
        startDate?: string,
    ) => {
        if (!orgId || !teamId) return null;
        try {
            const id = await createPattern(orgId, teamId, {
                teamId,
                type,
                data,
                startDate: startDate || new Date().toISOString().slice(0, 10),
            });
            showToast('패턴이 저장되었습니다.', 'success');
            return id;
        } catch (err) {
            console.error('패턴 생성 실패:', err);
            showToast('패턴 저장에 실패했습니다.', 'error');
            return null;
        }
    }, [orgId, teamId, showToast]);

    const editPattern = useCallback(async (
        patternId: string,
        data: Partial<Pattern>,
    ) => {
        if (!orgId || !teamId) return;
        try {
            await updatePattern(orgId, teamId, patternId, data);
            showToast('패턴이 수정되었습니다.', 'success');
        } catch (err) {
            console.error('패턴 수정 실패:', err);
            showToast('패턴 수정에 실패했습니다.', 'error');
        }
    }, [orgId, teamId, showToast]);

    const removePattern = useCallback(async (patternId: string) => {
        if (!orgId || !teamId) return;
        if (!(await confirm({ title: '패턴 삭제', message: '이 패턴을 삭제하시겠습니까?', confirmColor: 'danger', confirmText: '삭제' }))) return;
        try {
            await deletePattern(orgId, teamId, patternId);
            showToast('패턴이 삭제되었습니다.', 'success');
        } catch (err) {
            console.error('패턴 삭제 실패:', err);
            showToast('패턴 삭제에 실패했습니다.', 'error');
        }
    }, [orgId, teamId, showToast, confirm]);

    return { patterns, loading, addPattern, editPattern, removePattern };
}
