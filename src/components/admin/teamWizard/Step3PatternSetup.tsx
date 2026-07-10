/**
 * Step3PatternSetup — 패턴 생성 (AI 자연어 / 사전 정의 템플릿 / 수동)
 * 모드 선택(patternMode)·저장 상태(saving)는 TeamWizard가 소유하고,
 * 템플릿 목록 로딩 상태만 이 컴포넌트가 관리한다.
 */
import { useState, useCallback, Suspense } from 'react';
import { getTemplatesByTeamSize, type PatternTemplate } from '../../../lib/patternTemplates';
import { lazyWithRetry } from '../../../lib/lazyWithRetry';
import type { GeneratedShiftType } from '../../../lib/aiPatternGenerator';

// AI 패턴 다이얼로그는 firebase/ai를 끌고 오므로 AI 모드 선택 시에만 로드
const AiPatternDialog = lazyWithRetry(() => import('../AiPatternDialog'));

/** 패턴 생성 모드 (null = 미선택) */
export type PatternMode = 'template' | 'ai' | 'manual' | null;

interface Step3PatternSetupProps {
    teamName: string;
    jobType: string;
    /** 선택된 팀원 수 */
    teamSize: number;
    /** 선택된 팀원 이름 목록 (요약 표시 + AI 프롬프트용) */
    staffNames: string[];
    /** 최종 저장 진행 중 여부 */
    saving: boolean;
    patternMode: PatternMode;
    onPatternModeChange: (mode: PatternMode) => void;
    /** 템플릿 선택 → 팀 생성 */
    onSelectTemplate: (tpl: PatternTemplate) => void;
    /** AI 생성 결과 적용 → 팀 생성 */
    onAiApply: (pattern: string[], generatedShiftTypes?: GeneratedShiftType[], fixedRows?: number[]) => void;
    /** 수동 입력: 팀 먼저 생성 후 패턴 편집 페이지로 이동 */
    onManualStart: () => void;
    /** 패턴 없이 팀 생성 */
    onSkip: () => void;
}

