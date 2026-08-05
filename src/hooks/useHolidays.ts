/**
 * useHolidays — 공휴일 로드 + 커스텀 CRUD
 */
import { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from './useAuth';
import { useToast } from './useToast';
import { useConfirm } from './useConfirm';
import {
    fetchAndCacheHolidays,
    getCustomHolidays,
    addCustomHoliday,
    removeCustomHoliday,
} from '../lib/firestore/holidays';
import type { Holiday } from '../lib/firestore/holidays';
import { formatYearMonth } from '../lib/dateUtils';

export default function useHolidays(year: number) {
    const { userData } = useAuth();
    const { showToast } = useToast();
    const { confirm } = useConfirm();
    const orgId = userData?.organizationId;

    const [holidays, setHolidays] = useState<Holiday[]>([]);
    const [customHolidays, setCustomHolidays] = useState<(Holiday & { id: string })[]>([]);
    const [loading, setLoading] = useState(true);

    /** 전체 로드 (API 캐시 + 커스텀) */
    const load = useCallback(async () => {
        setLoading(true);
        try {
            const apiHolidays = await fetchAndCacheHolidays(year);
            setHolidays(apiHolidays);
            if (orgId) {
                const custom = await getCustomHolidays(orgId);
                setCustomHolidays(custom);
            }
        } catch (err) {
            console.error('공휴일 로드 실패:', err);
        } finally {
            setLoading(false);
        }
    }, [year, orgId]);

    // eslint-disable-next-line react-hooks/set-state-in-effect -- effect 기반 데이터 로딩의 로딩 플래그 — 파생값 전환은 인증 화면 16개의 로딩 구조 재설계가 필요해 별도 작업으로 분리
    useEffect(() => { load(); }, [load]);

    /** 모든 공휴일 (API + 커스텀) */
    const allHolidays: Holiday[] = useMemo(() => [
        ...holidays,
        ...customHolidays.map(({ id: _id, ...rest }) => rest),
    ].sort((a, b) => a.date.localeCompare(b.date)), [holidays, customHolidays]);

    /** 특정 월 공휴일 day 목록 */
    const getMonthDays = useCallback((month: number): number[] => {
        const prefix = formatYearMonth(year, month);
        return allHolidays
            .filter(h => h.date.startsWith(prefix))
            .map(h => parseInt(h.date.split('-')[2], 10));
    }, [year, allHolidays]);

    /** 커스텀 공휴일 추가 */
    const addCustom = useCallback(async (date: string, name: string) => {
        if (!orgId) return;
        try {
            await addCustomHoliday(orgId, { date, name });
            await load();
            showToast(`'${name}' 공휴일이 추가되었습니다.`, 'success');
        } catch (err) {
            console.error('커스텀 공휴일 추가 실패:', err);
            showToast('공휴일 추가에 실패했습니다.', 'error');
        }
    }, [orgId, load, showToast]);

    /** 커스텀 공휴일 삭제 */
    const removeCustom = useCallback(async (holidayId: string, name: string) => {
        if (!orgId) return;
        if (!(await confirm({ title: '공휴일 삭제', message: `'${name}' 커스텀 공휴일을 삭제하시겠습니까?`, confirmColor: 'danger', confirmText: '삭제' }))) return;
        try {
            await removeCustomHoliday(orgId, holidayId);
            await load();
            showToast(`'${name}' 공휴일이 삭제되었습니다.`, 'success');
        } catch (err) {
            console.error('커스텀 공휴일 삭제 실패:', err);
            showToast('공휴일 삭제에 실패했습니다.', 'error');
        }
    }, [orgId, load, showToast, confirm]);

    return {
        holidays: allHolidays,
        customHolidays,
        loading,
        getMonthDays,
        addCustom,
        removeCustom,
        reload: load,
    };
}
