/**
 * patternIndexing.ts
 * 복돌이 — 패턴 배열에서 특정 직원·특정 날짜의 근무코드 조회
 *
 * rosterGenerator(근무표 생성)와 patternCycleAnalysis(주기 분석)가 공유하는
 * 순수 인덱싱 로직. 순수 함수만 — Firebase 의존 없음.
 */

/**
 * 공통형 패턴에서 특정 직원의 특정 날짜 근무코드 조회
 * @param pattern 공통형 패턴 배열 (길이 = totalEmployees × cycleDays)
 * @param employeeIndex 직원 인덱스 (0-based)
 * @param dayOffset 패턴 시작일로부터의 일수 차이
 * @param totalEmployees 전체 직원 수
 * @param fixedRows 고정 행 인덱스 배열 (0-based) — 해당 행의 직원은 순환하지 않음
 */
export function getCommonPatternCode(
    pattern: string[],
    employeeIndex: number,
    dayOffset: number,
    totalEmployees: number,
    fixedRows?: number[],
): string {
    if (pattern.length === 0 || totalEmployees === 0) return '';

    const patternLen = pattern.length;
    const cycleDays = patternLen / totalEmployees;

    // cycleDays가 정수가 아니면 기존 순환 방식 fallback
    if (cycleDays !== Math.floor(cycleDays) || cycleDays === 0) {
        const idx = ((dayOffset) % patternLen + patternLen) % patternLen;
        return pattern[Math.floor(idx)] || '';
    }

    const dayInCycle = ((dayOffset % cycleDays) + cycleDays) % cycleDays;

    // fixedRows가 없거나 비어있으면 → 전원 순환 (기존 동작)
    if (!fixedRows || fixedRows.length === 0) {
        const cycleIdx = Math.floor(((dayOffset % patternLen) + patternLen) / cycleDays) % totalEmployees;
        const rowIdx = (employeeIndex + cycleIdx) % totalEmployees;
        return pattern[rowIdx * cycleDays + dayInCycle] || '';
    }

    // 하이브리드: 고정 행 직원은 자기 행만, 나머지는 순환 가능한 행만 순환
    const fixedSet = new Set(fixedRows);

    if (fixedSet.has(employeeIndex)) {
        // 고정 행: 항상 자기 행만 반복
        return pattern[employeeIndex * cycleDays + dayInCycle] || '';
    }

    // 순환 행: 고정 행을 제외한 나머지 행 인덱스
    const rotatingRows = Array.from({ length: totalEmployees }, (_, i) => i)
        .filter(i => !fixedSet.has(i));
    const rotatingCount = rotatingRows.length;
    if (rotatingCount === 0) return '';

    // 이 직원이 순환 그룹에서 몇 번째인지
    const myRotatingIdx = rotatingRows.indexOf(employeeIndex);
    if (myRotatingIdx < 0) return '';

    // 순환 오프셋: cycleDays 주기마다 다음 행으로 이동
    const cycleNumber = Math.floor(((dayOffset % (cycleDays * rotatingCount)) + cycleDays * rotatingCount) / cycleDays) % rotatingCount;
    const rowIdx = rotatingRows[(myRotatingIdx + cycleNumber) % rotatingCount];
    return pattern[rowIdx * cycleDays + dayInCycle] || '';
}

/**
 * 개별형 패턴에서 특정 직원의 특정 날짜 근무코드 조회
 */
export function getIndividualPatternCode(
    patternData: string[],
    dayOffset: number,
): string {
    if (!patternData || patternData.length === 0) return '';
    const idx = ((dayOffset % patternData.length) + patternData.length) % patternData.length;
    return patternData[idx] || '';
}
