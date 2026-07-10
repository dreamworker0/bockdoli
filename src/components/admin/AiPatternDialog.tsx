import { useState, useMemo } from 'react';
import { generateAiPatternWithFeedback } from '../../lib/aiPatternGenerator';
import type { ShiftType } from '../../types';
import type { GeneratedShiftType, AiPatternSummary, PatternViolation } from '../../lib/aiPatternGenerator';
import { WEEKLY_MAX_HOURS, LEGAL_BREAK_THRESHOLDS } from '../../lib/constants';


// ========================
// 패턴 경량 검증 (근로기준법)
// ========================
interface PatternValidation {
    valid: boolean;
    errors: string[];
    warnings: string[];
    passRate: number;       // 0~100 (커버리지 통과율)
    totalChecks: number;    // 총 검증 슬롯 수
    errorChecks: number;    // 위반 슬롯 수
}

function validatePatternLight(
    pattern: string[],
    teamSize: number,
    shiftTypes: GeneratedShiftType[],
): PatternValidation {
    const errors: string[] = [];
    const warnings: string[] = [];

    if (pattern.length === 0) return { valid: false, errors: ['패턴이 비어 있습니다.'], warnings, passRate: 0, totalChecks: 0, errorChecks: 0 };
    if (pattern.length % teamSize !== 0) {
        errors.push(`패턴 길이(${pattern.length})가 직원 수(${teamSize})의 배수가 아닙니다.`);
    }

    // 근무종류 맵 구성
    const stMap: Record<string, GeneratedShiftType> = {};
    for (const st of shiftTypes) stMap[st.code] = st;

    // 근무시간 계산 헬퍼
    const getWorkHours = (code: string): number => {
        if (code === '비' || !code) return 0;
        if (code === '휴') return 8;
        const st = stMap[code];
        if (!st) return 0;
        const [sh, sm] = st.startTime.split(':').map(Number);
        const [eh, em] = st.endTime.split(':').map(Number);
        let span = (eh * 60 + em) - (sh * 60 + sm);
        if (span <= 0) span += 24 * 60; // 익일 넘김
        return (span / 60) - st.breakHours;
    };

    // 주기 = pattern.length / teamSize (일 수)
    const cycleDays = pattern.length / teamSize;

    // 각 직원별 검증 (패턴 내 행)
    for (let emp = 0; emp < teamSize; emp++) {
        const row = pattern.slice(emp * cycleDays, (emp + 1) * cycleDays);

        // 주 단위 근로시간 검증 (7일씩)
        for (let w = 0; w < Math.ceil(cycleDays / 7); w++) {
            const weekSlice = row.slice(w * 7, (w + 1) * 7);
            let weekHours = 0;
            for (const c of weekSlice) weekHours += getWorkHours(c);
            if (weekHours > WEEKLY_MAX_HOURS) {
                errors.push(`직원 ${emp + 1}행: 주 ${weekHours.toFixed(1)}시간 (52시간 초과)`);
            }
        }

        // 연속 근무 검증
        let consecutive = 0;
        for (const code of row) {
            if (code !== '비' && code !== '휴' && code) {
                consecutive++;
                if (consecutive >= 6) {
                    warnings.push(`직원 ${emp + 1}행: 6일 이상 연속 근무`);
                    break;
                }
            } else {
                consecutive = 0;
            }
        }

        // 야간→주간 연결 검증
        for (let d = 1; d < row.length; d++) {
            const prev = stMap[row[d - 1]];
            const curr = stMap[row[d]];
            if (prev && curr && prev.nightHours > 0 && curr.nightHours === 0) {
                warnings.push(`직원 ${emp + 1}행: 야간→주간 연결 (${row[d - 1]}→${row[d]})`);
                break;
            }
        }
    }

    // 24시간 커버리지 검증 — 매 열(요일)마다 주간/야간 인원 체크
    const WEEKDAY_LABELS = ['일', '월', '화', '수', '목', '금', '토'];
    let coverageTotal = 0;   // 총 커버리지 슬롯 (주간 + 야간)
    let coverageErrors = 0;  // 위반 슬롯
    for (let d = 0; d < cycleDays; d++) {
        let dayShiftCount = 0;
        let nightShiftCount = 0;
        for (let emp = 0; emp < teamSize; emp++) {
            const code = pattern[emp * cycleDays + d];
            const st = stMap[code];
            if (!st || code === '비' || code === '휴' || !code) continue;
            dayShiftCount++;
            if (st.nightHours > 0) nightShiftCount++;
        }
        const dayLabel = WEEKDAY_LABELS[d % 7];
        coverageTotal += 2; // 주간 + 야간 각 1건
        if (dayShiftCount === 0) {
            errors.push(`${d + 1}일(${dayLabel}): 주간 근무 인력 없음`);
            coverageErrors++;
        }
        if (nightShiftCount === 0) {
            errors.push(`${d + 1}일(${dayLabel}): 야간 근무 인력 없음`);
            coverageErrors++;
        }
    }

    // 법정 휴게시간 검증 (각 근무종류별)
    const calcLegalBreak = (totalSpanHours: number): number => {
        for (const t of LEGAL_BREAK_THRESHOLDS) {
            if (totalSpanHours >= t.minHours) return t.breakHours;
        }
        return 0;
    };

    for (const st of shiftTypes) {
        const [sh, sm] = st.startTime.split(':').map(Number);
        const [eh, em] = st.endTime.split(':').map(Number);
        let span = (eh * 60 + em) - (sh * 60 + sm);
        if (span <= 0) span += 24 * 60;
        const totalSpanHours = span / 60;
        const legalBreak = calcLegalBreak(totalSpanHours);
        if (st.breakHours < legalBreak) {
            errors.push(`'${st.code}(${st.name})': 법정 휴게시간 미달 (${st.breakHours}h < ${legalBreak}h)`);
        }
    }

    const passRate = coverageTotal > 0
        ? Math.round(((coverageTotal - coverageErrors) / coverageTotal) * 100)
        : 100;

    return {
        valid: errors.length === 0,
        errors,
        warnings,
        passRate,
        totalChecks: coverageTotal,
        errorChecks: coverageErrors,
    };
}

