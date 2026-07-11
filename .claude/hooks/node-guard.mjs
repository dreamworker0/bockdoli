// PreToolUse(Bash|PowerShell) 훅: Node 22 래핑 없이 빌드/테스트 실행 시 차단.
// Node 24에서는 vite build가 Rollup 스택 오버플로우로 크래시한다.
let input = '';
process.stdin.on('data', (d) => (input += d));
process.stdin.on('end', () => {
    let cmd = '';
    try {
        cmd = JSON.parse(input)?.tool_input?.command ?? '';
    } catch {
        process.exit(0);
    }
    const major = Number(process.versions.node.split('.')[0]);
    // 따옴표 안 문자열(커밋 메시지 등 데이터 인자)은 빌드 키워드 판정에서 제외 — 오탐 방지
    const cmdForCheck = cmd.replace(/"[^"]*"|'[^']*'/g, '""');
    const buildLike =
        /(npm(\.cmd)?\s+run\s+(build|preview)|vite(\.cmd)?\s+build|vitest|npm(\.cmd)?\s+test|test:e2e|playwright\s+test)/.test(
            cmdForCheck
        );
    const wrapped = /fnm\s+(exec|use)/.test(cmd);
    if (buildLike && !wrapped && major !== 22) {
        console.error(
            `기본 Node가 v${process.versions.node}입니다. 이 프로젝트의 빌드/테스트는 반드시 Node 22로 실행해야 합니다(Node 24는 Rollup 크래시). ` +
                `'fnm exec --using 22 -- npm.cmd run build' 형태로 래핑해서 다시 실행하세요.`
        );
        process.exit(2);
    }
    process.exit(0);
});
