import type { User as FirebaseUser } from 'firebase/auth';
import type { Timestamp } from 'firebase/firestore';

// ===== 사용자 =====
export type UserRole = 'superAdmin' | 'admin' | 'employee';

export interface UserData {
    id: string;
    email: string;
    name?: string;
    role: UserRole;
    organizationId?: string;
    organizationStatus?: 'pending' | 'approved' | 'rejected';
    createdAt?: Timestamp;
    updatedAt?: Timestamp;
    fcmToken?: string;
    [key: string]: unknown;
}

// ===== 기관 =====
export type OrgStatus = 'pending' | 'approved' | 'rejected' | 'deleted';

export interface Organization {
    id: string;
    name: string;
    status: OrgStatus;
    applicantUid?: string;
    applicantEmail?: string;
    inviteCode?: string;
    createdAt?: Timestamp;
    updatedAt?: Timestamp;
    [key: string]: unknown;
}

// ===== 인증 컨텍스트 =====
export interface AuthContextType {
    user: FirebaseUser | null;
    userData: UserData | null;
    loading: boolean;
    isSuperAdmin: boolean;
    orgDeleted: boolean;
    refreshUserData: () => Promise<void>;
}

// ===== 알림 =====
export interface Notification {
    id: string;
    targetUid: string;
    title: string;
    body: string;
    read: boolean;
    createdAt?: Timestamp;
    [key: string]: unknown;
}

// ===== 피드백 =====
/** unread·read: 운영자 확인 여부, resolved: 답변 완료(sendFeedbackReply가 설정) */
export type FeedbackStatus = 'unread' | 'read' | 'resolved';

export interface Feedback {
    id: string;
    /** 의견 본문 — 마크다운으로 표시한다(입력 칸에는 서식 단추가 없다) */
    message?: string;
    imageUrls?: string[];
    /** 작성자 uid — 답변 알림 대상. 2026-12 이전 의견에는 없다(답변은 이메일로만 간다) */
    authorUid?: string;
    organizationId?: string;
    organizationName?: string;
    userEmail?: string | null;
    userName?: string;
    status: FeedbackStatus;
    createdAt?: Timestamp;
    /** 운영자 답변(마크다운) — Admin SDK만 쓴다 */
    reply?: string;
    repliedAt?: Timestamp;
    repliedBy?: string;
    [key: string]: unknown;
}

// ===== 기관 신청 =====
export type ApplicationStatus = 'pending' | 'approved' | 'rejected';

export interface OrgApplication {
    id: string;
    applicantEmail: string;
    organizationName: string;
    status: ApplicationStatus;
    createdAt?: Timestamp;
    [key: string]: unknown;
}

// ===== 근무종류 =====
export interface ShiftType {
    id: string;
    code: string;          // 1~2글자 코드 (주, 야, 조, 만, 비, 휴 등)
    name: string;          // 풀네임 (주간근무, 야간근무 등)
    startTime: string;     // 출근 시각 'HH:mm'
    endTime: string;       // 퇴근 시각 'HH:mm'
    breakHours: number;    // 법정 휴게시간
    actualWorkHours: number; // 실근로시간 (자동 계산)
    nightHours: number;    // 야간근로시간 (22:00~06:00)
    group: '주간에만' | '야간포함'; // 그룹
    sortOrder?: number;
}

// ===== 공휴일 자동조정 (팀별) =====
export type HolidayAdjustMode = 'default' | 'custom' | 'off';

export interface HolidayAdjustRule {
    /** 공휴일 기준 상대 일수 (-1: 전일, 0: 당일, 1: 익일) */
    dayOffset: -1 | 0 | 1;
    /** 공휴일(±offset)에 이 코드가 배정되면 */
    originalCode: string;
    /** 이 코드로 변경 */
    replacementCode: string;
    /** 최소 유지 인원 — 해당 날 원본 코드 근무자를 최소 N명 남기고 초과분만 변환 (기본 0 = 전부 변환) */
    keepMin?: number;
}

export interface TeamHolidayAdjust {
    /** default: 당일 주간근무→휴(기본) · custom: 사용자 정의 규칙 · off: 조정 안 함 */
    mode: HolidayAdjustMode;
    /** custom 모드에서 적용할 규칙 목록 */
    rules?: HolidayAdjustRule[];
}

// ===== 팀 =====
export interface Team {
    id: string;
    name: string;
    jobType: string;       // 직군 (생활지원, 사무, 조리 등)
    /** 공휴일 자동조정 설정 (없으면 default 모드) */
    holidayAdjust?: TeamHolidayAdjust;
    createdAt?: Timestamp;
    updatedAt?: Timestamp;
}

// ===== 기관 설정 (8종) =====
export interface OrgSettings {
    jobType: string;                 // 1. 직군
    weekStart: string;               // 2. 주 기산점 (일요일~토요일)
    weeklyHoliday: string;           // 3. 주휴일
    workHoursSystem: '일반' | '유연';  // 4. 근로시간제
    paidLeaveInclusion: boolean;     // 5. 유급휴가 포함 여부
    carryOverPrevMonth: boolean;     // 6. 전월 이월 합산
    legalHoursCalcMethod: string;    // 7. 법정시간 계산 방식
    hourlyWage?: number;             // 8. 통상시급 (원/시간, 금액 표시용)
    approvalLine?: string[];           // 9. 결재 직책 목록 (예: ['팀장','과장','국장','원장'])
}

