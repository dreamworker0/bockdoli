/**
 * TeamWizard.tsx — 팀 생성 마법사 (3단계)
 *
 * Step 1: 팀 정보 입력 (이름, 직군)
 * Step 2: 직원 배정 (미배정 직원 선택)
 * Step 3: 패턴 생성 (AI 자연어 / 사전 정의 템플릿 / 수동)
 *
 * 모든 데이터는 마지막 단계에서 한 번에 Firestore에 저장된다.
 * 완료 후 근무표 페이지로 이동하여 주기 단위 근무표 생성을 안내한다.
 *
 * 크로스 스텝 state(step, teamName, jobType, selectedEmpIds, patternMode, saving)는
 * 이 컴포넌트가 소유하고, 각 스텝 UI는 teamWizard/ 하위 컴포넌트가 담당한다.
 */
import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import useTeams from '../../hooks/useTeams';
import useUnifiedMembers, { type OrgMember } from '../../hooks/useUnifiedMembers';
import {
    subscribeEmployees,
    assignEmployeesToTeam,
    createEmployee,
    getOrganizationMembers,
} from '../../lib/firestore';
import { createShiftType } from '../../lib/firestore/shiftTypes';
import { createPattern } from '../../lib/firestore/patterns';
import type { PatternTemplate } from '../../lib/patternTemplates';
import type { Employee } from '../../types';
import type { GeneratedShiftType } from '../../lib/aiPatternGenerator';
import { JOB_TYPE_OPTIONS } from '../../lib/constants';
import StepIndicator from './teamWizard/StepIndicator';
import Step1TeamInfo from './teamWizard/Step1TeamInfo';
import Step2AssignEmployees from './teamWizard/Step2AssignEmployees';
import Step3PatternSetup, { type PatternMode } from './teamWizard/Step3PatternSetup';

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

    // Step 3: 패턴 모드
    const [patternMode, setPatternMode] = useState<PatternMode>(null);

    // 최종 생성 진행 상태
    const [saving, setSaving] = useState(false);

    // members (users 컬렉션)
    const [members, setMembers] = useState<OrgMember[]>([]);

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

    // employees + members 통합 목록 (슈퍼관리자 제외)
    const unifiedList = useUnifiedMembers(allEmployees, members, { excludeSuperAdmin: true });

    // 미배정 직원만 필터 (teamId가 없거나 존재하지 않는 팀이면 미배정)
    const validTeamIds = new Set(teams.map(t => t.id));
    const unassignedEmployees = unifiedList.filter(e => !e.teamId || !validTeamIds.has(e.teamId));
    const teamSize = selectedEmpIds.size;

    // 선택된 팀원 이름 목록 (Step 3 요약 + AI 프롬프트용)
    const staffNames = Array.from(selectedEmpIds).map(id => {
        const emp = unifiedList.find(e => e.id === id);
        return emp ? emp.name : '(이름 없음)';
    });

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
    const handleSelectTemplate = async (tpl: PatternTemplate) => {
        const flat = tpl.grid.flat().map(c => c || '비');
        await finalizeTeam({ templatePattern: flat });
    };

    const handleAiApply = async (pattern: string[], generatedShiftTypes?: GeneratedShiftType[], fixedRows?: number[]) => {
        await finalizeTeam({ pattern, generatedShiftTypes, fixedRows });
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
            <StepIndicator step={step} />

            {/* Step 1: 팀 정보 */}
            {step === 0 && (
                <Step1TeamInfo
                    teamName={teamName}
                    jobType={jobType}
                    onTeamNameChange={setTeamName}
                    onJobTypeChange={setJobType}
                    onNext={handleNextFromStep1}
                />
            )}

            {/* Step 2: 직원 배정 */}
            {step === 1 && (
                <Step2AssignEmployees
                    unassignedEmployees={unassignedEmployees}
                    selectedEmpIds={selectedEmpIds}
                    onToggle={toggleEmployee}
                    onSetSelected={setSelectedEmpIds}
                    onNext={() => setStep(2)}
                />
            )}

            {/* Step 3: 패턴 생성 */}
            {step === 2 && (
                <Step3PatternSetup
                    teamName={teamName}
                    jobType={jobType}
                    teamSize={teamSize}
                    staffNames={staffNames}
                    saving={saving}
                    patternMode={patternMode}
                    onPatternModeChange={setPatternMode}
                    onSelectTemplate={handleSelectTemplate}
                    onAiApply={handleAiApply}
                    onManualStart={() => finalizeTeam({ redirectToPatterns: true })}
                    onSkip={() => finalizeTeam()}
                />
            )}
        </div>
    );
}
