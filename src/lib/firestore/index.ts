/**
 * Firestore 함수 통합 re-export
 *
 * 모든 Firestore 관련 함수를 컬렉션별 모듈에서 가져와 통합 export합니다.
 * 기존 `import { ... } from '../lib/firestore'` 구문이 그대로 동작합니다.
 */

// 사용자 (Users)
export {
    getUser,
    createUser,
    leaveOrganization,
    updateUser,
    getOrganizationMembers,
} from './users';

// 기관 (Organizations)
export {
    createOrganization,
    getOrganization,
    updateOrganization,
    deleteOrganization,
    permanentDeleteOrganization,
    restoreOrganization,
    getPendingOrganizations,
    subscribePendingOrganizations,
    subscribeApprovedOrganizations,
    subscribeRejectedOrganizations,
    getRejectedOrganizations,
    getDeletedOrganizations,
    getApprovedOrganizations,
    approveOrganization,
    rejectOrganization,
    generateInviteCode,
    findOrganizationByInviteCode,
    regenerateInviteCode,
} from './organizations';

// 알림 (Notifications)
export {
    createNotification,
    getNotifications,
    markNotificationRead,
    subscribeNotifications,
} from './notifications';

// 피드백 (Feedbacks)
export {
    createFeedback,
    getAllFeedbacks,
    updateFeedback,
    subscribeFeedbacks,
} from './feedbacks';

// 슈퍼관리자 관리
export {
    getSuperAdmins,
    getUserByEmail,
    addSuperAdmin,
    removeSuperAdmin,
} from './superAdmin';

// 팀 (Teams)
export {
    createTeam,
    getTeam,
    getTeams,
    updateTeam,
    deleteTeam,
    subscribeTeams,
} from './teams';

// 기관 설정 (Organization Settings)
export {
    getOrgSettings,
    saveOrgSettings,
} from './orgSettings';

// 근무종류 (ShiftTypes)
export {
    createShiftType,
    getShiftType,
    getShiftTypes,
    updateShiftType,
    deleteShiftType,
    subscribeShiftTypes,
    initDefaultShiftTypes,
} from './shiftTypes';

// 직원 (Employees)
export {
    createEmployee,
    getEmployee,
    getEmployees,
    getEmployeesByTeam,
    updateEmployee,
    deactivateEmployee,
    reactivateEmployee,
    subscribeEmployees,
    subscribeEmployeesByTeam,
    linkEmployeeToUser,
    unlinkEmployee,
    batchCreateEmployees,
    getUnassignedEmployees,
    subscribeUnassignedEmployees,
    assignEmployeesToTeam,
} from './employees';

// 근무패턴 (Patterns)
export {
    createPattern,
    getPattern,
    getPatterns,
    getActivePattern,
    updatePattern,
    deletePattern,
    subscribePatterns,
} from './patterns';

// 근무표 (Rosters)
export {
    getRoster,
    saveRoster,
    updateRosterCell,
    rosterExists,
    getLastRosterDate,
} from './rosters';

// 공휴일 (Holidays)
export {
    getHolidaysByYear,
    saveHolidayCache,
    getHolidayDaysForMonth,
    getCustomHolidays,
    addCustomHoliday,
    removeCustomHoliday,
    fetchAndCacheHolidays,
} from './holidays';
export type { Holiday, HolidayYear } from './holidays';

// 직원 요청 (Requests)
export {
    createRequest,
    updateRequestStatus,
    subscribeMyRequests,
    subscribeTeamRequests,
    getPendingRequestCount,
} from './requests';

// 공유 링크 (SharedLinks)
export {
    createSharedLink,
    getSharedLink,
    getSharedLinksForRoster,
    deleteSharedLink,
} from './sharedLinks';
export type { SharedLink } from './sharedLinks';

// 근무표 수정 이력
export { addHistoryEntry, getRosterHistory, revertHistoryEntry } from './rosterHistory';
export type { RosterHistoryEntry } from './rosterHistory';
