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
        const requestRef = event.data!.after.ref;

        try {
            // 트랜잭션 — 근무표 전체 배열을 읽고 덮어쓰므로, 동시 승인·관리자 편집과 겹치면 한쪽 변경이
            // 사라질 수 있었다. 또 트리거가 중복 전달되면 연장근로 시간이 두 번 더해졌다.
            // 요청 문서의 appliedAt을 같은 트랜잭션에서 기록해 한 번만 반영되게 한다.
            // (appliedAt 기록은 status를 바꾸지 않으므로 이 트리거·onRequestReviewed를 다시 실행시키지 않는다)
            const outcome = await db.runTransaction(async (tx) => {
                const [requestSnap, rosterSnap] = await Promise.all([tx.get(requestRef), tx.get(rosterRef)]);
                const request = requestSnap.data();
                if (!request || request.status !== "approved") return "skip-not-approved" as const;
                if (request.appliedAt) return "skip-already-applied" as const;
                if (!rosterSnap.exists) return "skip-no-roster" as const;

                const roster = rosterSnap.data()!;
                const employees = roster.employees as Array<{
                    employeeId: string;
                    employeeName: string;
                    days: Array<{ code: string; originalCode?: string; isManuallyChanged?: boolean }>;
                }>;

                // employeeId로 직원 인덱스 찾기
                const empIndex = employees.findIndex((e) => e.employeeId === employeeId);
                if (empIndex === -1) return "skip-no-employee" as const;

                const dayIndex = day - 1; // 0-based

                if (type === "shiftChange") {
                    // ── 근무변경: 셀 코드 업데이트 ──
                    const requestedShift = request.requestedShift as string;
                    const currentCell = employees[empIndex].days[dayIndex] || { code: "" };

                    employees[empIndex].days[dayIndex] = {
                        code: requestedShift,
                        originalCode: currentCell.originalCode || currentCell.code,
                        isManuallyChanged: true,
                    };

                    tx.update(rosterRef, {
                        employees,
                        updatedAt: FieldValue.serverTimestamp(),
                        version: (roster.version || 0) + 1,
                    });
                } else if (type === "overtime") {
                    // ── 연장근로: hourOverrides 업데이트 ──
                    const hours = (request.hours as number) || 0;
                    if (hours <= 0) return "skip-no-hours" as const;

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

                    tx.update(rosterRef, {
                        hourOverrides,
                        updatedAt: FieldValue.serverTimestamp(),
                        version: (roster.version || 0) + 1,
                    });
                } else {
                    return "skip-unknown-type" as const;
                }

                tx.update(requestRef, { appliedAt: FieldValue.serverTimestamp() });
                return "applied" as const;
            });

            if (outcome === "applied") {
                log("INFO", FN, `요청 반영 완료: ${type} ${day}일`, { orgId, teamId, requestId });
            } else if (outcome === "skip-no-roster") {
                log("WARNING", FN, `근무표 없음: ${rosterDocId}`, { orgId, teamId, requestId });
            } else if (outcome === "skip-no-employee") {
                log("WARNING", FN, "근무표에서 직원 미발견", { orgId, teamId, requestId });
            } else {
                log("INFO", FN, `요청 반영 건너뜀: ${outcome}`, { orgId, teamId, requestId });
            }
        } catch (err: unknown) {
            log("ERROR", FN, `근무표 반영 실패: ${requestId}`, {
                orgId, teamId, error: (err as Error).message, stack: (err as Error).stack,
            });
        }
    }
);
