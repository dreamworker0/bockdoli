// PostToolUse(Edit|Write) 훅: 정산 관련 파일 수정 시 검증 절차 리마인더를 모델 컨텍스트에 주입.
let input = '';
process.stdin.on('data', (d) => (input += d));
process.stdin.on('end', () => {
    let fp = '';
    try {
        const j = JSON.parse(input);
        fp = j?.tool_input?.file_path ?? j?.tool_response?.filePath ?? '';
    } catch {
        process.exit(0);
    }
    const norm = String(fp).replace(/\\/g, '/');
    if (/src\/lib\/(settlementCalc|calculations|overtimeOptimizer|validators)\.ts$/.test(norm)) {
        console.log(
            JSON.stringify({
                hookSpecificOutput: {
                    hookEventName: 'PostToolUse',
                    additionalContext:
                        '정산 관련 파일이 수정되었습니다. 커밋 전에 /verify-settlement 절차를 수행하세요: ' +
                        '(1) Node 22로 vitest 실행, (2) docs/manual.pdf·docs/roster.xlsx 원본 수치와 대조, ' +
                        '(3) 수치가 바뀌면 의도된 변경인지 확인 후 CHANGELOG.md에 기록.',
                },
            })
        );
    }
    process.exit(0);
});
