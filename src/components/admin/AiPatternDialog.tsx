import { useState } from 'react';
import { generateAiPatternWithFeedback, validateAiPatternDetail } from '../../lib/aiPattern';
import type { ShiftType } from '../../types';
import type { GeneratedShiftType, AiPatternSummary, AiPatternValidation } from '../../lib/aiPattern';
import PatternSummaryCard from '../common/aiPattern/PatternSummaryCard';
import PatternCalendarPreview from '../common/aiPattern/PatternCalendarPreview';
import GeneratedShiftTypeList from '../common/aiPattern/GeneratedShiftTypeList';
import ValidationPanel from '../common/aiPattern/ValidationPanel';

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
    const [validation, setValidation] = useState<AiPatternValidation | null>(null);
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
            const v = validateAiPatternDetail(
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
                        {LOADING_STEPS.map((_step, i) => (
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
                        <PatternSummaryCard summary={result.summary} />
                    ) : result.explanation ? (
                        <div className="bg-surface-50 dark:bg-surface-800 rounded-lg p-4 text-sm text-surface-700 dark:text-surface-300">
                            {result.explanation}
                        </div>
                    ) : null}

                    {/* 검증 결과 */}
                    {validation && <ValidationPanel validation={validation} />}

                    {/* 생성된 근무종류 */}
                    {result.generatedShiftTypes && result.generatedShiftTypes.length > 0 && (
                        <GeneratedShiftTypeList shiftTypes={result.generatedShiftTypes} />
                    )}

                    {/* 달력형 패턴 미리보기 */}
                    <PatternCalendarPreview
                        pattern={result.pattern}
                        teamSize={teamSize}
                        staffNames={staffNames}
                        shiftTypes={result.generatedShiftTypes}
                    />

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
