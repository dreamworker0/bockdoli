/**
 * calculations.ts
 * 복돌이 — 기본 근로시간 계산 모듈
 *
 * 순수 함수만 — Firebase 의존 없음
 */

import {
    LEGAL_BREAK_THRESHOLDS,
    NIGHT_START_HOUR,
    NIGHT_END_HOUR_CONTINUOUS,
} from './constants';

// ═══════════════════════════════════════════
//  시간 파싱 헬퍼
// ═══════════════════════════════════════════

/** 'HH:mm' → 시간 숫자 (예: '09:30' → 9.5) */
export function parseTime(time: string): number {
    const [h, m] = time.split(':').map(Number);
    return h + (m || 0) / 60;
}

/** 시작~종료 사이 총 시간 (익일 넘김 처리) */
export function calcTotalSpan(startTime: string, endTime: string): number {
    const start = parseTime(startTime);
    let end = parseTime(endTime);
    if (end <= start) end += 24; // 익일 넘김
    return end - start;
}

// ═══════════════════════════════════════════
//  법정 휴게시간
// ═══════════════════════════════════════════

/**
 * 총 근로시간에 따른 법정 휴게시간 자동 계산
 * 4.5h→0.5, 9h→1, 13.5h→1.5, 18h→2, 22.5h→2.5
 */
export function calcLegalBreak(totalHours: number): number {
    for (const { minHours, breakHours } of LEGAL_BREAK_THRESHOLDS) {
        if (totalHours >= minHours) return breakHours;
    }
    return 0;
}

// ═══════════════════════════════════════════
//  야간근로시간
// ═══════════════════════════════════════════

/**
 * 출퇴근 시각 기반 야간근로시간 계산 (22:00~06:00 구간)
 * @param startTime 출근 'HH:mm'
 * @param endTime   퇴근 'HH:mm'
 * @returns 야간근로 시간 (소수점)
 */
export function calcNightHours(startTime: string, endTime: string): number {
    const start = parseTime(startTime);
    let end = parseTime(endTime);
    if (end <= start) end += 24; // 익일 넘김

    // 야간 구간 1: 당일 22:00 ~ 익일 06:00 (= 22~30 연속)
    const nightStart = NIGHT_START_HOUR; // 22
    const nightEnd = NIGHT_END_HOUR_CONTINUOUS; // 30

    // 겹치는 구간 계산
    const overlapStart = Math.max(start, nightStart);
    const overlapEnd = Math.min(end, nightEnd);
    let nightHours = Math.max(0, overlapEnd - overlapStart);

    // 만약 출근이 0~6시 사이인 경우 (전날 야간의 일부)
    if (start < 6) {
        const earlyOverlap = Math.min(end, 6) - start;
        nightHours += Math.max(0, earlyOverlap);
        // 위에서 이미 22~30 구간을 계산했으므로 0~6 구간은 별도 처리
        // 하지만 start < 6이면 22~30 구간에서 이미 포함되지 않았을 수 있음
        // 실제로 start < 6이면 22~30 overlapStart = max(start, 22) = 22이므로 0~6 미포함
        // 따라서 0~ min(end, 6) 구간 추가 필요
    }

    // 야간 구간 0: 전날 야간이 당일 0~6시까지 이어지는 경우
    // 이미 위에서 처리됨 (start < 6인 경우)
    // 중복 방지: start < 6이면 위 earlyOverlap에서 이미 처리

    return Math.round(nightHours * 100) / 100;
}

/**
 * 야간근로시간 정확 계산 (개선 버전)
 * 근무 시간대가 22:00~06:00 구간과 겹치는 총 시간을 반환
 */
export function calcNightHoursExact(startTime: string, endTime: string): number {
    const start = parseTime(startTime);
    let end = parseTime(endTime);
    if (end <= start) end += 24;

    let nightTotal = 0;

    // 구간 1: 0~6시 (start가 6시 이전에 시작하는 경우)
    if (start < 6) {
        nightTotal += Math.min(end, 6) - start;
    }

    // 구간 2: 22~30시 (= 22~06시)
    if (end > 22) {
        const oStart = Math.max(start, 22);
        const oEnd = Math.min(end, 30);
        if (oEnd > oStart) {
            nightTotal += oEnd - oStart;
        }
    }

    return Math.round(Math.max(0, nightTotal) * 100) / 100;
}

// ═══════════════════════════════════════════
//  실근로시간
// ═══════════════════════════════════════════

/**
 * 실근로시간 계산 = 총 시간 - 휴게시간
 */
export function calcActualWorkHours(
    startTime: string,
    endTime: string,
    breakHours: number,
): number {
    const total = calcTotalSpan(startTime, endTime);
    return Math.round(Math.max(0, total - breakHours) * 100) / 100;
}

// ═══════════════════════════════════════════
//  근무종류 필드 한번에 계산
// ═══════════════════════════════════════════

/**
 * 출퇴근 시각으로 근무종류의 자동계산 필드를 한번에 산출
 * @returns { breakHours, actualWorkHours, nightHours, group }
 */
export function calcShiftTypeFields(
    startTime: string,
    endTime: string,
    breakOverride?: number,
    nightOverride?: number,
): {
    breakHours: number;
    actualWorkHours: number;
    nightHours: number;
    group: '주간에만' | '야간포함';
} {
    const totalSpan = calcTotalSpan(startTime, endTime);
    const breakHours = breakOverride ?? calcLegalBreak(totalSpan);
    const actualWorkHours = Math.round(Math.max(0, totalSpan - breakHours) * 100) / 100;
    const nightHours = nightOverride ?? calcNightHoursExact(startTime, endTime);
    const group = nightHours > 0 ? '야간포함' : '주간에만';

    return { breakHours, actualWorkHours, nightHours, group };
}
