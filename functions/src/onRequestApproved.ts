/**
 * onRequestApproved — 요청 승인 시 근무표 자동 반영
 *
 * Firestore 트리거: organizations/{orgId}/requests/{requestId}
 * status가 pending → approved 로 변경될 때 실행
 *
 * - 근무변경(shiftChange): 근무표 셀의 code를 requestedShift로 업데이트
 * - 연장근로(overtime): hourOverrides에 추가 시간 기록
 */
import { onDocumentUpdated } from "firebase-functions/v2/firestore";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { log } from "./helpers";

const FN = "onRequestApproved";

export const onRequestApproved = onDocumentUpdated(
    {
        document: "organizations/{orgId}/requests/{requestId}",
        region: "asia-northeast3",
    },
    async (event) => {
        const before = event.data!.before.data();
        const after = event.data!.after.data();
        const { orgId, requestId } = event.params;

        // pending → approved 변경인 경우에만 실행
        if (before.status !== "pending" || after.status !== "approved") return;

        const { type, teamId, employeeId, date } = after;

        // date: 'YYYY-MM-DD' → year, month, day 파싱
        const [yearStr, monthStr, dayStr] = (date as string).split("-");
        const year = parseInt(yearStr, 10);
        const month = parseInt(monthStr, 10);
        const day = parseInt(dayStr, 10);
        const rosterDocId = `${year}-${String(month).padStart(2, "0")}`;

        const db = getFirestore();
        const rosterRef = db.doc(
            `organizations/${orgId}/teams/${teamId}/rosters/${rosterDocId}`
        );

        try {
            const rosterSnap = await rosterRef.get();
            if (!rosterSnap.exists) {
                log("WARNING", FN, `근무표 없음: ${rosterDocId}`, { orgId, teamId, requestId });
                return;
            }

            const roster = rosterSnap.data()!;
            const employees = roster.employees as Array<{
                employeeId: string;
                employeeName: string;
                days: Array<{ code: string; originalCode?: string; isManuallyChanged?: boolean }>;
            }>;

            // employeeId로 직원 인덱스 찾기
            const empIndex = employees.findIndex((e) => e.employeeId === employeeId);
            if (empIndex === -1) {
                log("WARNING", FN, `직원 미발견: ${employeeId}`, { orgId, teamId, requestId });
                return;
            }

            const dayIndex = day - 1; // 0-based

            if (type === "shiftChange") {
                // ── 근무변경: 셀 코드 업데이트 ──
                const requestedShift = after.requestedShift as string;
                const currentCell = employees[empIndex].days[dayIndex] || { code: "" };

                employees[empIndex].days[dayIndex] = {
                    code: requestedShift,
                    originalCode: currentCell.originalCode || currentCell.code,
                    isManuallyChanged: true,
                };

                await rosterRef.update({
                    employees,
                    updatedAt: FieldValue.serverTimestamp(),
                    version: (roster.version || 0) + 1,
                });

                log("INFO", FN, `근무변경 반영: ${employeeId} ${day}일 → ${requestedShift}`, {
                    orgId, teamId, requestId,
                });
            } else if (type === "overtime") {
                // ── 연장근로: hourOverrides 업데이트 ──
                const hours = (after.hours as number) || 0;
                if (hours <= 0) return;

                const hourOverrides = roster.hourOverrides || {};
                const empOverrides = hourOverrides[employeeId] || {};
                const existing = empOverrides[dayIndex] || {};

                empOverrides[dayIndex] = {
                    ...existing,
                    actualWorkHours: (existing.actualWorkHours || 0) + hours,
                    memo: existing.memo
                        ? `${existing.memo}, 연장 ${hours}h 승인`
                        : `연장 ${hours}h 승인`,
                };
                hourOverrides[employeeId] = empOverrides;

                await rosterRef.update({
                    hourOverrides,
                    updatedAt: FieldValue.serverTimestamp(),
                    version: (roster.version || 0) + 1,
                });

                log("INFO", FN, `연장근로 반영: ${employeeId} ${day}일 +${hours}h`, {
                    orgId, teamId, requestId,
                });
            }
        } catch (err: any) {
            log("ERROR", FN, `근무표 반영 실패: ${requestId}`, {
                orgId, teamId, error: err.message, stack: err.stack,
            });
        }
    }
);
