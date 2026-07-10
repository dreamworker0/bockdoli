/**
 * overtimeOptimizer.js
 * 
 * 연장근로 목표 S1 달성을 위한 자동 추천 엔진.
 * 각 근무일에 추가 가능한 연장 시간을 계산하고,
 * 52시간 한도 내에서 최적의 추천을 제공합니다.
 * 
 * 개선: 야간근로 S1 기여(야간/3) 정확 계산, 전략 모드(균등/집중), 
 * 시뮬레이션 데이터, 전체 직원 일괄 분석
 */

import { splitIntoWeeks } from './settlementCalc';

// ═══════════════════════════════════════════
//  전략 모드
// ═══════════════════════════════════════════
export const STRATEGY = {
    BALANCED: 'balanced',   // 균등 분배 (부담 분산)
    FOCUSED: 'focused',     // 집중 배분 (변경 최소화)
};

// ═══════════════════════════════════════════
//  전체 직원 S1 요약 분석
// ═══════════════════════════════════════════
/**
 * 전체 직원의 S1 현황을 분석하여 요약 반환
 * @param {Object[]} settlement - calculateMonthlySettlement 결과 배열
 * @param {Object[]} employees - 직원 배열
 * @param {number} targetS1 - 목표 S1
 * @returns {Object[]} 직원별 S1 요약
 */
export function analyzeAllEmployeesS1(settlement, employees, targetS1) {
    if (!settlement || !employees) return [];

    return employees.map((emp, empIdx) => {
        const empResult = settlement[empIdx] || {};
        const pp = empResult.premiumPay || {};
        const currentS1 = pp.s1 || 0;
        const currentS2 = pp.s2 || 0;
        const currentS3 = pp.s3 || 0;
        const deficit = Math.max(0, targetS1 - currentS1);
        const pct = targetS1 > 0 ? Math.min(100, (currentS1 / targetS1) * 100) : 0;

        return {
            empIdx,
            name: emp.name || `직원 ${empIdx + 1}`,
            currentS1: Math.round(currentS1 * 100) / 100,
            currentS2: Math.round(currentS2 * 100) / 100,
            currentS3: Math.round(currentS3 * 100) / 100,
            deficit: Math.round(deficit * 100) / 100,
            pct: Math.round(pct * 10) / 10,
            achieved: deficit <= 0,
        };
    }).sort((a, b) => b.deficit - a.deficit); // 부족분 큰 순
}

// ═══════════════════════════════════════════
//  야간근로 S1 기여 계산 헬퍼
// ═══════════════════════════════════════════

/**
 * 연장근로 시간의 야간 가산분(야간/3)을 계산
 * 연장근로가 22시~06시에 걸치면 그 부분의 1/3이 S1에 추가
 * 
 * @param {Object} st - 근무종류 객체
 * @param {number} additionalHours - 추가 연장시간
 * @returns {number} S1에 대한 기여량 (연장 + 야간/3)
 */
function calcS1Contribution(st, additionalHours) {
    if (!st || additionalHours <= 0) return 0;

    // 기본: 연장근로 1시간 = S1 1시간
    let s1 = additionalHours;

    // 야간 가산: 정규 종료시간 이후 연장이 22시 이후에 걸리면 야간/3 추가
    const endTime = st.endTime || '18:00';
    const [endH] = endTime.split(':').map(Number);

    // 연장 시작 시각 = 정규 종료시각
    const overtimeStart = endH;
    const overtimeEnd = overtimeStart + additionalHours;

    // 22시~06시(=30시) 구간과 겹치는 시간 계산
    const nightStart = 22;
    const nightEnd = 30; // 06시 = 다음날 기준 30
    const overlapStart = Math.max(overtimeStart, nightStart);
    const overlapEnd = Math.min(overtimeEnd, nightEnd);
    const nightHours = Math.max(0, overlapEnd - overlapStart);

    // 야간/3 가산
    s1 += nightHours / 3;

    return Math.round(s1 * 100) / 100;
}

