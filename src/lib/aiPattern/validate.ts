/**
 * aiPattern/validate.ts
 * AI 생성 패턴 검증 (근로기준법)
 * — 기존 aiPatternGenerator.validateAiPattern / AiPatternDialog.validatePatternLight /
 *   AiModelComparison 커버리지 계산 3개 구현을 통합한 단일 검증기
 */
import { WEEKLY_MAX_HOURS, LEGAL_BREAK_THRESHOLDS } from '../constants';
import type { AiPatternValidation, GeneratedShiftType, PatternViolation } from './types';

// 요일 레이블
const WEEKDAY_LABELS = ['일', '월', '화', '수', '목', '금', '토'];

/** 근무 시간 범위(분) — 자정 넘김 보정 */
function getSpanMinutes(st: GeneratedShiftType): number {
    const [sh, sm] = st.startTime.split(':').map(Number);
    const [eh, em] = st.endTime.split(':').map(Number);
    let span = (eh * 60 + em) - (sh * 60 + sm);
    if (span <= 0) span += 24 * 60; // 익일 넘김
    return span;
}

/** 총 구속시간에 대한 법정 휴게시간 계산 */
function calcLegalBreak(totalSpanHours: number): number {
    for (const t of LEGAL_BREAK_THRESHOLDS) {
        if (totalSpanHours >= t.minHours) return t.breakHours;
    }
    return 0;
}

/** 전체 검증 실행 결과 (위반 목록 + 커버리지 슬롯 카운트) */
interface CheckResult {
    violations: PatternViolation[];
    totalChecks: number;    // 총 커버리지 슬롯 수 (주간 + 야간)
    errorChecks: number;    // 위반 슬롯 수
}

/**
 * 검증 본체 — 모든 검증 항목의 합집합 실행
 * 1) 패턴 길이 (비어있음 / teamSize 배수)
 * 2) 주 52시간 초과
 * 3) 6일 이상 연속 근무
 * 4) 야간→주간 연결
 * 5) 24시간 커버리지 (통과율 계산 포함)
 * 6) 법정 휴게시간
 */
