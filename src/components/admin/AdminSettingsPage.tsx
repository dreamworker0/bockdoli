/**
 * AdminSettingsPage — 설정 페이지 (서브 메뉴 없이, 섹션만 스크롤)
 */
import { useState, useEffect } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { logout } from '../../lib/auth';
import useNotification from '../../hooks/useNotification';
import { getOrganization, updateOrganization } from '../../lib/firestore';
import useOrgSettings from '../../hooks/useOrgSettings';
import { JOB_TYPE_OPTIONS, WORK_HOURS_SYSTEM_OPTIONS, LEGAL_HOURS_CALC_OPTIONS } from '../../lib/constants';
import type { OrgSettings } from '../../types';
import HolidayManager from './HolidayManager';
import FeedbackForm from '../common/FeedbackForm';

const WEEK_START_OPTIONS = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'];
const WEEK_ORIGIN_OPTIONS = ['일요일', '월요일', '1일'];

interface OrgData {
    id: string;
    name?: string;
    applicantEmail?: string;
    address?: string;
    applicantPhone?: string;
    status?: string;
    createdAt?: { toDate?: () => Date };
    approvalLine?: string[];
    [key: string]: unknown;
}

export default function AdminSettingsPage() {
    const { user, userData } = useAuth();
    const orgId = userData?.organizationId;
    const { permission, requestPermission, isSupported } = useNotification();

    // 기관 정보
    const [org, setOrg] = useState<OrgData | null>(null);
    const [orgLoading, setOrgLoading] = useState(true);
    const [orgName, setOrgName] = useState('');
    const [orgEmail, setOrgEmail] = useState('');
    const [orgAddress, setOrgAddress] = useState('');
    const [orgPhone, setOrgPhone] = useState('');
    const [orgSaving, setOrgSaving] = useState(false);

    // 피드백 모달
    const [showFeedback, setShowFeedback] = useState(false);

    // 기관 정보 로드
    useEffect(() => {
        if (!orgId) return;
        // eslint-disable-next-line react-hooks/set-state-in-effect -- effect 기반 데이터 로딩의 로딩 플래그 — 파생값 전환은 인증 화면 16개의 로딩 구조 재설계가 필요해 별도 작업으로 분리
        setOrgLoading(true);
        getOrganization(orgId).then((data) => {
            if (data) {
                const d = data as OrgData;
                setOrg(d);
                setOrgName(d.name || '');
                setOrgEmail(d.applicantEmail || '');
                setOrgAddress((d.address as string) || '');
                setOrgPhone((d.applicantPhone as string) || '');
            }
        }).finally(() => setOrgLoading(false));
    }, [orgId]);

    // 기관 정보 저장
    const handleOrgSave = async () => {
        if (!orgId) return;
        setOrgSaving(true);
        try {
            const updates: Record<string, string> = {
                applicantEmail: orgEmail.trim(),
                applicantPhone: orgPhone.trim(),
            };
            await updateOrganization(orgId, updates);
            setOrg(prev => prev ? { ...prev, ...updates } : prev);
        } finally {
            setOrgSaving(false);
        }
    };

    const statusLabel = (s?: string) => {
        if (s === 'approved') return { text: '승인됨', cls: 'badge-success' };
        if (s === 'pending') return { text: '대기 중', cls: 'badge-warning' };
        if (s === 'rejected') return { text: '거절됨', cls: 'badge-danger' };
        return { text: s || '-', cls: 'badge-neutral' };
    };

    const createdAtStr = org?.createdAt?.toDate
        ? org.createdAt.toDate().toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' })
        : '-';

    return (
        <div className="max-w-3xl mx-auto space-y-6">
            <h1 className="text-2xl font-bold text-surface-900 dark:text-surface-100">설정</h1>

            {/* 1. 기관 정보 */}
            <section className="glass-card p-6">
                <h2 className="text-lg font-bold text-surface-900 dark:text-surface-100 mb-5">기관 정보</h2>
                {orgLoading ? (
                    <div className="flex items-center justify-center py-10"><div className="w-8 h-8 spinner" /></div>
                ) : (
                    <div className="space-y-4">
                        <div>
                            <label className="label">기관명 <span className="text-xs text-surface-400 ml-1">(수정 불가)</span></label>
                            <input type="text" className="input opacity-60 cursor-not-allowed" value={orgName} placeholder="기관 이름" disabled />
                        </div>
                        <div>
                            <label className="label">주소 <span className="text-xs text-surface-400 ml-1">(수정 불가)</span></label>
                            <input type="text" className="input opacity-60 cursor-not-allowed" value={orgAddress} placeholder="기관 주소" disabled />
                        </div>
                        <div>
                            <label className="label">관리자 이메일</label>
                            <input type="email" className="input" value={orgEmail} onChange={e => setOrgEmail(e.target.value)} placeholder="관리자 이메일" />
                        </div>
                        <div>
                            <label className="label">전화번호</label>
                            <input type="tel" className="input" value={orgPhone} onChange={e => setOrgPhone(e.target.value)} placeholder="010-0000-0000" />
                        </div>
                        <div className="flex justify-end">
                            <button onClick={handleOrgSave} disabled={orgSaving} className="btn-primary text-sm">
                                {orgSaving ? <span className="flex items-center gap-2"><span className="w-4 h-4 spinner" />저장 중...</span> : '변경사항 저장'}
                            </button>
                        </div>
                    </div>
                )}
            </section>

            {/* 1.5. 근로 설정 */}
            <OrgSettingsSection orgId={orgId} />

            {/* 2. 공휴일 관리 */}
            <section className="glass-card p-6">
                <HolidayManager />
            </section>

            {/* 3. 기관 식별 정보 */}
            <section className="glass-card p-6">
                <h2 className="text-lg font-bold text-surface-900 dark:text-surface-100 mb-5">기관 식별 정보</h2>
                {orgLoading ? (
                    <div className="flex items-center justify-center py-10"><div className="w-8 h-8 spinner" /></div>
                ) : (
                    <div className="space-y-3">
                        <div className="flex items-center justify-between py-3 border-b border-surface-100 dark:border-surface-700">
                            <span className="text-sm text-surface-500 dark:text-surface-400">기관 ID</span>
                            <span className="text-sm font-mono text-surface-700 dark:text-surface-300 select-all">{orgId || '-'}</span>
                        </div>
                        <div className="flex items-center justify-between py-3 border-b border-surface-100 dark:border-surface-700">
                            <span className="text-sm text-surface-500 dark:text-surface-400">상태</span>
                            <span className={statusLabel(org?.status).cls}>{statusLabel(org?.status).text}</span>
                        </div>
                        <div className="flex items-center justify-between py-3">
                            <span className="text-sm text-surface-500 dark:text-surface-400">등록일</span>
                            <span className="text-sm text-surface-700 dark:text-surface-300">{createdAtStr}</span>
                        </div>
                    </div>
                )}
            </section>

            {/* 4. 로그인 정보 */}
            <section className="glass-card p-6">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                        <div className="w-12 h-12 rounded-full bg-primary-100 dark:bg-primary-900/40 flex items-center justify-center text-xl font-bold text-primary-700 dark:text-primary-300">
                            {(user?.displayName || user?.email || '?')[0].toUpperCase()}
                        </div>
                        <div>
                            <p className="font-semibold text-surface-900 dark:text-surface-100">{user?.displayName || user?.email}</p>
                            <p className="text-sm text-surface-500 dark:text-surface-400">{user?.email}</p>
                        </div>
                    </div>
                    <button
                        onClick={logout}
                        className="btn-danger text-sm"
                    >
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0 0 13.5 3h-6a2.25 2.25 0 0 0-2.25 2.25v13.5A2.25 2.25 0 0 0 7.5 21h6a2.25 2.25 0 0 0 2.25-2.25V15m3 0 3-3m0 0-3-3m3 3H9" />
                        </svg>
                        로그아웃
                    </button>
                </div>
            </section>

            {/* 5. 푸시 알림 */}
            <section className="glass-card p-6">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                        <div className="w-10 h-10 rounded-full bg-surface-100 dark:bg-surface-700 flex items-center justify-center">
                            <svg className="w-5 h-5 text-surface-500 dark:text-surface-400" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M14.857 17.082a23.848 23.848 0 0 0 5.454-1.31A8.967 8.967 0 0 1 18 9.75V9A6 6 0 0 0 6 9v.75a8.967 8.967 0 0 1-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 0 1-5.714 0m5.714 0a3 3 0 1 1-5.714 0" />
                            </svg>
                        </div>
                        <div>
                            <p className="font-semibold text-surface-900 dark:text-surface-100">푸시 알림</p>
                            <p className="text-sm text-surface-500 dark:text-surface-400">예약 알림 및 운행 관련 알림을 받습니다</p>
                        </div>
                    </div>
                    {!isSupported ? (
                        <span className="text-xs text-surface-400">미지원 환경</span>
                    ) : permission === 'granted' ? (
                        <span className="badge-success">활성화</span>
                    ) : (
                        <button onClick={requestPermission} className="btn-primary text-sm">활성화</button>
                    )}
                </div>
            </section>

            {/* 6. 사용 설명서 */}
            <section className="glass-card p-5">
                <button
                    onClick={() => { window.location.href = '/admin/help'; }}
                    className="w-full flex items-center justify-between group"
                >
                    <div className="flex items-center gap-4">
                        <div className="w-10 h-10 rounded-full bg-blue-50 dark:bg-blue-900/30 flex items-center justify-center">
                            <svg className="w-5 h-5 text-blue-500" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.042A8.967 8.967 0 0 0 6 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 0 1 6 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 0 1 6-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0 0 18 18a8.967 8.967 0 0 0-6 2.292m0-14.25v14.25" />
                            </svg>
                        </div>
                        <div className="text-left">
                            <p className="font-semibold text-surface-900 dark:text-surface-100">사용 설명서</p>
                            <p className="text-sm text-surface-500 dark:text-surface-400">관리자 기능 안내 보기</p>
                        </div>
                    </div>
                    <svg className="w-5 h-5 text-surface-400 group-hover:text-surface-600 dark:group-hover:text-surface-300 transition-colors" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" />
                    </svg>
                </button>
            </section>

            {/* 7. 제작자 정보 */}
            <section className="glass-card p-6">
                <div className="flex items-center gap-4 mb-4">
                    <div className="w-10 h-10 rounded-full bg-purple-50 dark:bg-purple-900/30 flex items-center justify-center">
                        <svg className="w-5 h-5 text-purple-500" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M17.25 6.75 22.5 12l-5.25 5.25m-10.5 0L1.5 12l5.25-5.25m7.5-3-4.5 16.5" />
                        </svg>
                    </div>
                    <div>
                        <p className="font-semibold text-surface-900 dark:text-surface-100">제작자: 김종원</p>
                        <p className="text-sm text-primary-500">ehsheh@gmail.com</p>
                    </div>
                </div>
                <button
                    onClick={() => setShowFeedback(true)}
                    className="w-full btn-secondary flex items-center justify-center gap-2"
                >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M8.625 12a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0H8.25m4.125 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0H12m4.125 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0h-.375M21 12c0 4.556-4.03 8.25-9 8.25a9.764 9.764 0 0 1-2.555-.337A5.972 5.972 0 0 1 5.41 20.97a5.969 5.969 0 0 1-.474-.065 4.48 4.48 0 0 0 .978-2.025c.09-.457-.133-.901-.467-1.226C3.93 16.178 3 14.189 3 12c0-4.556 4.03-8.25 9-8.25s9 3.694 9 8.25Z" />
                    </svg>
                    개발자에게 의견남기기
                </button>
            </section>

            {/* 하단 여백 */}
            <div className="h-8" />

            {/* 피드백 모달 */}
            {showFeedback && <FeedbackForm onClose={() => setShowFeedback(false)} />}
        </div>
    );
}

