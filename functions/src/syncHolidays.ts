import { getFirestore } from "firebase-admin/firestore";
import { onSchedule } from "firebase-functions/v2/scheduler";

interface Holiday {
    date: string;
    name: string;
}

/** 공공데이터포털 getRestDeInfo 응답의 공휴일 항목 (locdate: YYYYMMDD 숫자) */
interface RestDeItem {
    locdate: number | string;
    dateName: string;
}

/** getRestDeInfo 응답 — 결과가 1건이면 item이 배열이 아닌 객체로 온다 */
interface RestDeResponse {
    response?: { body?: { items?: { item?: RestDeItem | RestDeItem[] } | "" | null } };
}

/**
 * 매일 06:00 KST — 공공데이터포털 공휴일 API 동기화
 *
 * 현재 연도 + 다음 연도 2년치 공휴일 데이터를 가져와
 * Firestore holidays/{year} 문서에 저장합니다.
 *
 * 임시공휴일 대응을 위해 매일 덮어씁니다.
 */
export const syncHolidays = onSchedule(
    {
        schedule: "0 6 * * *", // KST 06:00 (timeZone이 Asia/Seoul이므로 cron은 KST 기준)
        timeZone: "Asia/Seoul",
        region: "asia-northeast3",
        retryCount: 1,
    },
    async function () {
        const db = getFirestore();
        const apiKey = process.env.HOLIDAY_API_KEY;

        if (!apiKey) {
            console.error("syncHolidays: HOLIDAY_API_KEY 환경변수가 없습니다.");
            return;
        }

        const now = new Date();
        const currentYear = now.getFullYear();
        const years = [currentYear, currentYear + 1];

        for (const year of years) {
            try {
                const holidays = await fetchHolidaysFromApi(year, apiKey);
                await db.doc(`holidays/${year}`).set({
                    year,
                    holidays,
                    fetchedAt: new Date(),
                    source: "api",
                });
                console.log(
                    `syncHolidays: ${year}년 공휴일 ${holidays.length}건 저장 완료`
                );
            } catch (err: unknown) {
                console.error(`syncHolidays: ${year}년 API 실패:`, (err as Error).message);

                // API 실패 시 기본 공휴일 폴백
                const defaults = getDefaultHolidays(year);
                await db.doc(`holidays/${year}`).set({
                    year,
                    holidays: defaults,
                    fetchedAt: new Date(),
                    source: "fallback",
                });
                console.warn(
                    `syncHolidays: ${year}년 기본 공휴일 ${defaults.length}건 폴백 저장`
                );
            }
        }
    }
);

/**
 * 공공데이터포털 getRestDeInfo API 호출
 */
async function fetchHolidaysFromApi(year: number, apiKey: string): Promise<Holiday[]> {
    const encodedKey = encodeURIComponent(apiKey);
    const url =
        `https://apis.data.go.kr/B090041/openapi/service/SpcdeInfoService/getRestDeInfo` +
        `?serviceKey=${encodedKey}` +
        `&solYear=${year}` +
        `&numOfRows=50` +
        `&_type=json`;

    const res = await fetch(url);

    if (!res.ok) {
        throw new Error(`HTTP ${res.status}: ${res.statusText}`);
    }

    const json = (await res.json()) as RestDeResponse;

    const itemsField = json?.response?.body?.items;
    const items = itemsField && typeof itemsField === "object" ? itemsField.item : undefined;
    if (!items) {
        console.warn(`syncHolidays: ${year}년 결과 없음 (items 비어있음)`);
        return getDefaultHolidays(year);
    }

    const arr = Array.isArray(items) ? items : [items];

    return arr.map((item: RestDeItem) => ({
        date: String(item.locdate).replace(
            /(\d{4})(\d{2})(\d{2})/,
            "$1-$2-$3"
        ),
        name: item.dateName,
    }));
}

/**
 * API 실패 시 사용할 기본 공휴일
 */
function getDefaultHolidays(year: number): Holiday[] {
    return [
        { date: `${year}-01-01`, name: "신정" },
        { date: `${year}-03-01`, name: "삼일절" },
        { date: `${year}-05-05`, name: "어린이날" },
        { date: `${year}-06-06`, name: "현충일" },
        { date: `${year}-08-15`, name: "광복절" },
        { date: `${year}-10-03`, name: "개천절" },
        { date: `${year}-10-09`, name: "한글날" },
        { date: `${year}-12-25`, name: "크리스마스" },
    ];
}
