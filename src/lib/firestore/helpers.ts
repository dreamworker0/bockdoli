import type { DocumentSnapshot, QueryDocumentSnapshot } from 'firebase/firestore';

/** Firestore 문서 스냅샷 → { id, ...data } 객체 (타입 단언 헬퍼) */
export function snapToDoc<T>(snap: DocumentSnapshot | QueryDocumentSnapshot): T & { id: string } {
    return { id: snap.id, ...(snap.data() as T) };
}
