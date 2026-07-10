/**
 * calculations.ts
 * 복돌이 — 기본 근로시간 계산 모듈
 *
 * 순수 함수만 — Firebase 의존 없음
 */

import {
    LEGAL_BREAK_THRESHOLDS,
    NIGHT_START_HOUR,
    NIGHT_END_HOUR,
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
 * 야간근로시간 계산
 * 근무 시간대가 22:00~06:00 구간과 겹치는 총 시간을 반환 (휴게 차감 전)
 */
export function calcNightHoursExact(startTime: string, endTime: string): number {
    const start = parseTime(startTime);
    let end = parseTime(endTime);
    if (end <= start) end += 24;

    let nightTotal = 0;

    // 구간 1: 0~6시 (start가 6시 이전에 시작하는 경우)
    if (start < NIGHT_END_HOUR) {
        nightTotal += Math.min(end, NIGHT_END_HOUR) - start;
    }

    // 구간 2: 22~30시 (= 22~익일 06시)
    if (end > NIGHT_START_HOUR) {
        const oStart = Math.max(start, NIGHT_START_HOUR);
        const oEnd = Math.min(end, NIGHT_END_HOUR_CONTINUOUS);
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
 *
 * 야간근로시간: 22~06시 겹침에서 휴게시간을 차감합니다.
 * (매뉴얼 p.26 — 복돌이는 야간근무의 휴게시간이 전부 22~06시 사이에 있다고
 * 보고 계산. 휴게가 일부라도 22~06시 밖에 있으면 nightOverride로 직접 입력)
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
    const nightOverlap = calcNightHoursExact(startTime, endTime);
    const nightHours = nightOverride
        ?? (nightOverlap > 0 ? Math.round(Math.max(0, nightOverlap - breakHours) * 100) / 100 : 0);
    const group = nightHours > 0 ? '야간포함' : '주간에만';

    return { breakHours, actualWorkHours, nightHours, group };
}