export default function Step3PatternSetup({
    teamName,
    jobType,
    teamSize,
    staffNames,
    saving,
    patternMode,
    onPatternModeChange,
    onSelectTemplate,
    onAiApply,
    onManualStart,
    onSkip,
}: Step3PatternSetupProps) {
    const [templates, setTemplates] = useState<PatternTemplate[]>([]);
    const [loadingTemplates, setLoadingTemplates] = useState(false);

    const loadTemplates = useCallback(async () => {
        if (teamSize === 0) return;
        setLoadingTemplates(true);
        const t = await getTemplatesByTeamSize(teamSize);
        setTemplates(t);
        setLoadingTemplates(false);
    }, [teamSize]);

    return (
        <div className="glass-card p-6 space-y-4">
            <h2 className="text-lg font-bold text-surface-900 dark:text-surface-100">
                Step 3. 패턴 생성
            </h2>
            <div className="bg-surface-50 dark:bg-surface-800 rounded-lg p-3 text-sm">
                <div className="flex gap-4 flex-wrap">
                    <span className="text-surface-600 dark:text-surface-300">
                        <strong>팀명:</strong> {teamName} &nbsp;|&nbsp;
                        <strong>직군:</strong> {jobType} &nbsp;|&nbsp;
                        <strong>팀원:</strong> {teamSize}명
                        {teamSize > 0 && ` (${staffNames.join(', ')})`}
                    </span>
                </div>
            </div>

            {/* 저장 중 오버레이 */}
            {saving && (
                <div className="flex flex-col items-center justify-center py-8 gap-3">
                    <div className="w-10 h-10 spinner" />
                    <p className="text-sm text-surface-500 dark:text-surface-400">
                        팀을 생성하고 있습니다...
                    </p>
                </div>
            )}

            {/* 모드 선택 */}
            {!patternMode && !saving && (
                <div className="grid gap-3">
                    {/* AI 자연어 생성 — 메인 */}
                    <button
                        onClick={() => onPatternModeChange('ai')}
                        className="flex items-center gap-4 p-5 rounded-xl bg-gradient-to-r from-primary-50 to-violet-50 dark:from-primary-900/30 dark:to-violet-900/30 hover:from-primary-100 hover:to-violet-100 dark:hover:from-primary-900/50 dark:hover:to-violet-900/50 transition-colors text-left border-2 border-primary-200 dark:border-primary-700"
                    >
                        <span className="text-3xl">✨</span>
                        <div>
                            <h3 className="font-semibold text-surface-900 dark:text-surface-100">AI로 자동 생성</h3>
                            <p className="text-sm text-surface-500 dark:text-surface-400">
                                원하는 조건을 자연어로 입력하면 AI가 근무종류와 패턴을 한 번에 생성
                            </p>
                            <span className="inline-block mt-1 text-xs px-2 py-0.5 rounded-full bg-primary-100 dark:bg-primary-900/40 text-primary-700 dark:text-primary-300 font-medium">
                                추천
                            </span>
                        </div>
                    </button>
                    <button
                        onClick={() => {
                            onPatternModeChange('template');
                            loadTemplates();
                        }}
                        className="flex items-center gap-4 p-4 rounded-xl bg-surface-50 dark:bg-surface-800/50 hover:bg-surface-100 dark:hover:bg-surface-800 transition-colors text-left border border-surface-200 dark:border-surface-700"
                    >
                        <span className="text-3xl">📋</span>
                        <div>
                            <h3 className="font-semibold text-surface-900 dark:text-surface-100">사전 정의 템플릿</h3>
                            <p className="text-sm text-surface-500 dark:text-surface-400">검증된 근무 패턴 중 선택</p>
                        </div>
                    </button>
                    <button
                        onClick={onManualStart}
                        disabled={saving}
                        className="flex items-center gap-4 p-4 rounded-xl bg-surface-50 dark:bg-surface-800/50 hover:bg-surface-100 dark:hover:bg-surface-800 transition-colors text-left border border-surface-200 dark:border-surface-700"
                    >
                        <span className="text-3xl">✏️</span>
                        <div>
                            <h3 className="font-semibold text-surface-900 dark:text-surface-100">수동 입력</h3>
                            <p className="text-sm text-surface-500 dark:text-surface-400">직접 패턴을 구성</p>
                        </div>
                    </button>
                </div>
            )}

            {/* 템플릿 목록 */}
            {patternMode === 'template' && !saving && (
                <div className="space-y-3">
                    <div className="flex items-center justify-between">
                        <h3 className="text-sm font-semibold text-surface-700 dark:text-surface-300">
                            {teamSize}인조 패턴 ({templates.length}개)
                        </h3>
                        <button
                            onClick={() => onPatternModeChange(null)}
                            className="btn-ghost text-xs"
                        >
                            ← 돌아가기
                        </button>
                    </div>

                    {loadingTemplates ? (
                        <div className="flex items-center justify-center py-8">
                            <div className="w-8 h-8 spinner" />
                        </div>
                    ) : templates.length === 0 ? (
                        <div className="text-center py-8">
                            <p className="text-surface-500 dark:text-surface-400">
                                {teamSize}인조에 맞는 사전 정의 패턴이 없습니다.
                            </p>
                            <p className="text-xs text-surface-400 mt-1">
                                AI 생성 또는 수동 입력을 사용해주세요.
                            </p>
                        </div>
                    ) : (
                        <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                            {templates.map(tpl => (
                                <div
                                    key={tpl.id}
                                    className="p-4 rounded-xl bg-surface-50 dark:bg-surface-800/50 border border-surface-200 dark:border-surface-700 hover:border-primary-400 dark:hover:border-primary-600 transition-colors"
                                >
                                    <div className="flex items-start justify-between mb-2">
                                        <h4 className="font-medium text-sm text-surface-900 dark:text-surface-100">
                                            {tpl.name}
                                        </h4>
                                    </div>
                                    {/* 그리드 미리보기 */}
                                    <div className="mb-2 overflow-x-auto">
                                        <div className="flex gap-0.5 text-xs">
                                            <span className="w-6 text-center text-surface-400 shrink-0" />
                                            {['일', '월', '화', '수', '목', '금', '토'].map(d => (
                                                <span key={d} className="w-6 text-center text-surface-500 shrink-0">{d}</span>
                                            ))}
                                        </div>
                                        {tpl.grid.map((row, rIdx) => (
                                            <div key={rIdx} className="flex gap-0.5">
                                                <span className="w-6 text-center text-xs text-surface-400 shrink-0">{rIdx + 1}</span>
                                                {row.map((cell, cIdx) => (
                                                    <span
                                                        key={cIdx}
                                                        className={`w-6 h-5 flex items-center justify-center rounded text-[10px] font-bold shrink-0 ${cell ? 'bg-primary-100 dark:bg-primary-900/40 text-primary-700 dark:text-primary-300'
                                                            : 'bg-surface-200 dark:bg-surface-700 text-surface-400'
                                                            }`}
                                                    >
                                                        {cell || '-'}
                                                    </span>
                                                ))}
                                            </div>
                                        ))}
                                    </div>
                                    {tpl.notes && (
                                        <p className="text-xs text-surface-400 mb-2 line-clamp-2">{tpl.notes}</p>
                                    )}
                                    <button
                                        onClick={() => onSelectTemplate(tpl)}
                                        disabled={saving}
                                        className="btn-primary text-xs w-full"
                                    >
                                        {saving ? '생성 중...' : '이 패턴 적용'}
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* AI 인라인 */}
            {patternMode === 'ai' && !saving && (
                <div className="space-y-3">
                    <div className="flex items-center justify-between">
                        <h3 className="text-sm font-semibold text-surface-700 dark:text-surface-300">
                            AI 패턴 생성
                        </h3>
                        <button
                            onClick={() => onPatternModeChange(null)}
                            className="btn-ghost text-xs"
                        >
                            ← 돌아가기
                        </button>
                    </div>
                    <Suspense fallback={<div className="flex items-center justify-center py-10"><div className="w-8 h-8 spinner" /></div>}>
                        <AiPatternDialog
                            inline
                            teamSize={teamSize}
                            staffNames={staffNames}
                            jobType={jobType}
                            shiftTypes={[]}
                            onApply={onAiApply}
                            onClose={() => onPatternModeChange(null)}
                        />
                    </Suspense>
                </div>
            )}

            {!saving && patternMode !== 'ai' && (
                <button onClick={onSkip} className="btn-ghost w-full text-sm">
                    나중에 패턴 설정하기
                </button>
            )}
        </div>
    );
}