function runChecks(
    pattern: string[],
    teamSize: number,
    shiftTypes: GeneratedShiftType[],
): CheckResult {
    const violations: PatternViolation[] = [];

    // 패턴 길이 검증
    if (pattern.length === 0) {
        return {
            violations: [{ type: 'error', message: '패턴이 비어 있습니다.' }],
            totalChecks: 0,
            errorChecks: 0,
        };
    }
    if (pattern.length % teamSize !== 0) {
        return {
            violations: [{
                type: 'error',
                message: `패턴 길이(${pattern.length})가 직원 수(${teamSize})의 배수가 아닙니다.`,
            }],
            totalChecks: 0,
            errorChecks: 0,
        };
    }

    const cycleDays = pattern.length / teamSize;
    const stMap: Record<string, GeneratedShiftType> = {};
    for (const st of shiftTypes) stMap[st.code] = st;

    // 근무시간 계산 헬퍼
    const getWorkHours = (code: string): number => {
        if (code === '비' || !code) return 0;
        if (code === '휴') return 8;
        const st = stMap[code];
        if (!st) return 0;
        return (getSpanMinutes(st) / 60) - st.breakHours;
    };

    for (let emp = 0; emp < teamSize; emp++) {
        const row = pattern.slice(emp * cycleDays, (emp + 1) * cycleDays);

        // 주 단위 근로시간 (7일씩)
        for (let w = 0; w < Math.ceil(cycleDays / 7); w++) {
            const weekSlice = row.slice(w * 7, (w + 1) * 7);
            let weekHours = 0;
            for (const c of weekSlice) weekHours += getWorkHours(c);
            if (weekHours > WEEKLY_MAX_HOURS) {
                violations.push({
                    type: 'error',
                    message: `직원 ${emp + 1}행, 주 ${w + 1}: 주 ${weekHours.toFixed(1)}시간 (52시간 초과)`,
                });
            }
        }

        // 연속 근무 검증
        let consecutive = 0;
        for (let d = 0; d < row.length; d++) {
            if (row[d] !== '비' && row[d] !== '휴' && row[d]) {
                consecutive++;
                if (consecutive >= 6) {
                    violations.push({
                        type: 'warning',
                        message: `직원 ${emp + 1}행: ${d + 1}일째에서 ${consecutive}일 연속 근무`,
                    });
                    break;
                }
            } else {
                consecutive = 0;
            }
        }

        // 야간→주간 연결
        for (let d = 1; d < row.length; d++) {
            const prev = stMap[row[d - 1]];
            const curr = stMap[row[d]];
            if (prev && curr && prev.nightHours > 0 && curr.nightHours === 0) {
                violations.push({
                    type: 'warning',
                    message: `직원 ${emp + 1}행: ${d}일→${d + 1}일 야간→주간 연결 (${row[d - 1]}→${row[d]})`,
                });
                break;
            }
        }
    }

    // 24시간 커버리지 검증 — 매 열(요일)마다 주간/야간 인원 체크 (통과율 계산)
    let totalChecks = 0;    // 총 커버리지 슬롯 (주간 + 야간)
    let errorChecks = 0;    // 위반 슬롯
    for (let d = 0; d < cycleDays; d++) {
        let dayCount = 0;
        let nightCount = 0;
        for (let emp = 0; emp < teamSize; emp++) {
            const code = pattern[emp * cycleDays + d];
            const st = stMap[code];
            if (!st || code === '비' || code === '휴' || !code) continue;
            dayCount++;
            if (st.nightHours > 0) nightCount++;
        }
        const dayLabel = WEEKDAY_LABELS[d % 7];
        totalChecks += 2; // 주간 + 야간 각 1건
        if (dayCount === 0) {
            violations.push({
                type: 'error',
                message: `${d + 1}일(${dayLabel}): 주간 근무 인력 없음 (24시간 커버리지 위반)`,
            });
            errorChecks++;
        }
        if (nightCount === 0) {
            violations.push({
                type: 'error',
                message: `${d + 1}일(${dayLabel}): 야간 근무 인력 없음 (24시간 커버리지 위반)`,
            });
            errorChecks++;
        }
    }

    // 법정 휴게시간 검증 (각 근무종류별)
    for (const st of shiftTypes) {
        const totalSpanHours = getSpanMinutes(st) / 60;
        const legalBreak = calcLegalBreak(totalSpanHours);
        if (st.breakHours < legalBreak) {
            violations.push({
                type: 'error',
                message: `'${st.code}(${st.name})': 법정 휴게시간 미달 (${st.breakHours}h < ${legalBreak}h)`,
            });
        }
    }

    return { violations, totalChecks, errorChecks };
}

/**
 * AI가 생성한 패턴을 검증하여 위반 사항 목록을 반환 (AI 피드백용)
 * — 패턴이 비어 있거나 배수가 아니면 기존과 동일하게 빈 배열 반환
 */
export function validateAiPattern(
    pattern: string[],
    teamSize: number,
    shiftTypes: GeneratedShiftType[],
): PatternViolation[] {
    if (pattern.length === 0 || pattern.length % teamSize !== 0) return [];
    return runChecks(pattern, teamSize, shiftTypes).violations;
}

/**
 * 상세 검증 결과 (UI 표시용) — 오류/경고 분리 + 커버리지 통과율 포함
 */
export function validateAiPatternDetail(
    pattern: string[],
    teamSize: number,
    shiftTypes: GeneratedShiftType[],
): AiPatternValidation {
    const { violations, totalChecks, errorChecks } = runChecks(pattern, teamSize, shiftTypes);

    const errors = violations.filter(v => v.type === 'error').map(v => v.message);
    const warnings = violations.filter(v => v.type === 'warning').map(v => v.message);

    const passRate = totalChecks > 0
        ? Math.round(((totalChecks - errorChecks) / totalChecks) * 100)
        : pattern.length === 0 ? 0 : 100;

    return {
        valid: errors.length === 0,
        errors,
        warnings,
        passRate,
        totalChecks,
        errorChecks,
    };
}
