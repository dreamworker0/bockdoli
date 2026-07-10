/**
 * useTeamCardStats — 팀 카드에 표시할 오늘 근무 현황 데이터를 로딩하는 훅
 *
 * 현재 월 근무표에서 오늘 날짜 기준으로 각 직원의 근무 코드를 추출하여
 * 근무/비번/야간 인원을 분류한다.
 */
import { useState, useEffect } from 'react';
import { getRoster } from '../lib/firestore';
import { getShiftTypes } from '../lib/firestore/shiftTypes';
import type { MonthlyRoster, ShiftType } from '../types';

export interface TodayDetail {
    name: string;
    code: string;
    isNight: boolean;
}

export interface TodayStats {
    working: number;
    off: number;
    night: number;
    details: TodayDetail[];
}

export interface TeamCardStats {
    todayStats: TodayStats | null;
    hasRoster: boolean;
    loading: boolean;
}

const OFF_CODES = ['비', '휴', 'OFF', ''];

export default function useTeamCardStats(
    orgId: string | undefined,
    teamIds: string[],
): Record<string, TeamCardStats> {
    const [statsMap, setStatsMap] = useState<Record<string, TeamCardStats>>({});

    useEffect(() => {
        if (!orgId || teamIds.length === 0) {
            // eslint-disable-next-line react-hooks/set-state-in-effect -- early return guard
            setStatsMap({});
            return;
        }

        let cancelled = false;
        const now = new Date();
        const year = now.getFullYear();
        const month = now.getMonth() + 1;
        const todayDayIndex = now.getDate() - 1; // 0-based

        const loadAll = async () => {
            const result: Record<string, TeamCardStats> = {};

            await Promise.all(
                teamIds.map(async (teamId) => {
                    try {
                        const [roster, shiftTypes] = await Promise.all([
                            getRoster(orgId, teamId, year, month),
                            getShiftTypes(orgId, teamId),
                        ]);

                        if (!roster) {
                            result[teamId] = { todayStats: null, hasRoster: false, loading: false };
                            return;
                        }

                        // 야간 근무 코드 세트 생성
                        const nightCodes = new Set(
                            shiftTypes.filter((s: ShiftType) => s.nightHours > 0).map((s: ShiftType) => s.code),
                        );

                        const details: TodayDetail[] = [];
                        let working = 0;
                        let off = 0;
                        let night = 0;

                        for (const emp of roster.employees) {
                            const cell = emp.days[todayDayIndex];
                            const code = cell?.code || '';
                            const isOff = OFF_CODES.includes(code);
                            const isNight = nightCodes.has(code);

                            if (isOff) {
                                off++;
                            } else {
                                working++;
                                if (isNight) night++;
                            }

                            details.push({
                                name: emp.employeeName,
                                code,
                                isNight,
                            });
                        }

                        result[teamId] = {
                            todayStats: { working, off, night, details },
                            hasRoster: true,
                            loading: false,
                        };
                    } catch (err) {
                        console.error(`팀 ${teamId} 오늘 현황 로드 실패:`, err);
                        result[teamId] = { todayStats: null, hasRoster: false, loading: false };
                    }
                }),
            );

            if (!cancelled) setStatsMap(result);
        };

        // 초기 로딩 상태
        const initialMap: Record<string, TeamCardStats> = {};
        for (const id of teamIds) {
            initialMap[id] = { todayStats: null, hasRoster: false, loading: true };
        }
        setStatsMap(initialMap);

        loadAll();

        return () => { cancelled = true; };
    }, [orgId, teamIds.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

    return statsMap;
}
