const { initializeApp, applicationDefault } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');

// Firebase CLI 인증 사용
process.env.GOOGLE_APPLICATION_CREDENTIALS = '';

initializeApp({
    projectId: 'bockdoli',
    credential: applicationDefault(),
});

async function main() {
    const uid = 'SQZIYPngYCQkCctHFAUYm6qT1VT2';
    const orgId = 'jMz5hnuLN2jhQdJNTNvZ';

    const db = getFirestore();
    const userRef = db.collection('users').doc(uid);

    const snap = await userRef.get();
    if (!snap.exists) {
        console.error('사용자 문서가 존재하지 않습니다:', uid);
        process.exit(1);
    }

    const data = snap.data();
    console.log('현재 organizationId:', data.organizationId || '(없음)');

    await userRef.update({ organizationId: orgId });
    console.log(`organizationId를 '${orgId}'로 설정 완료!`);

    process.exit(0);
}

main().catch(err => { console.error(err); process.exit(1); });