// ========================
// Props
// ========================
interface Props {
    teamSize: number;
    staffNames?: string[]; // 직원 이름 배정
    jobType?: string;
    shiftTypes?: ShiftType[];
    inline?: boolean; // true: 모달 없이 인라인 렌더링
    onApply: (pattern: string[], generatedShiftTypes?: GeneratedShiftType[], fixedRows?: number[]) => void;
    onClose: () => void;
}

// ========================
// 로딩 단계 메시지
// ========================
const LOADING_STEPS = [
    '직군 분석 중...',
    '근무종류 설계 중...',
    '패턴 최적화 중...',
    '근로기준법 검증 중...',
    '위반사항 피드백 중...',
    '패턴 보정 중...',
    '최종 조율 중...',
    '거의 다 됐어요!',
];

export default function AiPatternDialog({ teamSize, staffNames, jobType = '생활지원', shiftTypes, inline = false, onApply, onClose }: Props) {
    const [constraints, setConstraints] = useState('');
    const [generating, setGenerating] = useState(false);
    const [loadingStep, setLoadingStep] = useState(0);
    const [result, setResult] = useState<{
        pattern: string[];
        explanation: string;
        summary?: AiPatternSummary;
        generatedShiftTypes?: GeneratedShiftType[];
        fixedRows?: number[];
    } | null>(null);
    const [validation, setValidation] = useState<PatternValidation | null>(null);
    const [error, setError] = useState('');
    const [retryCount, setRetryCount] = useState(0);

    // 로딩 단계 애니메이션 — 루프로 반복
    const startLoadingAnimation = () => {
        setLoadingStep(0);
        let step = 0;
        const interval = setInterval(() => {
            step = (step + 1) % LOADING_STEPS.length;
            setLoadingStep(step);
        }, 4000);
        return interval;
    };

    const handleGenerate = async () => {
        setGenerating(true);
        setError('');
        setResult(null);
        setValidation(null);
        setRetryCount(0);

        const loadingInterval = startLoadingAnimation();

        const res = await generateAiPatternWithFeedback(
            {
                teamSize,
                staffNames,
                jobType,
                shiftTypes,
                constraints: constraints.trim() || undefined,
            },
            (attempt, violations) => {
                // 재시도 콜백 — UI 업데이트
                setRetryCount(attempt);
                const errorMsgs = violations.filter(v => v.type === 'error').map(v => v.message);
                setError(`검증 위반 발견 → AI에게 피드백 후 재생성 중... (${attempt}/3)\n⚠️ ${errorMsgs.slice(0, 3).join(', ')}`);
            },
        );

        clearInterval(loadingInterval);

        if (res.success) {
            // 클라이언트 측 추가 검증 (UI 표시용)
            const v = validatePatternLight(
                res.pattern,
                teamSize,
                res.generatedShiftTypes || [],
            );

            setValidation(v);
            setResult({
                pattern: res.pattern,
                explanation: res.explanation,
                summary: res.summary,
                generatedShiftTypes: res.generatedShiftTypes,
                fixedRows: res.fixedRows,
            });
            setRetryCount(res.totalAttempts);

            // 재시도 횟수 표시
            if (res.totalAttempts > 1) {
                setError('');
            }
        } else if (res.impossible) {
            // 불가능한 조건 — 전용 메시지
            setError(`🚫 이 조건은 실현이 불가능합니다\n\n📋 사유: ${res.impossibleReason || '요청하신 조건을 동시에 만족하는 패턴을 만들 수 없습니다.'}${res.impossibleSuggestion ? `\n\n💡 대안: ${res.impossibleSuggestion}` : ''}`);
        } else {
            const rawError = res.error || '';
            // 사용자 친화적 에러 메시지 변환
            if (rawError.toLowerCase().includes('timeout')) {
                setError('⏱️ AI 응답 시간이 초과되었습니다.\n\n조건이 복잡하거나 서버가 바쁠 때 발생할 수 있어요.\n다시 시도해 주세요!');
            } else if (rawError.toLowerCase().includes('network') || rawError.toLowerCase().includes('fetch')) {
                setError('🌐 네트워크 연결이 불안정합니다.\n\n인터넷 연결을 확인한 후 다시 시도해 주세요.');
            } else {
                setError(rawError || 'AI 패턴 생성에 실패했습니다.\n\n다시 시도해 주세요.');
            }
        }
        setGenerating(false);
    };

    const handleApply = () => {
        if (result) {
            onApply(result.pattern, result.generatedShiftTypes, result.fixedRows);
            onClose();
        }
    };

    // 달력 미리보기 데이터
    const calendarGrid = useMemo(() => {
        if (!result) return null;
        const { pattern } = result;
        const cycleDays = teamSize > 0 ? pattern.length / teamSize : 0;
        if (cycleDays <= 0) return null;

        // 각 직원의 패턴 행
        const rows: string[][] = [];
        for (let emp = 0; emp < teamSize; emp++) {
            rows.push(pattern.slice(emp * cycleDays, (emp + 1) * cycleDays));
        }
        return { rows, cycleDays };
    }, [result, teamSize]);

    // 예시 프롬프트
    const examplePrompts: Record<string, string[]> = {
        '생활지원': [
            '주간·야간 2교대, 주말 근무 최소화',
            '야간 연속 2일 이상 금지, 야간 후 비번 1일 보장',
            '주간·야간·만근 3교대, 주말에는 최소 인원만',
            '홍길동은 야간 근무만 배정해주세요',
        ],
        '조리': [
            '아침·저녁 2교대, 주말은 1명만 근무',
            '조식 06시~15시, 석식 13시~20시로 배정',
        ],
        '간호': [
            '주간·이브닝·야간 3교대, 야간 후 비번 보장',
            '주 40시간 맞추고 야간 최소화',
        ],
        '사무': [
            '평일 주간 근무, 주말 비번',
        ],
    };
    const examples = examplePrompts[jobType] || examplePrompts['사무'] || [];

    // 요일 레이블
    const dayLabels = ['일', '월', '화', '수', '목', '금', '토'];

    // 근무코드별 색상
    const getCodeColor = (code: string) => {
        if (!code || code === '비') return 'bg-surface-200 dark:bg-surface-700 text-surface-400';
        if (code === '휴') return 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300';
        // 야간 계열
        const st = result?.generatedShiftTypes?.find(s => s.code === code);
        if (st && st.nightHours > 0) return 'bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300';
        return 'bg-primary-100 dark:bg-primary-900/40 text-primary-700 dark:text-primary-300';
    };

    const content = (
        <div className={inline ? 'space-y-4' : 'glass-card w-full max-w-2xl p-6 max-h-[90vh] overflow-y-auto'}>
            {!inline && (
                <div className="flex items-center justify-between mb-4">
                    <h2 className="text-lg font-bold text-surface-900 dark:text-surface-100 flex items-center gap-2">
                        <span className="text-2xl">✨</span> AI 패턴 생성
                    </h2>
                    <button onClick={onClose} className="btn-icon text-surface-400 hover:text-surface-600">
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                        </svg>
                    </button>
                </div>
            )}

            {/* 팀 정보 요약 — 인라인 모드에서는 부모가 이미 표시하므로 숨김 */}
            {!inline && (
                <div className="bg-surface-50 dark:bg-surface-800 rounded-lg p-3 mb-4 text-sm">
                    <div className="flex gap-4 flex-wrap">
                        <span className="text-surface-600 dark:text-surface-300">
                            <strong>직원 수:</strong> {teamSize}명 {staffNames && staffNames.length > 0 && `(${staffNames.join(', ')})`}
                        </span>
                        <span className="text-surface-600 dark:text-surface-300">
                            <strong>직군:</strong> {jobType}
                        </span>
                    </div>
                </div>
            )}

            {/* 자연어 입력 */}
            <div className="space-y-3 mb-4">
                <div>
                    <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-1">
                        원하는 근무 조건을 자유롭게 입력하세요
                    </label>
                    <textarea
                        value={constraints}
                        onChange={e => setConstraints(e.target.value)}
                        className="input-field h-28 resize-none"
                        placeholder="예: 주간·야간 2교대, 야간 후 비번 보장, 야간 최소화"
                        autoFocus
                    />
                    {/* 예시 칩 */}
                    {examples.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                            {examples.map((ex, i) => (
                                <button
                                    key={i}
                                    type="button"
                                    onClick={() => setConstraints(ex)}
                                    className="text-xs px-2.5 py-1 rounded-full bg-primary-50 dark:bg-primary-900/20 text-primary-600 dark:text-primary-400 hover:bg-primary-100 dark:hover:bg-primary-900/40 transition-colors"
                                >
                                    {ex}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            {/* 생성 버튼 */}
            <button
                onClick={() => handleGenerate()}
                disabled={generating}
                className="btn-primary w-full mb-4"
            >
                {generating ? (
                    <span className="flex items-center justify-center gap-2">
                        <div className="w-4 h-4 spinner" />
                        {LOADING_STEPS[loadingStep] || '생성 중...'}
                    </span>
                ) : '🤖 AI로 근무종류 + 패턴 생성'}
            </button>

            {/* 로딩 진행바 */}
            {generating && (
                <div className="mb-4 space-y-2">
                    <div className="flex gap-1">
                        {LOADING_STEPS.map((step, i) => (
                            <div
                                key={i}
                                className={`h-1 flex-1 rounded-full transition-all duration-500 ${i <= loadingStep
                                    ? 'bg-primary-500'
                                    : 'bg-surface-200 dark:bg-surface-700'
                                    }`}
                            />
                        ))}
                    </div>
                    <p className="text-xs text-center text-surface-400">
                        AI가 최적의 근무종류와 패턴을 설계하고 있어요
                        {retryCount > 0 && ` (위반 피드백 후 ${retryCount}회 재생성 중)`}
                    </p>
                    <p className="text-[11px] text-center text-surface-400/70">
                        조건이 복잡할수록 시간이 더 걸릴 수 있습니다 (최대 1~2분)
                    </p>
                </div>
            )}

            {/* 에러 */}
            {error && !generating && (
                <div className="bg-red-50 dark:bg-red-900/20 rounded-lg p-3 mb-4 text-sm">
                    <p className="text-red-700 dark:text-red-400 whitespace-pre-line">{error}</p>
                    <button
                        onClick={() => handleGenerate()}
                        className="mt-3 w-full btn-primary"
                    >
                        🔄 다시 시도하기
                    </button>
                </div>
            )}

            {/* 결과 */}
            {result && (
                <div className="space-y-4">
                    {/* 요약 카드 */}
                    {result.summary ? (
                        <div className="bg-gradient-to-br from-primary-50 to-violet-50 dark:from-primary-900/20 dark:to-violet-900/20 rounded-xl p-4 border border-primary-200/50 dark:border-primary-700/50">
                            {/* 헤더 — 패턴 이름 + 주기 + 주당시간 */}
                            <div className="flex items-center justify-between mb-3">
                                <h3 className="font-bold text-surface-900 dark:text-surface-100 text-base">
                                    {result.summary.name}
                                </h3>
                                <div className="flex gap-2">
                                    <span className="text-xs px-2 py-1 rounded-full bg-primary-100 dark:bg-primary-900/40 text-primary-700 dark:text-primary-300 font-medium">
                                        {result.summary.cycleDays}일 주기
                                    </span>
                                    <span className={`text-xs px-2 py-1 rounded-full font-medium ${result.summary.avgWeeklyHours > 52
                                        ? 'bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300'
                                        : result.summary.avgWeeklyHours > 40
                                            ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300'
                                            : 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300'
                                        }`}>
                                        주 {result.summary.avgWeeklyHours}시간
                                    </span>
                                </div>
                            </div>
                            {/* 특징 리스트 */}
                            {result.summary.features.length > 0 && (
                                <div className="space-y-1.5">
                                    {result.summary.features.map((feat, i) => (
                                        <div key={i} className="flex items-center gap-2 text-sm text-surface-700 dark:text-surface-300">
                                            <svg className="w-4 h-4 text-emerald-500 shrink-0" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                                                <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
                                            </svg>
                                            {feat}
                                        </div>
                                    ))}
                                </div>
                            )}
                            {/* 주의사항 */}
                            {result.summary.caution && (
                                <div className="mt-3 flex items-start gap-2 text-xs text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20 rounded-lg p-2.5">
                                    <span className="shrink-0 mt-0.5">⚠️</span>
                                    <span>{result.summary.caution}</span>
                                </div>
                            )}
                        </div>
                    ) : result.explanation ? (
                        <div className="bg-surface-50 dark:bg-surface-800 rounded-lg p-4 text-sm text-surface-700 dark:text-surface-300">
                            {result.explanation}
                        </div>
                    ) : null}

                    {/* 검증 결과 */}
                    {validation && (
                        <>
                            {/* 통과율 바 */}
                            <div className="bg-surface-50 dark:bg-surface-800 rounded-lg p-3">
                                <div className="flex items-center justify-between mb-1.5">
                                    <span className="text-xs font-medium text-surface-600 dark:text-surface-400">
                                        24시간 커버리지
                                    </span>
                                    <span className={`text-xs font-bold ${validation.passRate >= 100 ? 'text-emerald-600 dark:text-emerald-400'
                                        : validation.passRate >= 100 ? 'text-amber-600 dark:text-amber-400'
                                            : 'text-red-600 dark:text-red-400'
                                        }`}>
                                        {validation.passRate}%
                                        {validation.errorChecks > 0 && ` (${validation.errorChecks}건 미충족)`}
                                    </span>
                                </div>
                                <div className="h-2 bg-surface-200 dark:bg-surface-700 rounded-full overflow-hidden">
                                    <div
                                        className={`h-full rounded-full transition-all duration-500 ${validation.passRate >= 100 ? 'bg-emerald-500'
                                            : validation.passRate >= 100 ? 'bg-amber-500'
                                                : 'bg-red-500'
                                            }`}
                                        style={{ width: `${validation.passRate}%` }}
                                    />
                                </div>
                            </div>

                            {validation.errors.length > 0 && (
                                <div className="bg-red-50 dark:bg-red-900/20 rounded-lg p-3 space-y-1">
                                    <h4 className="text-xs font-bold text-red-700 dark:text-red-400">⚠️ 검증 오류</h4>
                                    {validation.errors.map((e, i) => (
                                        <p key={i} className="text-xs text-red-600 dark:text-red-400">• {e}</p>
                                    ))}
                                </div>
                            )}
                            {validation.warnings.length > 0 && (
                                <div className="bg-amber-50 dark:bg-amber-900/20 rounded-lg p-3 space-y-1">
                                    <h4 className="text-xs font-bold text-amber-700 dark:text-amber-400">💡 주의사항</h4>
                                    {validation.warnings.map((w, i) => (
                                        <p key={i} className="text-xs text-amber-600 dark:text-amber-400">• {w}</p>
                                    ))}
                                </div>
                            )}
                            {validation.valid && validation.warnings.length === 0 && (
                                <div className="bg-emerald-50 dark:bg-emerald-900/20 rounded-lg p-2 text-center">
                                    <span className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                                        ✅ 근로기준법 검증 통과
                                    </span>
                                </div>
                            )}
                        </>
                    )}

                    {/* 생성된 근무종류 */}
                    {result.generatedShiftTypes && result.generatedShiftTypes.length > 0 && (
                        <div className="bg-surface-50 dark:bg-surface-800 rounded-lg p-3">
                            <h4 className="text-xs font-medium text-surface-500 dark:text-surface-400 mb-2">
                                📋 생성된 근무종류 ({result.generatedShiftTypes.length}개)
                            </h4>
                            <div className="space-y-1.5">
                                {result.generatedShiftTypes.map((st, i) => (
                                    <div key={i} className="flex items-center justify-between text-sm">
                                        <div className="flex items-center gap-2">
                                            <span className={`inline-flex items-center justify-center w-7 h-7 rounded-lg text-xs font-bold ${getCodeColor(st.code)}`}>{st.code}</span>
                                            <span className="text-surface-700 dark:text-surface-300">{st.name}</span>
                                        </div>
                                        <span className="text-xs text-surface-400">
                                            {st.startTime}~{st.endTime}
                                            {st.nightHours > 0 && ` (야간 ${st.nightHours}h)`}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* 달력형 패턴 미리보기 */}
                    {calendarGrid && (
                        <div className="bg-surface-50 dark:bg-surface-800 rounded-lg p-3">
                            <h4 className="text-xs font-medium text-surface-500 dark:text-surface-400 mb-3">
                                📅 패턴 미리보기 ({calendarGrid.cycleDays}일 주기)
                            </h4>
                            <div className="overflow-x-auto">
                                <table className="w-full border-collapse">
                                    <thead>
                                        <tr>
                                            <th className="text-xs text-surface-400 font-medium p-1 w-10"></th>
                                            {Array.from({ length: calendarGrid.cycleDays }, (_, d) => (
                                                <th key={d} className="text-[10px] text-surface-400 font-medium p-0.5 text-center min-w-[28px]">
                                                    <div>{dayLabels[d % 7]}</div>
                                                    <div className="text-surface-300 dark:text-surface-600">{d + 1}</div>
                                                </th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {calendarGrid.rows.map((row, emp) => (
                                            <tr key={emp}>
                                                <td className="text-xs text-surface-400 font-medium p-1 text-right whitespace-nowrap">
                                                    {staffNames?.[emp] || `${emp + 1}번`}
                                                </td>
                                                {row.map((code, d) => (
                                                    <td key={d} className="p-0.5 text-center">
                                                        <span className={`inline-flex items-center justify-center w-7 h-7 rounded-lg text-[11px] font-bold ${getCodeColor(code)}`}>
                                                            {code || '-'}
                                                        </span>
                                                    </td>
                                                ))}
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                            {/* 범례 */}
                            <div className="flex flex-wrap gap-2 mt-3 pt-2 border-t border-surface-200 dark:border-surface-700">
                                {result.generatedShiftTypes?.map((st, i) => (
                                    <div key={i} className="flex items-center gap-1">
                                        <span className={`w-5 h-5 rounded text-[10px] font-bold flex items-center justify-center ${getCodeColor(st.code)}`}>{st.code}</span>
                                        <span className="text-[10px] text-surface-500">{st.name}</span>
                                    </div>
                                ))}
                                <div className="flex items-center gap-1">
                                    <span className={`w-5 h-5 rounded text-[10px] font-bold flex items-center justify-center ${getCodeColor('비')}`}>비</span>
                                    <span className="text-[10px] text-surface-500">비번</span>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* 적용/재생성 버튼 */}
                    <div className="flex gap-2">
                        <button
                            onClick={() => handleGenerate()}
                            disabled={generating}
                            className="btn-secondary flex-1"
                        >
                            🔄 다시 생성
                        </button>
                        <button
                            onClick={handleApply}
                            className="btn-primary flex-1"
                        >
                            {inline
                                ? '다음 →'
                                : validation && !validation.valid
                                    ? validation.passRate >= 100
                                        ? '⚠️ 경미한 오류 — 그래도 적용하기'
                                        : '⚠️ 오류 있음 — 그래도 적용하기'
                                    : '이 근무종류와 패턴 적용하기'
                            }
                        </button>
                    </div>
                </div>
            )}
        </div>
    );

    if (inline) {
        return content;
    }

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
            {content}
        </div>
    );
}
