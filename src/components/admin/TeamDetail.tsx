/**
 * TeamDetail.tsx
 * 팀 상세 정보 페이지 — 팀 기본 정보, 배정 직원, 근무종류, 패턴 한눈에 보기
 */
import { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import useTeams from '../../hooks/useTeams';
import useShiftTypes from '../../hooks/useShiftTypes';
import usePatterns from '../../hooks/usePatterns';
import { subscribeEmployees } from '../../lib/firestore';
import { analyzePatternCycle } from '../../lib/patternCycleAnalysis';
import { CODE_OFF, CODE_PAID_LEAVE } from '../../lib/constants';
import type { Employee, Team, ShiftType, TeamHolidayAdjust, HolidayAdjustMode, HolidayAdjustRule } from '../../types';

export default function TeamDetail() {
    const { teamId } = useParams<{ teamId: string }>();
    const navigate = useNavigate();
    const { userData } = useAuth();
    const orgId = userData?.organizationId;
    const { teams, editTeam } = useTeams();
    const { shiftTypes } = useShiftTypes(orgId, teamId);
    const { patterns } = usePatterns(orgId, teamId);
    const [employees, setEmployees] = useState<Employee[]>([]);

    const team = teams.find(t => t.id === teamId);

    useEffect(() => {
        if (!orgId) return;
        const unsub = subscribeEmployees(orgId, (emps) => {
            setEmployees(emps.filter(e => e.teamId === teamId));
        });
        return unsub;
    }, [orgId, teamId]);


    // 공통형 패턴
    const commonPattern = patterns.find(p => p.type === 'common');

    // 요일 레이블
    const dayLabels = ['일', '월', '화', '수', '목', '금', '토'];

    // 근무코드 색상
    const getCodeColor = (code: string) => {
        if (!code || code === '비') return 'bg-surface-200 dark:bg-surface-700 text-surface-400';
        if (code === '휴') return 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300';
        const st = shiftTypes.find(s => s.code === code);
        if (st && st.nightHours > 0) return 'bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300';
        return 'bg-primary-100 dark:bg-primary-900/40 text-primary-700 dark:text-primary-300';
    };

    // 패턴 그리드 계산 (훅 순서 유지를 위해 early return 앞에 배치)
    const patternGrid = useMemo(() => {
        if (!commonPattern) return null;
        const data = commonPattern.data as string[];
        if (!data || !Array.isArray(data) || data.length === 0 || employees.length === 0) return null;
        const cycleDays = data.length / employees.length;
        if (cycleDays <= 0 || !Number.isInteger(cycleDays)) return null;
        const rows: { employee: Employee; codes: string[] }[] = [];
        for (let i = 0; i < employees.length; i++) {
            rows.push({
                employee: employees[i],
                codes: data.slice(i * cycleDays, (i + 1) * cycleDays),
            });
        }
        return { rows, cycleDays };
    }, [commonPattern, employees]);

    // 주기 분석
    const cycleInfo = useMemo(() => {
        if (!commonPattern || employees.length === 0 || shiftTypes.length === 0) return null;
        return analyzePatternCycle(commonPattern, employees, shiftTypes);
    }, [commonPattern, employees, shiftTypes]);

    if (!team) {
        return (
            <div className="flex items-center justify-center py-20">
                <div className="w-8 h-8 spinner" />
            </div>
        );
    }

    return (
        <div className="space-y-6">
            {/* 헤더 */}
            <div className="flex items-center gap-3">
                <button onClick={() => navigate('/admin/teams')} className="btn-icon" aria-label="뒤로 가기">
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
                    </svg>
                </button>
                <div>
                    <h1 className="text-2xl font-bold text-surface-900 dark:text-surface-100">{team.name}</h1>
                    <p className="text-sm text-surface-500 dark:text-surface-400">{team.jobType}</p>
                </div>
            </div>

            {/* 요약 카드 */}
            <div className="grid grid-cols-3 gap-4">
                <div className="glass-card p-4 text-center">
                    <div className="text-2xl font-bold text-primary-600 dark:text-primary-400">{employees.length}</div>
                    <div className="text-xs text-surface-500 dark:text-surface-400 mt-1">배정 직원</div>
                </div>
                <div className="glass-card p-4 text-center">
                    <div className="text-2xl font-bold text-amber-600 dark:text-amber-400">{shiftTypes.length}</div>
                    <div className="text-xs text-surface-500 dark:text-surface-400 mt-1">근무종류</div>
                </div>
                <div className="glass-card p-4 text-center">
                    <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">{patterns.length}</div>
                    <div className="text-xs text-surface-500 dark:text-surface-400 mt-1">패턴</div>
                </div>
            </div>

            {/* 배정 직원 */}
            <div className="glass-card p-5">
                <div className="flex items-center justify-between mb-3">
                    <h2 className="font-semibold text-surface-800 dark:text-surface-200">👥 배정 직원</h2>
                </div>
                {employees.length === 0 ? (
                    <p className="text-sm text-surface-400">배정된 직원이 없습니다.</p>
                ) : (
                    <div className="flex flex-wrap gap-2">
                        {employees.map(emp => (
                            <span
                                key={emp.id}
                                className="inline-flex items-center px-3 py-1.5 rounded-full text-sm bg-surface-100 dark:bg-surface-800 text-surface-700 dark:text-surface-300"
                            >
                                {emp.name}
                            </span>
                        ))}
                    </div>
                )}
            </div>

            {/* 근무종류 */}
            <div className="glass-card p-5">
                <div className="flex items-center justify-between mb-3">
                    <h2 className="font-semibold text-surface-800 dark:text-surface-200">📋 근무종류</h2>
                    <button
                        onClick={() => navigate(`/admin/teams/${teamId}/shift-types`)}
                        className="text-xs text-primary-600 dark:text-primary-400 hover:underline"
                    >
                        편집 →
                    </button>
                </div>
                {shiftTypes.length === 0 ? (
                    <p className="text-sm text-surface-400">등록된 근무종류가 없습니다.</p>
                ) : (
                    <div className="grid gap-2">
                        {shiftTypes.map(st => (
                            <div key={st.id} className="flex items-center justify-between text-sm bg-surface-50 dark:bg-surface-800 rounded-lg p-3">
                                <div className="flex items-center gap-2">
                                    <span className={`w-8 h-8 rounded-lg text-xs font-bold flex items-center justify-center ${getCodeColor(st.code)}`}>
                                        {st.code}
                                    </span>
                                    <span className="text-surface-700 dark:text-surface-300">{st.name}</span>
                                </div>
                                <div className="text-xs text-surface-400">
                                    {st.startTime}~{st.endTime} · 실근로 {st.actualWorkHours}h
                                    {st.nightHours > 0 && ` · 야간 ${st.nightHours}h`}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* 패턴 미리보기 */}
            <div className="glass-card p-5">
                <div className="flex items-center justify-between mb-3">
                    <h2 className="font-semibold text-surface-800 dark:text-surface-200">📅 근무 패턴</h2>
                    <button
                        onClick={() => navigate(`/admin/teams/${teamId}/patterns`)}
                        className="text-xs text-primary-600 dark:text-primary-400 hover:underline"
                    >
                        편집 →
                    </button>
                </div>
                {!patternGrid ? (
                    <p className="text-sm text-surface-400">등록된 패턴이 없습니다.</p>
                ) : (
                    <>
                        <p className="text-xs text-surface-400 mb-3">
                            {patternGrid.cycleDays}일 주기 패턴
                            {cycleInfo && (
                                <>
                                    {' · '}완전 주기 {cycleInfo.cycleLengthDays}일
                                    {cycleInfo.isUniform && ` · 주 ${cycleInfo.weeklyAvgHours}h`}
                                    {' '}
                                    <span className={`inline-flex px-1.5 py-0.5 rounded text-[10px] font-bold ${cycleInfo.isUniform
                                        ? 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300'
                                        : 'bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300'
                                        }`}>
                                        {cycleInfo.isUniform ? '균질' : '불균질'}
                                    </span>
                                </>
                            )}
                        </p>
                        <div className="overflow-x-auto">
                            <table className="w-full border-collapse">
                                <thead>
                                    <tr>
                                        <th className="text-xs text-surface-400 font-medium p-1 w-20 text-left">직원</th>
                                        {Array.from({ length: patternGrid.cycleDays }, (_, d) => (
                                            <th key={d} className="text-[10px] text-surface-400 font-medium p-0.5 text-center min-w-[28px]">
                                                <div>{dayLabels[d % 7]}</div>
                                                <div className="text-surface-300 dark:text-surface-600">{d + 1}</div>
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody>
                                    {patternGrid.rows.map((row, i) => (
                                        <tr key={i}>
                                            <td className="text-xs text-surface-600 dark:text-surface-400 font-medium p-1 whitespace-nowrap">
                                                {row.employee.name}
                                            </td>
                                            {row.codes.map((code, d) => (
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
                            {shiftTypes.filter(s => !['비', '휴'].includes(s.code)).map(st => (
                                <div key={st.id} className="flex items-center gap-1">
                                    <span className={`w-5 h-5 rounded-sm text-[10px] font-bold flex items-center justify-center ${getCodeColor(st.code)}`}>{st.code}</span>
                                    <span className="text-[10px] text-surface-500">{st.name}</span>
                                </div>
                            ))}
                        </div>
                    </>
                )}
            </div>

            {/* 공휴일 자동조정 */}
            <HolidayAdjustCard
                key={team.id}
                team={team}
                shiftTypes={shiftTypes}
                onSave={(value) => editTeam(team.id, { holidayAdjust: value })}
            />

            {/* 빠른 이동 */}
            <div className="glass-card p-5">
                <h2 className="font-semibold text-surface-800 dark:text-surface-200 mb-3">🔗 빠른 이동</h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    <button
                        onClick={() => navigate(`/admin/teams/${teamId}/shift-types`)}
                        className="flex flex-col items-center gap-2 p-3 rounded-xl bg-surface-50 dark:bg-surface-800 hover:bg-surface-100 dark:hover:bg-surface-700 transition-colors"
                    >
                        <span className="text-2xl">📋</span>
                        <span className="text-xs text-surface-600 dark:text-surface-400">근무종류</span>
                    </button>
                    <button
                        onClick={() => navigate(`/admin/teams/${teamId}/patterns`)}
                        className="flex flex-col items-center gap-2 p-3 rounded-xl bg-surface-50 dark:bg-surface-800 hover:bg-surface-100 dark:hover:bg-surface-700 transition-colors"
                    >
                        <span className="text-2xl">🔄</span>
                        <span className="text-xs text-surface-600 dark:text-surface-400">패턴 편집</span>
                    </button>
                    <button
                        onClick={() => navigate(`/admin/teams/${teamId}/roster`)}
                        className="flex flex-col items-center gap-2 p-3 rounded-xl bg-surface-50 dark:bg-surface-800 hover:bg-surface-100 dark:hover:bg-surface-700 transition-colors"
                    >
                        <span className="text-2xl">📆</span>
                        <span className="text-xs text-surface-600 dark:text-surface-400">근무 배정</span>
                    </button>
                </div>
            </div>
        </div>
    );
}

// ===== 공휴일 자동조정 설정 카드 =====
const OFFSET_OPTIONS: { value: -1 | 0 | 1; label: string }[] = [
    { value: -1, label: '전일' },
    { value: 0, label: '당일' },
    { value: 1, label: '익일' },
];

const MODE_OPTIONS: { value: HolidayAdjustMode; label: string; desc: string }[] = [
    { value: 'default', label: '기본', desc: '당일 주간 근무 → 유급휴가(휴)' },
    { value: 'custom', label: '사용자 정의', desc: '전일·당일·익일 규칙 직접 설정' },
    { value: 'off', label: '끄기', desc: '공휴일에 조정하지 않음' },
];

function HolidayAdjustCard({ team, shiftTypes, onSave }: {
    team: Team;
    shiftTypes: ShiftType[];
    onSave: (value: TeamHolidayAdjust) => Promise<void>;
}) {
    const saved: TeamHolidayAdjust = team.holidayAdjust ?? { mode: 'default', rules: [] };
    const [mode, setMode] = useState<HolidayAdjustMode>(saved.mode);
    const [rules, setRules] = useState<HolidayAdjustRule[]>(saved.rules ?? []);
    const [saving, setSaving] = useState(false);

    // 규칙 원본 코드 후보 (비번·유급휴가 제외 — 조정 대상은 실근무만)
    const workCodes = shiftTypes
        .filter(st => st.code !== CODE_OFF && st.code !== CODE_PAID_LEAVE)
        .map(st => st.code);
    // 대체 코드 후보 (근무종류 + 휴/비)
    const replacementCodes = [...new Set([...shiftTypes.map(st => st.code), CODE_PAID_LEAVE, CODE_OFF])];

    const isDirty = mode !== saved.mode
        || (mode === 'custom' && JSON.stringify(rules) !== JSON.stringify(saved.rules ?? []));

    const handleAddRule = () => {
        setRules(prev => [...prev, {
            dayOffset: 0,
            originalCode: workCodes[0] ?? '',
            replacementCode: CODE_PAID_LEAVE,
            keepMin: 0,
        }]);
    };

    const handleRuleChange = (idx: number, patch: Partial<HolidayAdjustRule>) => {
        setRules(prev => prev.map((r, i) => {
            if (i !== idx) return r;
            const next = { ...r, ...patch };
            // 원본 변경으로 대체 코드와 같아지면 대체 코드를 자동 보정 (그대로 두면 저장 시 규칙이 조용히 탈락)
            if (next.originalCode === next.replacementCode) {
                next.replacementCode = replacementCodes.find(c => c !== next.originalCode) ?? '';
            }
            return next;
        }));
    };

    const handleRemoveRule = (idx: number) => {
        setRules(prev => prev.filter((_, i) => i !== idx));
    };

    const handleSave = async () => {
        // 미완성·자기 자신 대체 규칙 제외 + 중복(같은 시점·원본코드) 제거 — 엔진도 첫 매칭만 적용
        const seen = new Set<string>();
        const validRules = rules.filter(r => {
            if (!r.originalCode || !r.replacementCode || r.originalCode === r.replacementCode) return false;
            const key = `${r.dayOffset}:${r.originalCode}`;
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
        }).map(r => ({ ...r, keepMin: Math.max(0, Number(r.keepMin) || 0) })); // Firestore에 undefined 금지 — 숫자로 정규화
        setSaving(true);
        try {
            await onSave({ mode, rules: mode === 'custom' ? validRules : [] });
            if (mode === 'custom') setRules(validRules);
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="glass-card p-5">
            <div className="flex items-center justify-between mb-1">
                <h2 className="font-semibold text-surface-800 dark:text-surface-200">🎌 공휴일 자동조정</h2>
                {isDirty && (
                    <button onClick={handleSave} disabled={saving} className="btn-primary btn-sm">
                        {saving ? <div className="w-4 h-4 spinner" /> : '저장'}
                    </button>
                )}
            </div>
            <p className="text-xs text-surface-400 mb-3">
                근무표 자동 생성 시 공휴일 전후 근무를 조정합니다. 이미 저장된 근무표에는 적용되지 않습니다.
            </p>

            {/* 모드 선택 */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mb-3">
                {MODE_OPTIONS.map(opt => (
                    <button
                        key={opt.value}
                        onClick={() => setMode(opt.value)}
                        className={`p-3 rounded-xl border text-left transition-colors ${mode === opt.value
                            ? 'border-primary-400 dark:border-primary-500 bg-primary-50 dark:bg-primary-900/20'
                            : 'border-surface-200 dark:border-surface-700 bg-surface-50 dark:bg-surface-800 hover:bg-surface-100 dark:hover:bg-surface-700'
                            }`}
                    >
                        <div className={`text-sm font-semibold ${mode === opt.value
                            ? 'text-primary-700 dark:text-primary-300'
                            : 'text-surface-700 dark:text-surface-300'
                            }`}>
                            {opt.label}
                        </div>
                        <div className="text-[11px] text-surface-500 dark:text-surface-400 mt-0.5">{opt.desc}</div>
                    </button>
                ))}
            </div>

            {mode === 'default' && (
                <p className="text-xs text-surface-500 dark:text-surface-400">
                    공휴일 당일 '주간에만' 근무가 유급휴가(휴)로 변경됩니다. 날짜별로 최소 1명의 주간 근무는 유지됩니다.
                </p>
            )}

            {mode === 'custom' && (
                <div className="space-y-2">
                    {rules.length === 0 && (
                        <p className="text-sm text-surface-400">규칙이 없습니다. 규칙을 추가하세요.</p>
                    )}
                    {rules.map((rule, idx) => (
                        <div key={idx} className="flex flex-wrap items-center gap-2 bg-surface-50 dark:bg-surface-800 rounded-lg p-2">
                            <select
                                value={rule.dayOffset}
                                onChange={e => handleRuleChange(idx, { dayOffset: Number(e.target.value) as -1 | 0 | 1 })}
                                className="input-field text-sm px-2 py-1.5 w-auto"
                                aria-label="적용 시점"
                            >
                                {OFFSET_OPTIONS.map(o => (
                                    <option key={o.value} value={o.value}>공휴일 {o.label}</option>
                                ))}
                            </select>
                            <select
                                value={rule.originalCode}
                                onChange={e => handleRuleChange(idx, { originalCode: e.target.value })}
                                className="input-field text-sm px-2 py-1.5 w-auto"
                                aria-label="원본 근무"
                            >
                                {!rule.originalCode && <option value="">선택</option>}
                                {workCodes.map(code => (
                                    <option key={code} value={code}>{code}</option>
                                ))}
                            </select>
                            <span className="text-surface-400">→</span>
                            <select
                                value={rule.replacementCode}
                                onChange={e => handleRuleChange(idx, { replacementCode: e.target.value })}
                                className="input-field text-sm px-2 py-1.5 w-auto"
                                aria-label="대체 근무"
                            >
                                {replacementCodes.filter(code => code !== rule.originalCode).map(code => (
                                    <option key={code} value={code}>{code}</option>
                                ))}
                            </select>
                            <label className="flex items-center gap-1 text-xs text-surface-500 dark:text-surface-400 whitespace-nowrap">
                                최소
                                <input
                                    type="number"
                                    min={0}
                                    max={20}
                                    value={rule.keepMin ?? 0}
                                    onChange={e => handleRuleChange(idx, { keepMin: Math.max(0, Number(e.target.value) || 0) })}
                                    className="input-field w-14 px-2 py-1 text-sm text-center"
                                    aria-label="최소 유지 인원"
                                />
                                명 유지
                            </label>
                            <button
                                onClick={() => handleRemoveRule(idx)}
                                className="btn-icon btn-ghost ml-auto text-red-500 dark:text-red-400"
                                aria-label="규칙 삭제"
                            >
                                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                                </svg>
                            </button>
                        </div>
                    ))}
                    <button onClick={handleAddRule} className="btn-secondary btn-sm">+ 규칙 추가</button>
                    <p className="text-[11px] text-surface-400">
                        당일 규칙이 전일·익일 규칙보다 우선하며, 셀당 한 번만 변경됩니다.
                        '최소 N명 유지'는 그날 원본 근무자를 N명 남기고 초과분만 변환합니다 (0 = 전부 변환).
                        24시간 운영 시설은 야간 근무 규칙에 최소 인원을 꼭 지정하세요.
                        '주간에만' 근무는 이와 별개로 날짜별 최소 1명이 항상 보호됩니다.
                    </p>
                </div>
            )}
        </div>
    );
}
