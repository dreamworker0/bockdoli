/**
 * onRequestApproved — 승인된 요청의 근무표 반영 (트랜잭션·appliedAt 멱등성)
 */
import { getFirestore } from "firebase-admin/firestore";
import { onRequestApproved } from "../src/onRequestApproved";
import { clearEmulators } from "./helpers";

const ORG = "orgA";
const TEAM = "t1";
const ROSTER = `organizations/${ORG}/teams/${TEAM}/rosters/2026-11`;

type RequestData = Record<string, unknown>;

function emptyDays(n = 30) {
    return Array.from({ length: n }, () => ({ code: "D" }));
}

/** pending → approved 업데이트 이벤트를 흉내 낸다 (요청 문서는 이미 approved로 저장돼 있어야 한다) */
function approveEvent(requestId: string, data: RequestData) {
    const ref = getFirestore().doc(`organizations/${ORG}/requests/${requestId}`);
    return {
        params: { orgId: ORG, requestId },
        data: {
            before: { data: () => ({ ...data, status: "pending" }), ref },
            after: { data: () => ({ ...data, status: "approved" }), ref },
        },
    };
}

async function createApproved(requestId: string, data: RequestData) {
    await getFirestore().doc(`organizations/${ORG}/requests/${requestId}`).set({ ...data, status: "approved" });
    return approveEvent(requestId, data);
}

async function runTrigger(event: ReturnType<typeof approveEvent>) {
    await onRequestApproved.run(event as never);
}

async function roster() {
    return (await getFirestore().doc(ROSTER).get()).data()!;
}

beforeEach(async () => {
    await clearEmulators();
    await getFirestore().doc(ROSTER).set({
        employees: [
            { employeeId: "e1", employeeName: "직원1", days: emptyDays() },
            { employeeId: "e2", employeeName: "직원2", days: emptyDays() },
        ],
        hourOverrides: {},
        version: 0,
    });
});

describe("연장근로(overtime)", () => {
    const base = { type: "overtime", teamId: TEAM, employeeId: "e1", date: "2026-11-05", hours: 2 };

    it("승인 시간을 해당 날짜에 더하고 appliedAt을 기록한다", async () => {
        await runTrigger(await createApproved("r1", base));

        const r = await roster();
        expect(r.hourOverrides.e1["4"]).toMatchObject({ actualWorkHours: 2, memo: "연장 2h 승인" });
        expect(r.version).toBe(1);
        const req = (await getFirestore().doc(`organizations/${ORG}/requests/r1`).get()).data()!;
        expect(req.appliedAt).toBeDefined();
    });

    it("같은 이벤트가 두 번 전달돼도 한 번만 더한다", async () => {
        const event = await createApproved("r1", base);
        await runTrigger(event);
        await runTrigger(event);

        const r = await roster();
        expect(r.hourOverrides.e1["4"].actualWorkHours).toBe(2);
        expect(r.version).toBe(1);
    });

    it("동시에 승인된 여러 요청이 서로 덮어쓰지 않는다", async () => {
        const events = await Promise.all([
            createApproved("r1", base),
            createApproved("r2", { ...base, employeeId: "e2", hours: 3 }),
            createApproved("r3", { ...base, date: "2026-11-06", hours: 1 }),
        ]);
        await Promise.all(events.map(runTrigger));

        const r = await roster();
        expect(r.hourOverrides.e1["4"].actualWorkHours).toBe(2);
        expect(r.hourOverrides.e1["5"].actualWorkHours).toBe(1);
        expect(r.hourOverrides.e2["4"].actualWorkHours).toBe(3);
        expect(r.version).toBe(3);
    });

    it("기존 실근무시간·메모에 이어서 기록한다", async () => {
        await getFirestore().doc(ROSTER).update({ hourOverrides: { e1: { 4: { actualWorkHours: 8, memo: "수동" } } } });
        await runTrigger(await createApproved("r1", base));

        expect((await roster()).hourOverrides.e1["4"]).toMatchObject({ actualWorkHours: 10, memo: "수동, 연장 2h 승인" });
    });
});

describe("근무변경(shiftChange)", () => {
    it("셀 코드를 바꾸고 원래 코드를 보존한다", async () => {
        await runTrigger(await createApproved("r1", {
            type: "shiftChange", teamId: TEAM, employeeId: "e2", date: "2026-11-10", requestedShift: "N",
        }));

        expect((await roster()).employees[1].days[9]).toEqual({ code: "N", originalCode: "D", isManuallyChanged: true });
    });
});

describe("반영하지 않는 경우", () => {
    it("DB의 요청이 이미 approved가 아니면(되돌림 등) 건너뛴다", async () => {
        const event = await createApproved("r1", { type: "overtime", teamId: TEAM, employeeId: "e1", date: "2026-11-05", hours: 2 });
        await getFirestore().doc(`organizations/${ORG}/requests/r1`).update({ status: "rejected" });
        await runTrigger(event);

        expect((await roster()).hourOverrides).toEqual({});
    });

    it("근무표나 직원이 없으면 오류 없이 건너뛴다", async () => {
        await runTrigger(await createApproved("r1", { type: "overtime", teamId: TEAM, employeeId: "ghost", date: "2026-11-05", hours: 2 }));
        await runTrigger(await createApproved("r2", { type: "overtime", teamId: TEAM, employeeId: "e1", date: "2026-12-05", hours: 2 }));

        expect((await roster()).version).toBe(0);
        const r2 = (await getFirestore().doc(`organizations/${ORG}/requests/r2`).get()).data()!;
        expect(r2.appliedAt).toBeUndefined();
    });

    it("pending → approved 전환이 아니면 실행하지 않는다", async () => {
        const event = await createApproved("r1", { type: "overtime", teamId: TEAM, employeeId: "e1", date: "2026-11-05", hours: 2 });
        event.data.before = event.data.after; // approved → approved (예: appliedAt 기록에 의한 재호출)
        await runTrigger(event);

        expect((await roster()).version).toBe(0);
    });
});
