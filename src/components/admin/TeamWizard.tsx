/**
 * TeamWizard.tsx — 팀 생성 마법사 (3단계)
 *
 * Step 1: 팀 정보 입력 (이름, 직군)
 * Step 2: 직원 배정 (미배정 직원 선택)
 * Step 3: 패턴 생성 (AI 자연어 / 사전 정의 템플릿 / 수동)
 *
 * 모든 데이터는 마지막 단계에서 한 번에 Firestore에 저장된다.
 * 완료 후 근무표 페이지로 이동하여 주기 단위 근무표 생성을 안내한다.
 */
import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import useTeams from '../../hooks/useTeams';
import {
    subscribeEmployees,
    assignEmployeesToTeam,
    createEmployee,
    getOrganizationMembers,
} from '../../lib/firestore';
import { createShiftType } from '../../lib/firestore/shiftTypes';
import { createPattern } from '../../lib/firestore/patterns';
import { getTemplatesByTeamSize, type PatternTemplate } from '../../lib/patternTemplates';
import AiPatternDialog from './AiPatternDialog';
import type { Employee } from '../../types';
import type { GeneratedShiftType } from '../../lib/aiPatternGenerator';


// ========================
// 직군 옵션 (constants에서 가져와야 하지만 직접 정의)
// ========================
import { JOB_TYPE_OPTIONS } from '../../lib/constants';

// ========================
// 스텝 정의 (3단계)
// ========================
const STEPS = [
    { label: '팀 정보', icon: '🏢' },
    { label: '직원 배정', icon: '👥' },
    { label: '패턴 생성', icon: '📋' },
];

