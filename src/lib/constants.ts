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

/** 직군별 기본 근무종류 프리셋 (비번/휴가 제외) */
export const DEFAULT_SHIFT_TYPES_BY_JOB: Record<string, {
    code: string; name: string; startTime: string; endTime: string;
    breakHours: number; nightHours: number;
}[]> = {
    '생활지원': [
        { code: '주', name: '주간근무', startTime: '09:00', endTime: '18:00', breakHours: 1, nightHours: 0 },
        { code: '야', name: '야간근무', startTime: '18:00', endTime: '09:00', breakHours: 2, nightHours: 6 },
        { code: '만', name: '만근', startTime: '09:00', endTime: '09:00', breakHours: 4, nightHours: 6 },
    ],
    '사무': [
        { code: '주', name: '주간근무', startTime: '09:00', endTime: '18:00', breakHours: 1, nightHours: 0 },
    ],
    '조리': [
        { code: '조', name: '조리근무', startTime: '06:00', endTime: '15:00', breakHours: 1, nightHours: 0 },
        { code: '석', name: '석식근무', startTime: '13:00', endTime: '20:00', breakHours: 1, nightHours: 0 },
    ],
    '간호': [
        { code: '주', name: '주간근무', startTime: '07:00', endTime: '15:00', breakHours: 1, nightHours: 0 },
        { code: '이', name: '이브닝', startTime: '15:00', endTime: '22:00', breakHours: 1, nightHours: 0 },
        { code: '야', name: '야간근무', startTime: '22:00', endTime: '07:00', breakHours: 1, nightHours: 8 },
    ],
    '기타': [
        { code: '주', name: '주간근무', startTime: '09:00', endTime: '18:00', breakHours: 1, nightHours: 0 },
    ],
};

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
