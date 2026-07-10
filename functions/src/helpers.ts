/**
 * helpers — Cloud Functions 공통 유틸리티
 * 구조화 로깅
 */
type Severity = "INFO" | "WARNING" | "ERROR";

/**
 * 구조화 로깅 — Cloud Logging에서 severity 기반 필터링 가능
 */
export function log(
    severity: Severity,
    functionName: string,
    message: string,
    extra: Record<string, unknown> = {}
): void {
    const entry = {
        severity,
        function: functionName,
        message,
        timestamp: new Date().toISOString(),
        ...extra,
    };

    if (severity === "ERROR") {
        console.error(JSON.stringify(entry));
    } else if (severity === "WARNING") {
        console.warn(JSON.stringify(entry));
    } else {
        console.log(JSON.stringify(entry));
    }
}
