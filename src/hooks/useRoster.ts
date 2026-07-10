/**
 * useRoster — 월간 근무표 로드/생성/저장 + 셀 편집
 */
import { useState, useCallback } from 'react';
import { useToast } from './useToast';
import {
    getRoster,
    saveRoster,
    getActivePattern,
    addHistoryEntry,
    getTeam,
} from '../lib/firestore';
import {
    getHolidayDaysForMonth,
    getCustomHolidays,
} from '../lib/firestore/holidays';
import { generateMonthlyRoster, adjustForHolidays, generateCycleRosters } from '../lib/rosterGenerator';
import { analyzePatternCycle } from '../lib/patternCycleAnalysis';
import { formatYearMonth } from '../lib/dateUtils';
import type { MonthlyRoster, Employee, ShiftType, RosterCell, HourOverride } from '../types';

export default function useRoster(orgId: string | undefined, teamId: string | undefined, userUid?: string, userName?: string) {
    const { showToast } = useToast();
    const [roster, setRoster] = useState<MonthlyRoster | null>(null);
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [hasChanges, setHasChanges] = useState(false);

    /** 기존 근무표 로드 */
    const loadRoster = useCallback(async (year: number, month: number) => {
        if (!orgId || !teamId) return;
        setLoading(true);
        try {
            const data = await getRoster(orgId, teamId, year, month);
            setRoster(data);
            setHasChanges(false);
        } catch (err) {
            console.error('근무표 로드 실패:', err);
            showToast('근무표 로드에 실패했습니다.', 'error');
        } finally {
            setLoading(false);
        }
    }, [orgId, teamId, showToast]);

    /** 패턴 기반 근무표 자동 생성 */
    const generateRoster = useCallback(async (
        year: number,
        month: number,
        employees: Employee[],
        shiftTypes: ShiftType[],
    ) => {
        if (!orgId || !teamId) return;
        setLoading(true);
        try {
            // 1. 팀 활성 패턴 조회
            const pattern = await getActivePattern(orgId, teamId);
            if (!pattern) {
                showToast('등록된 패턴이 없습니다. 먼저 패턴을 생성하세요.', 'warning');
                setLoading(false);
                return;
            }

            // 2. 근무표 생성
            const generated = generateMonthlyRoster({
                pattern,
                employees,
                year,
                month,
            });

            // 3. 공휴일 조정 (팀별 자동조정 설정 반영)
            const [apiHolidays, customHolidays, team] = await Promise.all([
                getHolidayDaysForMonth(year, month),
                getCustomHolidays(orgId),
                getTeam(orgId, teamId),
            ]);

            // 커스텀 공휴일 중 해당 월 필터
            const prefix = formatYearMonth(year, month);
            const customDays = customHolidays
                .filter(h => h.date.startsWith(prefix))
                .map(h => parseInt(h.date.split('-')[2], 10));

            const allHolidayDays = [...new Set([...apiHolidays, ...customDays])];

            const adjusted = allHolidayDays.length > 0
                ? adjustForHolidays(generated, allHolidayDays, shiftTypes, team?.holidayAdjust)
                : generated;

            const newRoster: MonthlyRoster = {
                ...adjusted,
                teamId,
                version: 0,
            };

            setRoster(newRoster);
            setHasChanges(true); // 아직 저장 안됨
            showToast(`${year}년 ${month}월 근무표가 생성되었습니다.`, 'success');
        } catch (err) {
            console.error('근무표 생성 실패:', err);
            showToast('근무표 생성에 실패했습니다.', 'error');
        } finally {
            setLoading(false);
        }
    }, [orgId, teamId, showToast]);

    /** 셀 편집 (로컬 상태만 변경, 저장은 별도) */
    const editCell = useCallback((
        employeeIndex: number,
        dayIndex: number,
        newCode: string,
    ) => {
        setRoster(prev => {
            if (!prev) return prev;
            const updated = { ...prev };
            updated.employees = [...updated.employees];
            updated.employees[employeeIndex] = {
                ...updated.employees[employeeIndex],
                days: [...updated.employees[employeeIndex].days],
            };
            const originalCode = updated.employees[employeeIndex].days[dayIndex].originalCode
                || updated.employees[employeeIndex].days[dayIndex].code;
            const cell: RosterCell = {
                code: newCode,
                originalCode,
                isManuallyChanged: newCode !== originalCode,
            };
            updated.employees[employeeIndex].days[dayIndex] = cell;
            return updated;
        });
        setHasChanges(true);
    }, []);

    /** 일별 시간 가감(override) 설정/해제 (로컬 상태만 변경, 저장은 별도) */
    const setHourOverride = useCallback((
        employeeId: string,
        dayIndex: number,
        override: HourOverride | null,
    ) => {
        setRoster(prev => {
            if (!prev) return prev;
            const overrides: Record<string, Record<number, HourOverride>> = {
                ...prev.hourOverrides,
                [employeeId]: { ...prev.hourOverrides?.[employeeId] },
            };
            if (override) {
                overrides[employeeId][dayIndex] = override;
            } else {
                delete overrides[employeeId][dayIndex];
                if (Object.keys(overrides[employeeId]).length === 0) {
                    delete overrides[employeeId];
                }
            }
            return { ...prev, hourOverrides: overrides };
        });
        setHasChanges(true);
    }, []);

    /** 근무표 저장 */
    const save = useCallback(async () => {
        if (!orgId || !teamId || !roster) return;
        setSaving(true);
        try {
            // 변경된 셀에 대한 이력 기록
            if (userUid) {
                const historyPromises: Promise<void>[] = [];
                for (const emp of roster.employees) {
                    for (let dayIdx = 0; dayIdx < emp.days.length; dayIdx++) {
                        const cell = emp.days[dayIdx];
                        if (cell.isManuallyChanged && cell.originalCode !== undefined) {
                            historyPromises.push(
                                addHistoryEntry({
                                    orgId,
                                    teamId,
                                    year: roster.year,
                                    month: roster.month,
                                    employeeId: emp.employeeId,
                                    employeeName: emp.employeeName,
                                    dayIndex: dayIdx,
                                    previousCode: cell.originalCode,
                                    newCode: cell.code,
                                    changedBy: userUid,
                                    changedByName: userName,
                                    entryType: 'manual',
                                }),
                            );
                        }
                    }
                }
                await Promise.all(historyPromises);
            }

            await saveRoster(orgId, teamId, roster);
            setHasChanges(false);
            showToast('근무표가 저장되었습니다.', 'success');
        } catch (err) {
            console.error('근무표 저장 실패:', err);
            showToast('근무표 저장에 실패했습니다.', 'error');
        } finally {
            setSaving(false);
        }
    }, [orgId, teamId, roster, userUid, userName, showToast]);

    /** 주기(cycle) 단위 근무표 생성 & 월별 저장 */
    const generateCycleRoster = useCallback(async (
        employees: Employee[],
        shiftTypes: ShiftType[],
        startDate: string,
        cycleCount: number,
    ): Promise<{ year: number; month: number }[]> => {
        if (!orgId || !teamId) return [];
        setLoading(true);
        try {
            // 1. 팀 활성 패턴 조회
            const pattern = await getActivePattern(orgId, teamId);
            if (!pattern) {
                showToast('등록된 패턴이 없습니다. 먼저 패턴을 생성하세요.', 'warning');
                return [];
            }

            // 2. 주기 길이 계산
            const cycleInfo = analyzePatternCycle(pattern, employees, shiftTypes);
            if (!cycleInfo) {
                showToast('주기 계산에 실패했습니다. 패턴과 직원을 확인하세요.', 'error');
                return [];
            }

            // 3. 주기 단위 근무표 생성
            const rosters = generateCycleRosters({
                pattern,
                employees,
                startDate,
                cycleLengthDays: cycleInfo.cycleLengthDays,
                cycleCount,
            });

            // 4. 커스텀 공휴일·팀 자동조정 설정 한 번만 조회
            const [customHolidays, team] = await Promise.all([
                getCustomHolidays(orgId),
                getTeam(orgId, teamId),
            ]);

            // 5. 각 월에 대해 공휴일 조정 + 저장
            const savedMonths: { year: number; month: number }[] = [];

            for (const gen of rosters) {
                const [apiHols,] = await Promise.all([
                    getHolidayDaysForMonth(gen.year, gen.month),
                ]);

                const prefix = formatYearMonth(gen.year, gen.month);
                const customDays = customHolidays
                    .filter(h => h.date.startsWith(prefix))
                    .map(h => parseInt(h.date.split('-')[2], 10));

                const allHolidayDays = [...new Set([...apiHols, ...customDays])];

                const adjusted = allHolidayDays.length > 0
                    ? adjustForHolidays(gen, allHolidayDays, shiftTypes, team?.holidayAdjust)
                    : gen;

                // 기존 근무표가 있으면 병합 (빈 셀은 기존 데이터 유지)
                const existing = await getRoster(orgId, teamId, gen.year, gen.month);
                let finalEmployees = adjusted.employees;

                if (existing) {
                    finalEmployees = adjusted.employees.map(newEmp => {
                        const oldEmp = existing.employees.find(
                            e => e.employeeId === newEmp.employeeId,
                        );
                        if (!oldEmp) return newEmp;
                        const mergedDays = newEmp.days.map((newDay, idx) => {
                            // 새 데이터가 비어 있으면 기존 데이터 유지
                            if (!newDay.code && oldEmp.days[idx]?.code) {
                                return oldEmp.days[idx];
                            }
                            return newDay;
                        });
                        return { ...newEmp, days: mergedDays };
                    });
                }

                const monthlyRoster: MonthlyRoster = {
                    ...adjusted,
                    employees: finalEmployees,
                    teamId,
                    version: existing ? (existing.version ?? 0) : 0,
                    hourOverrides: existing?.hourOverrides ?? {},
                };

                await saveRoster(orgId, teamId, monthlyRoster);
                savedMonths.push({ year: gen.year, month: gen.month });
            }

            // 현재 보고있는 월이 생성 범위에 포함되면 로딩
            const now = new Date();
            const currentKey = `${now.getFullYear()}-${now.getMonth() + 1}`;
            const matchMonth = savedMonths.find(m => `${m.year}-${m.month}` === currentKey);
            if (matchMonth) {
                await loadRoster(matchMonth.year, matchMonth.month);
            } else if (savedMonths.length > 0) {
                // 첫 번째 생성월 로딩
                await loadRoster(savedMonths[0].year, savedMonths[0].month);
            }

            showToast(
                `${savedMonths.length}개월(${cycleCount}주기) 근무표가 생성·저장되었습니다.`,
                'success',
            );
            return savedMonths;

        } catch (err) {
            console.error('주기 근무표 생성 실패:', err);
            showToast('주기 근무표 생성에 실패했습니다.', 'error');
            return [];
        } finally {
            setLoading(false);
        }
    }, [orgId, teamId, showToast, loadRoster]);

    return {
        roster, loading, saving, hasChanges,
        loadRoster, generateRoster, generateCycleRoster, editCell, setHourOverride, save,
    };
}
