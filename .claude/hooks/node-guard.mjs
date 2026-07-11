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
    // 메시지 플래그(-m/--message, -b/--body, -t/--title) 바로 뒤의 따옴표 문자열만 판정에서 제외.
    // 커밋 메시지·PR 본문의 빌드 키워드 오탐은 막되, bash -c "npm run build"처럼
    // 따옴표 안이 실제 실행 명령인 경우는 계속 감지한다. \" 이스케이프 지원.
    const cmdForCheck = cmd.replace(
        /((?:^|\s)(?:-m|-b|-t|--message|--body|--title)[=\s]+)(?:"(?:\\.|[^"\\])*"|'[^']*')/g,
        '$1""'
    );
    const buildLike =
        /(npm(\.cmd)?\s+run\s+(build|preview)|vite(\.cmd)?\s+build|vitest|npm(\.cmd)?\s+test|test:e2e|playwright\s+test)/.test(
            cmdForCheck
        );
    const wrapped = /fnm\s+(exec|use)/.test(cmdForCheck);
    if (buildLike && !wrapped && major !== 22) {
        console.error(
            `기본 Node가 v${process.versions.node}입니다. 이 프로젝트의 빌드/테스트는 반드시 Node 22로 실행해야 합니다(Node 24는 Rollup 크래시). ` +
                `'fnm exec --using 22 -- npm.cmd run build' 형태로 래핑해서 다시 실행하세요.`
        );
        process.exit(2);
    }
    process.exit(0);
});
