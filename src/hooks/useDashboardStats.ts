/**
 * useDashboardStats — 팀별 현재 월 근무 통계 집계
 */
import { useState, useEffect, useCallback } from 'react';
import { useAuth } from './useAuth';
import { getRoster, getPatterns } from '../lib/firestore';
import { getShiftTypes } from '../lib/firestore/shiftTypes';
import { getOrgSettings } from '../lib/firestore/orgSettings';
import { getHolidayDaysForMonth } from '../lib/firestore/holidays';
import { calculateMonthlySettlement } from '../lib/settlementCalc';
import { validateRoster } from '../lib/validators';

import type { Team, ValidationResult } from '../types';
import type { SettlementResult } from '../lib/settlementCalc';

export interface TeamDashboardData {
    team: Team;
    hasRoster: boolean;
    hasPattern: boolean;
    employeeStats: EmployeeStat[];
    validationResults: ValidationResult[];
    totalWorkHours: number;
    totalOvertimeHours: number;
    totalNightHours: number;
    warningCount: number;
    errorCount: number;
}

export interface EmployeeStat {
    employeeId: string;
    employeeName: string;
    settlement: SettlementResult;
}

export default function useDashboardStats(teams: Team[]) {
    const { userData } = useAuth();
    const orgId = userData?.organizationId;
    const [stats, setStats] = useState<TeamDashboardData[]>([]);
    const [loading, setLoading] = useState(true);

    const now = new Date();
    const [year] = useState(now.getFullYear());
    const [month] = useState(now.getMonth() + 1);

    const loadStats = useCallback(async () => {
        if (!orgId || teams.length === 0) {
            setStats([]);
            setLoading(false);
            return;
        }

        setLoading(true);

        // 팀과 무관한 데이터는 1회만 조회
        const [settings, holidayDays] = await Promise.all([
            getOrgSettings(orgId).catch(err => {
                console.error('기관 설정 로드 실패:', err);
                return null;
            }),
            getHolidayDaysForMonth(year, month).catch(err => {
                console.error('공휴일 로드 실패:', err);
                return [] as number[];
            }),
        ]);

        // 팀별 데이터는 병렬 로드
        const results = await Promise.all(teams.map(async (team): Promise<TeamDashboardData> => {
            try {
                const [roster, shiftTypes, patterns] = await Promise.all([
                    getRoster(orgId, team.id, year, month),
                    getShiftTypes(orgId, team.id),
                    getPatterns(orgId, team.id),
                ]);

                const teamData: TeamDashboardData = {
                    team,
                    hasRoster: !!roster,
                    hasPattern: patterns.length > 0,
                    employeeStats: [],
                    validationResults: [],
                    totalWorkHours: 0,
                    totalOvertimeHours: 0,
                    totalNightHours: 0,
                    warningCount: 0,
                    errorCount: 0,
                };

                if (roster && shiftTypes.length > 0 && settings) {
                    // 직원별 정산
                    for (const emp of roster.employees) {
                        const codes = emp.days.map(d => d.code);
                        const settlement = calculateMonthlySettlement({
                            codes,
                            year,
                            month,
                            shiftTypes,
                            settings,
                            holidayDays,
                        });
                        teamData.employeeStats.push({
                            employeeId: emp.employeeId,
                            employeeName: emp.employeeName,
                            settlement,
                        });
                        teamData.totalWorkHours += settlement.totalWorkHours;
                        teamData.totalNightHours += settlement.totalNightHours;
                        teamData.totalOvertimeHours += settlement.premiumPay.overtime;
                    }

                    // 검증
                    const generated = {
                        year,
                        month,
                        employees: roster.employees,
                    };
                    teamData.validationResults = validateRoster({
                        roster: generated,
                        shiftTypes,
                        settings,
                        holidayDays,
                    });
                    teamData.warningCount = teamData.validationResults.filter(v => v.level === 'warning').length;
                    teamData.errorCount = teamData.validationResults.filter(v => v.level === 'error').length;
                }

                return teamData;
            } catch (err) {
                console.error(`팀 ${team.name} 통계 로드 실패:`, err);
                return {
                    team,
                    hasRoster: false,
                    hasPattern: false,
                    employeeStats: [],
                    validationResults: [],
                    totalWorkHours: 0,
                    totalOvertimeHours: 0,
                    totalNightHours: 0,
                    warningCount: 0,
                    errorCount: 0,
                };
            }
        }));

        setStats(results);
        setLoading(false);
    }, [orgId, teams, year, month]);

    // eslint-disable-next-line react-hooks/set-state-in-effect -- trigger load on mount
    useEffect(() => { loadStats(); }, [loadStats]);

    return { stats, loading, year, month, reload: loadStats };
}