export const DEFAULT_ORG_SETTINGS: OrgSettings = {
    jobType: '교대직',
    weekStart: '일요일',
    weeklyHoliday: '일요일',
    workHoursSystem: '일반',
    paidLeaveInclusion: true,
    carryOverPrevMonth: false,
    legalHoursCalcMethod: '기본',
    approvalLine: ['팀장', '과장', '국장', '원장'],
};

// ===== 직원 =====
export interface Employee {
    id: string;
    name: string;
    email: string;
    teamId: string;           // '' = 미배정 (팀 미소속)
    active: boolean;
    linkedUid?: string;    // 사용자 계정 연결
    sortOrder?: number;
    /** 역할 (미가입 직원은 이 값을, 가입 멤버는 users 문서의 role을 쓴다) */
    role?: UserRole;
    createdAt?: Timestamp;
    updatedAt?: Timestamp;
}

// ===== 근무패턴 =====
export type PatternType = 'common' | 'individual';

export interface Pattern {
    id: string;
    teamId: string;
    type: PatternType;
    /** 공통형: string[] (예: ['주','주','야','야','비','비'])
     *  개별형: Record<employeeId, string[]> */
    data: string[] | Record<string, string[]>;
    startDate?: string;    // 패턴 시작 기준일 YYYY-MM-DD
    /** 고정 행 인덱스 (0-based) — 해당 직원은 순환하지 않고 자기 행만 반복 */
    fixedRows?: number[];
    createdAt?: Timestamp;
    updatedAt?: Timestamp;
}

// ===== 근무표 셀 =====
export interface RosterCell {
    code: string;          // 현재 표시 근무코드
    originalCode?: string; // 수동변경 전 원본코드 (자동생성 코드)
    isManuallyChanged?: boolean;
}

// ===== 1일 근로시간 가감 (override) =====
export interface HourOverride {
    actualWorkHours?: number;
    breakHours?: number;
    nightHours?: number;
    startTime?: string;
    endTime?: string;
    memo?: string;
}

// ===== 월간 근무표 =====
export interface MonthlyRoster {
    year: number;
    month: number;
    teamId: string;
    /** employees[empIdx].days[dayIdx] = RosterCell */
    employees: {
        employeeId: string;
        employeeName: string;
        days: RosterCell[];
    }[];
    /** 일별 근로시간 override */
    hourOverrides?: Record<string, Record<number, HourOverride>>; // empId -> dayIdx -> override
    createdAt?: Timestamp;
    updatedAt?: Timestamp;
    version?: number;
}

// ===== 가산수당 =====
export interface PremiumPay {
    overtime: number;       // 연장근로(a): 휴일 제외, 주차별 max(주40h 초과, 일8h 초과 주간합). 유연제는 월간 합산−법정시간
    nightWork: number;      // 야간근로(b): 22~06시
    s1: number;             // S1 = a + b/3
    holidayUnder8: number;  // 휴일근로 8h이내(c)
    holidayOver8: number;   // 휴일근로 8h초과(d)
    s2: number;             // S2 = c + d*4/3
    s3: number;             // S3 = S1 + S2
}

// ===== 주차별 요약 =====
export interface WeekSummary {
    weekIndex: number;
    startDay: number;       // 월 내 시작일 (1-based)
    endDay: number;         // 월 내 종료일 (1-based)
    dates: Date[];
    totalHours: number;
    overtime: number;
    nightHours: number;
    workDays: number;
}

// ===== 검증 결과 =====
export interface ValidationResult {
    level: 'error' | 'warning' | 'info';
    ruleId: number;
    message: string;
    employeeIndex?: number;
    dayIndex?: number;
    weekIndex?: number;
    detail?: string;
}

// ===== 직원 요청 (연장근로 + 근무변경) =====
export type RequestType = 'overtime' | 'shiftChange';
export type RequestStatus = 'pending' | 'peerPending' | 'approved' | 'rejected';

export interface EmployeeRequest {
    id: string;
    type: RequestType;
    employeeId: string;
    teamId: string;
    date: string;           // YYYY-MM-DD
    // 연장근로
    hours?: number;
    overtimePosition?: 'before' | 'after'; // 출근 전(before) / 퇴근 후(after)
    // 근무변경
    currentShift?: string;
    requestedShift?: string;
    // 교대 요청
    swapTargetEmployeeId?: string;
    swapTargetAgreed?: boolean;
    // 공통
    reason: string;
    status: RequestStatus;
    reviewedBy?: string;
    reviewReason?: string;
    reviewedAt?: Timestamp;
    createdBy: string;
    createdAt?: Timestamp;
}

// ===== AI 패턴 생성 이력 =====
export interface AiPatternHistory {
    id: string;
    teamId: string;
    prompt: string;
    result: unknown;
    applied: boolean;
    createdBy: string;
    createdAt?: Timestamp;
}
