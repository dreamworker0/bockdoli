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

// 참조 안정화용 빈 배열 — 매 렌더 새 배열을 만들면 아래 useMemo 의존성이 흔들린다
const EMPTY_HOLIDAYS: Holiday[] = [];
const EMPTY_CUSTOM: (Holiday & { id: string })[] = [];

export default function useHolidays(year: number) {
    const { userData } = useAuth();
    const { showToast } = useToast();
    const { confirm } = useConfirm();
    const orgId = userData?.organizationId;

    // 로딩 상태를 setState로 관리하지 않고 요청 토큰 비교로 파생한다.
    // effect에서 동기 setState를 하지 않으므로 캐스케이드 렌더가 없고,
    // 응답 경합(오래된 응답이 최신 데이터를 덮어쓰는 문제)도 취소 가드로 막는다.
    const [reloadTick, setReloadTick] = useState(0);
    const token = `${year}|${orgId ?? ''}|${reloadTick}`;
    const [loaded, setLoaded] = useState<{
        token: string;
        holidays: Holiday[];
        custom: (Holiday & { id: string })[];
    } | null>(null);
    const loading = loaded?.token !== token;

    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const apiHolidays = await fetchAndCacheHolidays(year);
                const fetchedCustom = orgId ? await getCustomHolidays(orgId) : null;
                if (cancelled) return;
                setLoaded(prev => ({
                    token,
                    holidays: apiHolidays,
                    // orgId가 없으면 기존 커스텀 목록을 유지한다 (기존 동작과 동일)
                    custom: fetchedCustom ?? prev?.custom ?? [],
                }));
            } catch (err) {
                console.error('공휴일 로드 실패:', err);
                if (cancelled) return;
                // 실패 시에도 로딩은 끝내되 이전 데이터는 보존한다 (기존 동작과 동일)
                setLoaded(prev => ({
                    token,
                    holidays: prev?.holidays ?? [],
                    custom: prev?.custom ?? [],
                }));
            }
        })();
        return () => { cancelled = true; };
    }, [token, year, orgId]);

    const holidays = loaded?.holidays ?? EMPTY_HOLIDAYS;
    const customHolidays = loaded?.custom ?? EMPTY_CUSTOM;

    /** 강제 재로드 — 토큰을 바꿔 위 effect를 다시 돌린다 */
    const load = useCallback(async () => {
        setReloadTick(t => t + 1);
    }, []);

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