/** 근로 설정 섹션 */
function OrgSettingsSection({ orgId }: { orgId: string | undefined }) {
    const { settings, loading, updateSettings } = useOrgSettings(orgId);

    const handleChange = (key: keyof OrgSettings, value: unknown) => {
        updateSettings({ [key]: value });
    };

    if (loading) {
        return (
            <section className="glass-card p-6">
                <h2 className="text-lg font-bold text-surface-900 dark:text-surface-100 mb-5">기관 설정</h2>
                <div className="flex items-center justify-center py-10"><div className="w-8 h-8 spinner" /></div>
            </section>
        );
    }

    return (
        <section className="glass-card">
            <div className="p-6 pb-3">
                <h2 className="text-lg font-bold text-surface-900 dark:text-surface-100">기관 설정</h2>
                <p className="text-xs text-surface-500 dark:text-surface-400 mt-1">근로시간 계산 및 정산에 적용되는 설정</p>
            </div>
            <div className="divide-y divide-surface-100 dark:divide-surface-700">
                <SettingRow label="직군" description="기관의 업무 분류">
                    <select value={settings.jobType} onChange={e => handleChange('jobType', e.target.value)} className="input-field w-40">
                        {JOB_TYPE_OPTIONS.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                    </select>
                </SettingRow>
                <SettingRow label="주 기산점" description="한 주의 시작 요일 (연장근로 계산 기준)">
                    <select value={settings.weekStart} onChange={e => handleChange('weekStart', e.target.value)} className="input-field w-40">
                        {WEEK_ORIGIN_OPTIONS.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                    </select>
                </SettingRow>
                <SettingRow label="주휴일" description={settings.jobType === '상근직' ? '상근직 주휴일 (해당 요일 근로는 휴일근로로 계산)' : '상근직 전용 — 교대직은 비번일이 주휴일이므로 적용되지 않습니다'}>
                    <select value={settings.weeklyHoliday} onChange={e => handleChange('weeklyHoliday', e.target.value)} className="input-field w-40" disabled={settings.jobType !== '상근직'}>
                        {WEEK_START_OPTIONS.map(d => <option key={d} value={d}>{d}</option>)}
                    </select>
                </SettingRow>
                <SettingRow label="근로시간제" description="일반(주40시간) 또는 유연(월간합산)">
                    <select value={settings.workHoursSystem} onChange={e => handleChange('workHoursSystem', e.target.value)} className="input-field w-40">
                        {WORK_HOURS_SYSTEM_OPTIONS.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                    </select>
                </SettingRow>
                <SettingRow label="유급휴가 포함" description="주 근로시간에 유급휴가 시간 포함 여부">
                    <ToggleSwitch checked={settings.paidLeaveInclusion} onChange={v => handleChange('paidLeaveInclusion', v)} />
                </SettingRow>
                <SettingRow label="전월 이월 합산" description="준비 중 — 전월 마지막 주 근로시간 이월 합산 (아직 정산에 반영되지 않습니다)">
                    <ToggleSwitch checked={false} onChange={() => { /* 준비 중 */ }} disabled />
                </SettingRow>
                <SettingRow label="법정시간 계산" description="유연근로제 월 법정근로시간 산출 방식: (40h÷7일)×역일수 또는 ×(역일수−휴일수)">
                    <select
                        value={LEGAL_HOURS_CALC_OPTIONS.includes(settings.legalHoursCalcMethod as typeof LEGAL_HOURS_CALC_OPTIONS[number]) ? settings.legalHoursCalcMethod : '역일수'}
                        onChange={e => handleChange('legalHoursCalcMethod', e.target.value)}
                        className="input-field w-40"
                        disabled={settings.workHoursSystem !== '유연'}
                    >
                        {LEGAL_HOURS_CALC_OPTIONS.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                    </select>
                </SettingRow>
                <SettingRow label="통상시급" description="가산수당 금액 계산용 (원/시간, 미입력 시 금액 미표시)">
                    <div className="flex items-center gap-2">
                        <input
                            type="number"
                            min={0}
                            step={100}
                            value={settings.hourlyWage ?? ''}
                            onChange={e => handleChange('hourlyWage', e.target.value ? Number(e.target.value) : undefined)}
                            placeholder="예: 9860"
                            className="input-field w-32 text-right"
                        />
                        <span className="text-xs text-surface-400">원</span>
                    </div>
                </SettingRow>
            </div>

            {/* 결재 직책 섹션 */}
            <ApprovalLineEditor
                approvalLine={settings.approvalLine ?? ['팀장', '과장', '국장', '원장']}
                onChange={(line) => handleChange('approvalLine', line)}
            />
        </section>
    );
}

/** 설정 행 레이아웃 */
function SettingRow({ label, description, children }: {
    label: string;
    description: string;
    children: React.ReactNode;
}) {
    return (
        <div className="flex items-center justify-between p-4 gap-4">
            <div className="min-w-0">
                <p className="font-medium text-surface-900 dark:text-surface-100 text-sm">{label}</p>
                <p className="text-xs text-surface-500 dark:text-surface-400 mt-0.5">{description}</p>
            </div>
            <div className="shrink-0">{children}</div>
        </div>
    );
}

/** 토글 스위치 */
function ToggleSwitch({ checked, onChange, disabled }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
    return (
        <button
            type="button"
            onClick={() => onChange(!checked)}
            disabled={disabled}
            className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors duration-300 ${checked ? 'bg-primary-600' : 'bg-surface-200 dark:bg-surface-600'} ${disabled ? 'opacity-40 cursor-not-allowed' : ''}`}
        >
            <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-md transition-transform duration-300 ${checked ? 'translate-x-6' : 'translate-x-1'}`} />
        </button>
    );
}

/** 결재 직책 편집기 */
function ApprovalLineEditor({ approvalLine, onChange }: { approvalLine: string[]; onChange: (line: string[]) => void }) {
    const [newTitle, setNewTitle] = useState('');

    const handleAdd = () => {
        const title = newTitle.trim();
        if (!title || approvalLine.includes(title)) return;
        onChange([...approvalLine, title]);
        setNewTitle('');
    };

    const handleRemove = (index: number) => {
        if (approvalLine.length <= 1) return;
        onChange(approvalLine.filter((_, i) => i !== index));
    };

    const handleMove = (index: number, direction: -1 | 1) => {
        const target = index + direction;
        if (target < 0 || target >= approvalLine.length) return;
        const next = [...approvalLine];
        [next[index], next[target]] = [next[target], next[index]];
        onChange(next);
    };

    return (
        <div className="p-4 border-t border-surface-100 dark:border-surface-700">
            <div className="mb-3">
                <p className="font-medium text-surface-900 dark:text-surface-100 text-sm">결재 직책</p>
                <p className="text-xs text-surface-500 dark:text-surface-400 mt-0.5">서식 출력의 결재란에 표시되는 직책 목록</p>
            </div>

            {/* 직책 목록 */}
            <div className="flex flex-wrap gap-2 mb-3">
                {approvalLine.map((title, i) => (
                    <div
                        key={`${title}-${i}`}
                        className="flex items-center gap-1 bg-surface-100 dark:bg-surface-700 rounded-lg px-2 py-1.5 text-sm"
                    >
                        <button
                            onClick={() => handleMove(i, -1)}
                            disabled={i === 0}
                            className="text-surface-400 hover:text-surface-600 dark:hover:text-surface-200 disabled:opacity-30 p-0.5"
                            title="왼쪽으로"
                        >
                            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" /></svg>
                        </button>
                        <span className="font-medium text-surface-800 dark:text-surface-200 px-1">{title}</span>
                        <button
                            onClick={() => handleMove(i, 1)}
                            disabled={i === approvalLine.length - 1}
                            className="text-surface-400 hover:text-surface-600 dark:hover:text-surface-200 disabled:opacity-30 p-0.5"
                            title="오른쪽으로"
                        >
                            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" /></svg>
                        </button>
                        <button
                            onClick={() => handleRemove(i)}
                            disabled={approvalLine.length <= 1}
                            className="text-surface-400 hover:text-red-500 disabled:opacity-30 p-0.5 ml-0.5"
                            title="삭제"
                        >
                            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" /></svg>
                        </button>
                    </div>
                ))}
            </div>

            {/* 추가 입력 */}
            <div className="flex gap-2">
                <input
                    type="text"
                    value={newTitle}
                    onChange={e => setNewTitle(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && handleAdd()}
                    placeholder="직책명 입력"
                    className="input-field flex-1 text-sm"
                    maxLength={10}
                />
                <button
                    onClick={handleAdd}
                    disabled={!newTitle.trim() || approvalLine.includes(newTitle.trim())}
                    className="btn-primary text-sm px-4 disabled:opacity-50"
                >
                    추가
                </button>
            </div>
        </div>
    );
}