export default function TeamWizard() {
    const navigate = useNavigate();
    const { userData } = useAuth();
    const { showToast } = useToast();
    const { addTeam, teams } = useTeams();
    const orgId = userData?.organizationId;

    // 현재 스텝
    const [step, setStep] = useState(0);

    // Step 1: 팀 정보 (state only — DB 접근 없음)
    const [teamName, setTeamName] = useState('');
    const [jobType, setJobType] = useState<string>(JOB_TYPE_OPTIONS[0]);

    // Step 2: 직원 배정 (state only — DB 접근 없음)
    const [allEmployees, setAllEmployees] = useState<Employee[]>([]);
    const [selectedEmpIds, setSelectedEmpIds] = useState<Set<string>>(new Set());

    // Step 3: 패턴
    const [patternMode, setPatternMode] = useState<'template' | 'ai' | 'manual' | null>(null);
    const [templates, setTemplates] = useState<PatternTemplate[]>([]);
    const [loadingTemplates, setLoadingTemplates] = useState(false);

    // 최종 생성 진행 상태
    const [saving, setSaving] = useState(false);

    // members (users 컬렉션)
    const [members, setMembers] = useState<any[]>([]);

    // 직원 목록 구독
    useEffect(() => {
        if (!orgId) return;
        const unsub = subscribeEmployees(orgId, (data) => {
            setAllEmployees(data);
        });
        return unsub;
    }, [orgId]);

    // members (users 컬렉션) 조회
    useEffect(() => {
        if (!orgId) return;
        getOrganizationMembers(orgId).then(setMembers).catch(() => setMembers([]));
    }, [orgId]);

    // employees + members 통합 목록 (EmployeeManager와 동일한 패턴)
    const unifiedList = useMemo(() => {
        const result: { id: string; name: string; email: string; teamId: string; employeeId: string | null; isUserOnly: boolean }[] = [];
        const remaining = new Map(
            members
                .filter(m => m.role !== 'superAdmin')
                .map(m => [m.email?.toLowerCase(), m])
        );

        // 1) employees 기준
        allEmployees.forEach(emp => {
            const matched = emp.email ? remaining.get(emp.email.toLowerCase()) : null;
            result.push({
                id: emp.id,
                name: emp.name || matched?.name || '(이름 없음)',
                email: emp.email || matched?.email || '',
                teamId: emp.teamId || '',
                employeeId: emp.id,
                isUserOnly: false,
            });
            if (matched) remaining.delete(matched.email?.toLowerCase());
        });

        // 2) 남은 가입 계정 (employees 미등록)
        remaining.forEach(m => {
            result.push({
                id: m.id,
                name: m.name || '(이름 없음)',
                email: m.email || '',
                teamId: '',
                employeeId: null,
                isUserOnly: true,
            });
        });

        return result;
    }, [allEmployees, members]);

    // 미배정 직원만 필터 (teamId가 없거나 존재하지 않는 팀이면 미배정)
    const validTeamIds = new Set(teams.map(t => t.id));
    const unassignedEmployees = unifiedList.filter(e => !e.teamId || !validTeamIds.has(e.teamId));
    const teamSize = selectedEmpIds.size;

    // ========================
    // Step 1: 다음 (DB 접근 없음 — state만 업데이트)
    // ========================
    const handleNextFromStep1 = () => {
        if (!teamName.trim()) return;
        // 중복 이름 체크 (로컬 teams 배열로)
        const duplicate = teams.find(t => t.name.trim().toLowerCase() === teamName.trim().toLowerCase());
        if (duplicate) {
            showToast(`'${teamName.trim()}' 팀이 이미 존재합니다.`, 'error');
            return;
        }
        setStep(1);
    };

    // ========================
    // Step 2: 직원 선택/해제 (state only)
    // ========================
    const toggleEmployee = (empId: string) => {
        setSelectedEmpIds(prev => {
            const next = new Set(prev);
            if (next.has(empId)) next.delete(empId);
            else next.add(empId);
            return next;
        });
    };

    const handleNextFromStep2 = () => {
        setStep(2);
    };

    // ========================
    // 최종 팀 생성 (Firestore에 한 번에 저장)
    // ========================
    const finalizeTeam = useCallback(async (options?: {
        pattern?: string[];
        generatedShiftTypes?: GeneratedShiftType[];
        fixedRows?: number[];
        templatePattern?: string[];
        redirectToPatterns?: boolean;
    }) => {
        if (!orgId) return;
        setSaving(true);
        try {
            // 1) 팀 생성
            const teamId = await addTeam(teamName.trim(), jobType);
            if (!teamId) {
                setSaving(false);
                return;
            }

            // 2) 직원 배정 (선택된 직원이 있을 때)
            if (selectedEmpIds.size > 0) {
                const empIdsToAssign: string[] = [];
                for (const id of selectedEmpIds) {
                    const item = unifiedList.find(u => u.id === id);
                    if (item?.isUserOnly) {
                        const newEmpId = await createEmployee(orgId, {
                            name: item.name,
                            email: item.email,
                            teamId: '',
                            active: true,
                            sortOrder: allEmployees.length + empIdsToAssign.length,
                        });
                        empIdsToAssign.push(newEmpId);
                    } else if (item?.employeeId) {
                        empIdsToAssign.push(item.employeeId);
                    }
                }
                await assignEmployeesToTeam(orgId, empIdsToAssign, teamId);
            }

            // 3) AI 생성 근무종류 저장
            if (options?.generatedShiftTypes && options.generatedShiftTypes.length > 0) {
                for (let i = 0; i < options.generatedShiftTypes.length; i++) {
                    const st = options.generatedShiftTypes[i];
                    // 실근로시간 계산
                    const [sh, sm] = st.startTime.split(':').map(Number);
                    const [eh, em] = st.endTime.split(':').map(Number);
                    let totalMinutes = (eh * 60 + em) - (sh * 60 + sm);
                    if (totalMinutes <= 0) totalMinutes += 24 * 60; // 익일 넘김
                    const actualWorkHours = (totalMinutes / 60) - st.breakHours;

                    await createShiftType(orgId, teamId, {
                        code: st.code,
                        name: st.name,
                        startTime: st.startTime,
                        endTime: st.endTime,
                        breakHours: st.breakHours,
                        nightHours: st.nightHours,
                        actualWorkHours: Math.round(actualWorkHours * 10) / 10,
                        group: st.nightHours > 0 ? '야간포함' : '주간에만',
                        sortOrder: i,
                    });
                }
            }

            // 4) 패턴 저장
            if (options?.pattern) {
                await createPattern(orgId, teamId, {
                    teamId,
                    type: 'common',
                    data: options.pattern,
                    startDate: new Date().toISOString().slice(0, 10),
                    ...(options.fixedRows ? { fixedRows: options.fixedRows } : {}),
                });
            } else if (options?.templatePattern) {
                await createPattern(orgId, teamId, {
                    teamId,
                    type: 'common',
                    data: options.templatePattern,
                    startDate: new Date().toISOString().slice(0, 10),
                });
            }

            if (options?.redirectToPatterns) {
                // 수동 입력: 패턴 편집 페이지로 바로 이동
                navigate(`/admin/teams/${teamId}/patterns`);
                return;
            }
            // 완료: 근무표 페이지로 이동 (주기 단위 생성 다이얼로그 자동 오픈)
            showToast('팀이 생성되었습니다!', 'success');
            navigate(`/admin/teams/${teamId}/roster?openCycleGen=true`);
        } catch (err) {
            console.error('팀 생성 실패:', err);
            showToast('팀 생성에 실패했습니다.', 'error');
        } finally {
            setSaving(false);
        }
    }, [orgId, teamName, jobType, selectedEmpIds, unifiedList, allEmployees, addTeam, showToast, navigate]);



    // ========================
    // Step 3: 패턴 관련
    // ========================
    const loadTemplates = useCallback(async () => {
        if (teamSize === 0) return;
        setLoadingTemplates(true);
        const t = await getTemplatesByTeamSize(teamSize);
        setTemplates(t);
        setLoadingTemplates(false);
    }, [teamSize]);

    const handleSelectTemplate = async (tpl: PatternTemplate) => {
        const flat = tpl.grid.flat().map(c => c || '비');
        await finalizeTeam({ templatePattern: flat });
    };

    const handleAiApply = async (pattern: string[], generatedShiftTypes?: GeneratedShiftType[], fixedRows?: number[]) => {
        await finalizeTeam({ pattern, generatedShiftTypes, fixedRows });
    };

    const handleSkipPattern = () => {
        finalizeTeam();
    };

    // ========================
    // 렌더링
    // ========================
    return (
        <div className="max-w-3xl mx-auto space-y-6">
            {/* 헤더 */}
            <div className="flex items-center gap-3">
                <button
                    onClick={() => navigate('/admin/teams')}
                    className="btn-icon text-surface-400 hover:text-surface-600"
                >
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
                    </svg>
                </button>
                <h1 className="text-2xl font-bold text-surface-900 dark:text-surface-100">
                    팀 생성 마법사
                </h1>
            </div>

            {/* 스텝 인디케이터 */}
            <div className="flex items-center">
                {STEPS.map((s, i) => (
                    <div key={i} className="flex items-center" style={{ flex: i < STEPS.length - 1 ? 1 : undefined }}>
                        <div className="flex flex-col items-center gap-1.5 shrink-0">
                            <div className={`w-10 h-10 rounded-full flex items-center justify-center text-lg transition-colors ${i < step ? 'bg-emerald-500 text-white' :
                                i === step ? 'bg-primary-500 text-white' :
                                    'bg-surface-200 dark:bg-surface-700 text-surface-400'
                                }`}>
                                {i < step ? '✓' : s.icon}
                            </div>
                            <span className={`text-xs font-medium whitespace-nowrap ${i <= step ? 'text-surface-900 dark:text-surface-100' : 'text-surface-400'
                                }`}>
                                {s.label}
                            </span>
                        </div>
                        {i < STEPS.length - 1 && (
                            <div className={`flex-1 h-0.5 mx-3 self-start mt-5 ${i < step ? 'bg-emerald-400' : 'bg-surface-200 dark:bg-surface-700'
                                }`} />
                        )}
                    </div>
                ))}
            </div>

            {/* ======================== */}
            {/* Step 1: 팀 정보 */}
            {/* ======================== */}
            {step === 0 && (
                <div className="glass-card p-6 space-y-4">
                    <h2 className="text-lg font-bold text-surface-900 dark:text-surface-100">
                        Step 1. 팀 정보 입력
                    </h2>
                    <div>
                        <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-1">
                            팀 이름
                        </label>
                        <input
                            type="text"
                            value={teamName}
                            onChange={e => setTeamName(e.target.value)}
                            className="input-field"
                            placeholder="예: 1팀, 생활지원팀"
                            autoFocus
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-1">
                            직군
                        </label>
                        <select
                            value={jobType}
                            onChange={e => setJobType(e.target.value)}
                            className="input-field"
                        >
                            {JOB_TYPE_OPTIONS.map(opt => (
                                <option key={opt} value={opt}>{opt}</option>
                            ))}
                        </select>
                    </div>
                    <button
                        onClick={handleNextFromStep1}
                        disabled={!teamName.trim()}
                        className="btn-primary w-full"
                    >
                        다음 →
                    </button>
                </div>
            )}

            {/* ======================== */}
            {/* Step 2: 직원 배정 */}
            {/* ======================== */}
            {step === 1 && (
                <div className="glass-card p-6 space-y-4">
                    <h2 className="text-lg font-bold text-surface-900 dark:text-surface-100">
                        Step 2. 직원 배정
                    </h2>
                    <p className="text-sm text-surface-500 dark:text-surface-400">
                        미배정 직원 중 이 팀에 배정할 직원을 선택하세요.
                        {selectedEmpIds.size > 0 && (
                            <span className="ml-2 text-emerald-600 dark:text-emerald-400 font-medium">
                                {selectedEmpIds.size}명 선택됨
                            </span>
                        )}
                    </p>

                    {unassignedEmployees.length === 0 ? (
                        <div className="text-center py-8">
                            <div className="text-4xl mb-3">👤</div>
                            <p className="text-surface-500 dark:text-surface-400 mb-3">
                                미배정 직원이 없습니다.
                            </p>
                            <p className="text-xs text-surface-400">
                                먼저 직원 관리에서 직원을 등록해주세요.
                            </p>
                        </div>
                    ) : (
                        <>
                            {/* 미배정 직원 선택 — 칩 형태 */}
                            <div>
                                <div className="flex items-center justify-between mb-2">
                                    <span className="text-xs text-surface-500 dark:text-surface-400">
                                        클릭하여 선택 ({selectedEmpIds.size}/{unassignedEmployees.length})
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            if (selectedEmpIds.size === unassignedEmployees.length) {
                                                setSelectedEmpIds(new Set());
                                            } else {
                                                setSelectedEmpIds(new Set(unassignedEmployees.map(e => e.id)));
                                            }
                                        }}
                                        className="text-xs text-primary-600 dark:text-primary-400 hover:underline"
                                    >
                                        {selectedEmpIds.size === unassignedEmployees.length ? '전체 해제' : '전체 선택'}
                                    </button>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    {unassignedEmployees.map(emp => (
                                        <button
                                            key={emp.id}
                                            type="button"
                                            onClick={() => toggleEmployee(emp.id)}
                                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium transition-all ${selectedEmpIds.has(emp.id)
                                                ? 'bg-primary-500 text-white shadow-sm scale-105'
                                                : 'bg-surface-100 dark:bg-surface-700 text-surface-700 dark:text-surface-300 hover:bg-surface-200 dark:hover:bg-surface-600'
                                                }`}
                                        >
                                            <svg className={`w-3.5 h-3.5 shrink-0 ${selectedEmpIds.has(emp.id) ? '' : 'invisible'}`} fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
                                                <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
                                            </svg>
                                            {emp.name}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </>
                    )}

                    <button
                        onClick={handleNextFromStep2}
                        disabled={selectedEmpIds.size === 0}
                        className="btn-primary w-full"
                    >
                        {selectedEmpIds.size}명 배정 → 다음
                    </button>
                </div>
            )}

            {/* ======================== */}
            {/* Step 3: 패턴 생성 */}
            {/* ======================== */}
            {step === 2 && (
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
                                {teamSize > 0 && ` (${Array.from(selectedEmpIds).map(id => {
                                    const emp = unifiedList.find(e => e.id === id);
                                    return emp ? emp.name : '(이름 없음)';
                                }).join(', ')})`}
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
                                onClick={() => setPatternMode('ai')}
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
                                    setPatternMode('template');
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
                                onClick={() => {
                                    // 수동 입력: 팀 먼저 생성 후 패턴 편집 페이지로 이동
                                    finalizeTeam({ redirectToPatterns: true });
                                }}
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
                                    onClick={() => setPatternMode(null)}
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
                                                onClick={() => handleSelectTemplate(tpl)}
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
                                    onClick={() => setPatternMode(null)}
                                    className="btn-ghost text-xs"
                                >
                                    ← 돌아가기
                                </button>
                            </div>
                            <AiPatternDialog
                                inline
                                teamSize={teamSize}
                                staffNames={Array.from(selectedEmpIds).map(id => {
                                    const emp = unifiedList.find(e => e.id === id);
                                    return emp ? emp.name : '(이름 없음)';
                                })}
                                jobType={jobType}
                                shiftTypes={[]}
                                onApply={handleAiApply}
                                onClose={() => setPatternMode(null)}
                            />
                        </div>
                    )}

                    {!saving && patternMode !== 'ai' && (
                        <button onClick={handleSkipPattern} className="btn-ghost w-full text-sm">
                            나중에 패턴 설정하기
                        </button>
                    )}
                </div>
            )}

        </div>
    );
}

