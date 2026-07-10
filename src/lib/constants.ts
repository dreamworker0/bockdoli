/**
 * constants.ts
 * 복돌이 근무표 상수 정의
 */

// ═══════════════════════════════════════════
//  법정 휴게시간 구간
// ═══════════════════════════════════════════
/** 총 근로시간에 따른 법정 휴게시간 구간 (시간 기준) */
export const LEGAL_BREAK_THRESHOLDS = [
    { minHours: 22.5, breakHours: 2.5 },
    { minHours: 18, breakHours: 2 },
    { minHours: 13.5, breakHours: 1.5 },
    { minHours: 9, breakHours: 1 },
    { minHours: 4.5, breakHours: 0.5 },
] as const;

// ═══════════════════════════════════════════
//  야간 근로 시간대
// ═══════════════════════════════════════════
/** 야간 시작 시각 (22시) */
export const NIGHT_START_HOUR = 22;
/** 야간 종료 시각 (6시, 다음날 기준 30으로 계산) */
export const NIGHT_END_HOUR = 6;
/** 야간 종료 시각 (24시간 연속 기준) */
export const NIGHT_END_HOUR_CONTINUOUS = 30;

// ═══════════════════════════════════════════
//  근로시간 법정 한도
// ═══════════════════════════════════════════
/** 주당 법정 근로시간 */
export const WEEKLY_STANDARD_HOURS = 40;
/** 주당 최대 근로시간 (연장 포함) */
export const WEEKLY_MAX_HOURS = 52;
/** 주당 최대 연장근로 */
export const WEEKLY_MAX_OVERTIME = 12;
/** 일 최대 실근로시간 */
export const DAILY_MAX_HOURS = 12;

// ═══════════════════════════════════════════
//  특수 근무 코드
// ═══════════════════════════════════════════
/** 비번 코드 (근로 = 0) */
export const CODE_OFF = '비';
/** 유급휴가 코드 (근로 = 8h) */
export const CODE_PAID_LEAVE = '휴';
/** 유급휴가 인정 시간 */
export const PAID_LEAVE_HOURS = 8;

// ═══════════════════════════════════════════
//  팀 설정 기본값
// ═══════════════════════════════════════════
export const DEFAULT_WEEK_START = '일요일' as const;

export const WEEK_DAYS = ['일', '월', '화', '수', '목', '금', '토'] as const;

export const JOB_TYPE_OPTIONS = ['교대직', '상근직'] as const;

export const WORK_HOURS_SYSTEM_OPTIONS = ['일반', '유연'] as const;

// ═══════════════════════════════════════════
//  팀 최대 인원
// ═══════════════════════════════════════════
export const MAX_TEAM_SIZE = 15;

// ═══════════════════════════════════════════
//  자동 생성 개월 수
// ═══════════════════════════════════════════
export const AUTO_GENERATE_MONTHS = 3;

// ═══════════════════════════════════════════
//  검증 수준
// ═══════════════════════════════════════════
export const VALIDATION_LEVEL = {
    ERROR: 'error',
    WARNING: 'warning',
    INFO: 'info',
} as const;

export type ValidationLevel = typeof VALIDATION_LEVEL[keyof typeof VALIDATION_LEVEL];
