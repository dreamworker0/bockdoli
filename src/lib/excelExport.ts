/**
 * 엑셀 다운로드 유틸리티
 * 범용 데이터를 엑셀 파일로 내보냅니다.
 */

import * as XLSX from 'xlsx';

/**
 * 데이터를 엑셀 파일로 다운로드
 * @param rows - 객체 배열 (각 키가 열 제목)
 * @param filename - 파일명 (확장자 제외)
 * @param sheetName - 시트 이름
 */
export function downloadExcel(
    rows: Record<string, any>[],
    filename = '데이터',
    { sheetName = 'Sheet1', onError }: { sheetName?: string; onError?: (msg: string) => void } = {}
) {
    if (!rows || rows.length === 0) {
        onError?.('다운로드할 데이터가 없습니다.');
        return false;
    }

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
    XLSX.writeFile(wb, `${filename}.xlsx`);
    return true;
}
