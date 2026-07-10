---
description: PWA(Progressive Web App) 규칙. 서비스 워커, 매니페스트, 오프라인 처리 관련 코드를 수정할 때 참고한다.
---

# 📱 PWA 규칙

이 앱은 PWA로 배포되며, `vite-plugin-pwa`를 통해 서비스 워커를 관리한다.

---

## 1. 핵심 파일

| 파일 | 역할 |
|------|------|
| `public/manifest.json` | PWA 매니페스트 (앱 이름, 아이콘, 테마 색상) |
| `vite.config.js` | `VitePWA` 플러그인 설정 (캐시 전략, SW 옵션) |
| `scripts/generate-sw-config.js` | 빌드 시 SW 캐시 설정 자동 생성 |
| `src/components/common/InstallPrompt.tsx` | PWA 설치 안내 (Android/데스크톱) |
| `src/components/common/IOSInstallPrompt.tsx` | iOS PWA 설치 안내 |
| `src/components/common/UpdatePrompt.tsx` | 새 버전 업데이트 안내 |
| `src/components/common/OfflineBanner.tsx` | 오프라인 상태 안내 배너 |

---

## 2. 서비스 워커 전략

- **등록 방식**: `autoUpdate` (새 버전 감지 시 자동 업데이트)
- **캐시 전략**: `vite-plugin-pwa`가 Workbox 기반으로 자동 관리
- **프리캐시**: 빌드 시 생성되는 정적 에셋 자동 프리캐시
- **런타임 캐시**: API 호출은 캐시하지 않음 (Firestore 실시간 데이터)

---

## 3. 매니페스트 수정 규칙

`public/manifest.json` 수정 시:

```json
{
    "name": "앱 전체 이름",
    "short_name": "앱 짧은 이름",
    "start_url": "/",
    "display": "standalone",
    "theme_color": "#2563eb",
    "background_color": "#ffffff"
}
```

- **아이콘**: `public/` 디렉터리에 192x192, 512x512 PNG 파일 필수
- **테마 색상**: `primary-600` (`#2563eb`)과 일치시킨다
- **`index.html`의 `<meta name="theme-color">`과 동기화** 필수

---

## 4. 업데이트 처리

새 버전 배포 후 사용자에게 업데이트를 안내하는 흐름:

1. `vite-plugin-pwa`가 새 SW를 감지
2. `UpdatePrompt` 컴포넌트가 "업데이트" 배너 표시
3. 사용자가 "업데이트" 클릭 → SW 활성화 → 페이지 리로드

> ⚠️ `UpdatePrompt` 컴포넌트를 제거하거나 비활성화하면 사용자가 오래된 버전에 머물 수 있다.

---

## 5. 오프라인 처리

- `OfflineBanner`: `navigator.onLine` 상태를 감지하여 오프라인 안내 표시
- Firestore의 오프라인 지속성(persistence)은 Firebase SDK가 자동 관리
- 오프라인 상태에서도 캐시된 데이터로 UI 표시 가능

---

## 6. 아이콘 생성

```bash
# sharp 라이브러리로 아이콘 리사이즈
node scripts/generate-icons.js
```

새 아이콘 추가 시 `manifest.json`의 `icons` 배열도 함께 업데이트한다.

---

## 7. 주의사항

1. **개발 환경에서는 SW 비활성**: 개발 서버에서는 서비스 워커가 동작하지 않는다
2. **빌드 후 테스트**: SW 관련 변경은 `npm run build && npm run preview`로 확인
3. **캐시 무효화**: 배포 후 기존 캐시가 문제가 되면 SW 버전 변경으로 강제 갱신
4. **인앱 브라우저**: KakaoTalk/Instagram 등 인앱 브라우저에서는 PWA 설치가 불가 → 외부 브라우저 유도
