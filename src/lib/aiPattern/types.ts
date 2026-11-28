/**
 * aiPattern/types.ts
 * AI 근무 패턴 생성 관련 타입 정의
 */
import type { ShiftType } from '../../types';

// ========================
// 참고 패턴 데이터 타입
// ========================
export interface ReferenceShiftType {
    code: string;
    name: string;
    start: string;
    end: string;
    breakHours: number;
    workHours: number;
    nightHours?: number;
}

export interface ReferencePattern {
    id: string;
    name: string;
    category: string;
    teamSize: number;
    shiftTypes: ReferenceShiftType[];
    grid: string[][];
    notes: string;
}

// ========================
// 생성 입력/출력 타입
// ========================
export interface AiPatternInput {
    teamSize: number;
    staffNames?: string[];      // 직원 명단 (AI가 이름으로 특정 행을 매핑할 수 있도록 제공)
    shiftTypes?: ShiftType[];   // 기존 근무종류 (있으면 참고)
    jobType: string;            // 직군 (생활지원, 사무 등)
    constraints?: string;       // 추가 제약조건 (자연어)
}

export interface GeneratedShiftType {
    code: string;
    name: string;
    startTime: string;
    endTime: string;
    breakHours: number;
    nightHours: number;
}

export interface AiPatternSummary {
    name: string;           // 패턴 이름 (예: "3인 2교대 주야 순환")
    cycleDays: number;      // 주기 일수 (예: 21)
    avgWeeklyHours: number; // 1인당 주 평균 근무시간
    features: string[];     // 핵심 특징 (2~3개)
    caution?: string;       // 주의사항 (선택)
}

/**
 * AI 응답 JSON 원본 — 모델 출력이라 모든 필드가 빠지거나 형식이 틀릴 수 있다.
 * parseAiPatternResponse 등에서 기본값·형식 검사를 거쳐 AiPatternResult로 바꾼다.
 */
export interface RawAiShiftType {
    code?: string;
    name?: string;
    startTime?: string;
    endTime?: string;
    breakHours?: number | string;
    nightHours?: number | string;
}

export interface RawAiPatternResponse {
    pattern?: string[];
    shiftTypes?: RawAiShiftType[];
    explanation?: string;
    summary?: {
        name?: string;
        cycleDays?: number | string;
        avgWeeklyHours?: number | string;
        features?: string[];
        caution?: string;
    };
    fixedRows?: unknown[];
    impossible?: boolean;
    reason?: string;
    suggestion?: string;
}

export interface AiPatternResult {
    pattern: string[];
    explanation: string;
    summary?: AiPatternSummary;
    success: boolean;
    error?: string;
    generatedShiftTypes?: GeneratedShiftType[];
    fixedRows?: number[];   // 고정 행 인덱스 (개인 조건 적용 직원)
    impossible?: boolean;
    impossibleReason?: string;
    impossibleSuggestion?: string;
}

// ========================
// 검증 타입
// ========================
export interface PatternViolation {
    type: 'error' | 'warning';
    message: string;
}

/** 검증 상세 결과 (커버리지 통과율 포함) */
export interface AiPatternValidation {
    valid: boolean;
    errors: string[];
    warnings: string[];
    passRate: number;       // 0~100 (커버리지 통과율)
    totalChecks: number;    // 총 검증 슬롯 수
    errorChecks: number;    // 위반 슬롯 수
}

// ========================
// 피드백 기반 반복 생성 결과
// ========================
export interface AiPatternWithFeedbackResult extends AiPatternResult {
    totalAttempts: number;
    violations: PatternViolation[];
}