// ═══════════════════════════════════════════
//  연장근로 추천 목록 생성
// ═══════════════════════════════════════════
/**
 * @param {Object} params
 * @param {string[][]} params.roster - 월간 근무표 (직원×일)
 * @param {Object[]} params.shiftTypes - 근무종류 배열
 * @param {Date[]} params.holidays - 공휴일 배열
 * @param {Object} params.settings - 팀 설정
 * @param {number} params.year
 * @param {number} params.month
 * @param {Object} params.hourOverrides - 시간 가감 { empIdx: { dayIdx: value } }
 * @param {number} params.empIdx - 대상 직원 인덱스
 * @param {number} params.currentS1 - 현재 S1 값
 * @param {number} params.targetS1 - 목표 S1 값
 * @param {string} [params.strategy='balanced'] - 전략 모드 ('balanced' | 'focused')
 * @returns {Object[]} 추천 목록
 */
export function calculateOvertimeRecommendations({
    roster,
    shiftTypes,
    holidays,
    settings = {},
    year,
    month,
    hourOverrides = {},
    empIdx,
    currentS1,
    targetS1,
    strategy = STRATEGY.BALANCED,
}) {
    const deficit = targetS1 - currentS1;
    if (deficit <= 0) return []; // 이미 목표 달성

    const daysInMonth = new Date(year, month, 0).getDate();
    const shiftMap = {};
    shiftTypes.forEach(s => { shiftMap[s.code] = s; });

    const weeks = splitIntoWeeks(year, month, settings.weekStart || '일요일');

    // 공휴일 날짜 세트
    const holidayDates = new Set();
    if (holidays) {
        holidays.forEach(h => {
            const d = h instanceof Date ? h : new Date(h);
            if (d.getMonth() + 1 === month && d.getFullYear() === year) {
                holidayDates.add(d.getDate());
            }
        });
    }

    // ─── 주간별 현재 총 근로시간 미리 계산 ───
    const weeklyTotals = weeks.map(w => {
        let total = 0;
        for (const date of w.dates) {
            const di = date.getDate() - 1;
            const c = roster[empIdx]?.[di] || '';
            const s = shiftMap[c];
            if (hourOverrides[empIdx]?.[di] !== undefined) {
                total += Math.max(0, hourOverrides[empIdx][di]);
            } else if (s) {
                total += s.actualWorkHours || 0;
            } else if (c === '휴') {
                const paidLeave = settings.paidLeaveInclusion !== false ? 8 : 0;
                total += paidLeave;
            }
        }
        return total;
    });

    // ─── 각 날짜별 추가 가능 정보 수집 ───
    const candidates = [];

    for (let dayIdx = 0; dayIdx < daysInMonth; dayIdx++) {
        const code = roster[empIdx]?.[dayIdx] || '';
        const st = shiftMap[code];
        if (!st && code !== '휴') continue;
        if (code === '휴') continue; // 유급휴일은 S2 영역이라 S1에 불리

        const dayDate = new Date(year, month - 1, dayIdx + 1);
        const dayOfWeek = dayDate.getDay();
        const dayName = ['일', '월', '화', '수', '목', '금', '토'][dayOfWeek];
        const isHoliday = holidayDates.has(dayIdx + 1) || dayOfWeek === 0;

        // 현재 이 날의 근로시간
        const currentHours = hourOverrides[empIdx]?.[dayIdx] !== undefined
            ? Math.max(0, hourOverrides[empIdx][dayIdx])
            : (st?.actualWorkHours || 0);

        // 해당 주 찾기
        const weekIdx = weeks.findIndex(w => (dayIdx + 1) >= w.startDay && (dayIdx + 1) <= w.endDay);
        if (weekIdx < 0) continue;

        // 52시간 한도까지 남은 시간
        const weeklyRemaining = Math.max(0, 52 - weeklyTotals[weekIdx]);
        if (weeklyRemaining <= 0) continue;

        // 하루 최대 추가: 12시간(실근로) - 현재 시간 vs 주간 잔여 중 작은 값
        const dailyMax = Math.max(0, 12 - currentHours);
        const addable = Math.min(dailyMax, weeklyRemaining);
        if (addable < 0.5) continue;

        // S1 기여도 계산 (야간/3 포함)
        const s1Contribution = isHoliday ? 0 : calcS1Contribution(st, addable);
        const s1PerHour = isHoliday ? 0 : (addable > 0 ? s1Contribution / addable : 0);

        candidates.push({
            dayIdx,
            weekIdx,
            dayLabel: `${month}/${dayIdx + 1} (${dayName})`,
            currentHours: Math.round(currentHours * 100) / 100,
            addableHours: Math.round(addable * 100) / 100,
            weeklyTotal: Math.round(weeklyTotals[weekIdx] * 100) / 100,
            weeklyRemaining: Math.round(weeklyRemaining * 100) / 100,
            s1Contribution: Math.round(s1Contribution * 100) / 100,
            s1PerHour: Math.round(s1PerHour * 100) / 100,
            isHoliday,
            shiftCode: code,
            shiftName: st?.name || code,
        });
    }

    // ─── 전략에 따른 정렬 ───
    if (strategy === STRATEGY.FOCUSED) {
        // 집중 배분: S1 기여 큰 순 → 추가 가능 큰 순
        candidates.sort((a, b) => {
            if (b.s1PerHour !== a.s1PerHour) return b.s1PerHour - a.s1PerHour;
            return b.addableHours - a.addableHours;
        });
    } else {
        // 균등 분배: S1 기여 있는 것 우선 → 추가 가능 적은 순 (고르게 퍼뜨림)
        candidates.sort((a, b) => {
            // S1 기여 있는 것 우선 (평일 우선)
            if ((a.s1PerHour > 0) !== (b.s1PerHour > 0)) return b.s1PerHour > 0 ? 1 : -1;
            // 균등: 적은 추가가 가능한 날부터 (고르게)
            return a.addableHours - b.addableHours;
        });
    }

    // ─── 목표 달성에 필요한 추천 선택 ───
    let remaining = deficit;
    const selected = [];
    // weekRemaining 추적 (같은 주에 여러 날이 있을 때)
    const weekRemainingTracker = [...weeklyTotals.map((_, i) => Math.max(0, 52 - weeklyTotals[i]))];

    for (const cand of candidates) {
        if (remaining <= 0) break;
        if (selected.length >= 15) break;
        if (cand.s1PerHour <= 0) continue; // 휴일은 S1 기여 없으므로 스킵

        // 주간 잔여 재계산 (이미 선택한 것 반영)
        const currentWeekRemaining = weekRemainingTracker[cand.weekIdx];
        if (currentWeekRemaining <= 0) continue;

        const effectiveAddable = Math.min(cand.addableHours, currentWeekRemaining);
        if (effectiveAddable < 0.5) continue;

        // 필요한 S1 기여량으로 역산
        let neededHours;
        if (strategy === STRATEGY.BALANCED) {
            // 균등: 최대 2시간씩 고르게 (남은 목표에 따라 조정)
            const maxPerDay = Math.max(1, Math.min(3, remaining / Math.max(1, candidates.length - selected.length)));
            neededHours = Math.min(effectiveAddable, maxPerDay);
        } else {
            // 집중: 가능한 만큼 넣기
            neededHours = Math.min(effectiveAddable, remaining / cand.s1PerHour);
        }

        neededHours = Math.round(Math.max(0.5, Math.min(neededHours, effectiveAddable)) * 100) / 100;
        const actualS1Gain = Math.round(neededHours * cand.s1PerHour * 100) / 100;

        selected.push({
            ...cand,
            recommendedHours: neededHours,
            s1Gain: actualS1Gain,
            newDayHours: Math.round((cand.currentHours + neededHours) * 100) / 100,
        });

        remaining -= actualS1Gain;
        weekRemainingTracker[cand.weekIdx] -= neededHours;
    }

    // ─── 시뮬레이션 데이터 첨부 ───
    const totalS1Gain = selected.reduce((sum, r) => sum + r.s1Gain, 0);
    const simulatedS1 = Math.round((currentS1 + totalS1Gain) * 100) / 100;

    // 각 추천에 누적 시뮬레이션 추가
    let runningS1 = currentS1;
    for (const rec of selected) {
        runningS1 += rec.s1Gain;
        rec.cumulativeS1 = Math.round(runningS1 * 100) / 100;
        rec.cumulativePct = targetS1 > 0 ? Math.round((runningS1 / targetS1) * 1000) / 10 : 0;
    }

    return {
        recommendations: selected,
        simulation: {
            currentS1: Math.round(currentS1 * 100) / 100,
            totalS1Gain: Math.round(totalS1Gain * 100) / 100,
            simulatedS1,
            targetS1,
            achievable: simulatedS1 >= targetS1,
            shortfall: Math.max(0, Math.round((targetS1 - simulatedS1) * 100) / 100),
        },
    };
}
