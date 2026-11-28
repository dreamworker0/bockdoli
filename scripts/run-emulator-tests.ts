/**
 * 에뮬레이터 통합 테스트 실행기 — 보안 규칙(Firestore·Storage) + Cloud Functions 로직
 *
 * firebase emulators:exec 로 Firestore·Auth·Storage 에뮬레이터를 띄우고 그 안에서
 * vitest(에뮬레이터 전용 설정)를 실행한다. 테스트 코드는 functions/test/ 에 있다.
 *
 * - 포트: 실행할 때마다 빈 포트를 새로 잡아 임시 firebase.json 을 만든다.
 *   CI 셀프호스티드 러너 두 대(bock-1·bock-2)가 같은 PC(WSL mirrored 네트워킹)에서
 *   동시에 돌거나 로컬 dev 서버가 떠 있어도 기본 포트(8080 등)와 충돌하지 않게 하려는 것이다.
 * - 프로젝트: demo-bockdoli — demo- 접두사는 실제 GCP 프로젝트에 연결하지 않는 오프라인 모드다.
 * - firebase-tools: 저장소 의존성으로 두지 않고 deploy.yml 과 같은 고정 버전을 npx 로 받는다.
 *   FIREBASE_CLI 환경변수로 다른 실행 파일을 지정할 수 있다(예: 전역 설치된 firebase.cmd).
 * - Java 21 이상이 필요하다(Firestore·Storage 에뮬레이터).
 *
 * 사용: npm run test:emulator  (Node 22)
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** deploy.yml 의 FIREBASE_TOOLS 와 같은 버전으로 유지한다 */
const FIREBASE_TOOLS = 'firebase-tools@15.31.0';
const PROJECT_ID = 'demo-bockdoli';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function freePort(): Promise<number> {
    return new Promise((resolve, reject) => {
        const server = net.createServer();
        server.unref();
        server.on('error', reject);
        server.listen(0, '127.0.0.1', () => {
            const address = server.address();
            const port = typeof address === 'object' && address ? address.port : 0;
            server.close(() => resolve(port));
        });
    });
}

async function main(): Promise<void> {
    const host = '127.0.0.1';
    const [firestore, firestoreWs, auth, storage, hub, logging] = await Promise.all(
        Array.from({ length: 6 }, () => freePort())
    );

    const config = {
        firestore: { rules: path.join(ROOT, 'firestore.rules') },
        storage: { rules: path.join(ROOT, 'storage.rules') },
        emulators: {
            singleProjectMode: true,
            firestore: { host, port: firestore, websocketPort: firestoreWs },
            auth: { host, port: auth },
            storage: { host, port: storage },
            hub: { host, port: hub },
            logging: { host, port: logging },
            ui: { enabled: false },
        },
    };

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bockdoli-emulator-'));
    const configPath = path.join(tmpDir, 'firebase.json');
    fs.writeFileSync(configPath, JSON.stringify(config, null, 2));

    const firebase = process.env.FIREBASE_CLI || `npx --yes ${FIREBASE_TOOLS}`;
    const extraArgs = process.argv.slice(2).join(' ');
    const testCommand = `npx vitest run --config vitest.emulator.config.js ${extraArgs}`.trim();
    const command = [
        firebase,
        'emulators:exec',
        `--config "${configPath}"`,
        `--project ${PROJECT_ID}`,
        '--only firestore,auth,storage',
        `"${testCommand}"`,
    ].join(' ');

    console.log(`[emulator] Firestore ${firestore} · Auth ${auth} · Storage ${storage}`);

    const child = spawn(command, { cwd: ROOT, shell: true, stdio: 'inherit' });
    child.on('exit', (code, signal) => {
        fs.rmSync(tmpDir, { recursive: true, force: true });
        if (signal) {
            console.error(`[emulator] 종료 신호: ${signal}`);
            process.exit(1);
        }
        process.exit(code ?? 1);
    });
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
