// PreToolUse(Bash|PowerShell) 훅: 기본 Node가 24가 아닐 때 fnm 래핑 없이 빌드/테스트 실행 시 차단.
// CI·배포 워크플로와 Functions 런타임(nodejs24)이 Node 24라 로컬도 같은 버전으로 맞춘다.
// (2026-12 Node 22에서 전환. Node 22 시절엔 Node 24가 Rollup 크래시를 냈으나 Vite 8(Rolldown)에서는 재현되지 않는다.)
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
    if (buildLike && !wrapped && major !== 24) {
        console.error(
            `기본 Node가 v${process.versions.node}입니다. 이 프로젝트의 빌드/테스트는 반드시 Node 24로 실행해야 합니다(CI·배포와 같은 버전). ` +
                `'fnm exec --using 24 -- npm.cmd run build' 형태로 래핑해서 다시 실행하세요.`
        );
        process.exit(2);
    }
    process.exit(0);
});
