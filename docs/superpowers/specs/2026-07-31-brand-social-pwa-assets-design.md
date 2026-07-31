# 복돌이 브랜드·소셜·PWA 이미지 구성

## 목표

기존 `public/icons/icon-512.svg`의 파란색 건물·근무표 마크를 단일 브랜드 원본으로 유지하면서 브라우저, SNS 공유, iOS, Android PWA 설치 화면에 일관된 이미지를 제공한다.

## 자산 구성

- `favicon.svg`: 기존 브랜드 SVG를 브라우저 파비콘으로 제공한다.
- `favicon-32x32.png`: SVG 파비콘을 지원하지 않는 환경을 위한 PNG 대체 자산이다.
- `apple-touch-icon.png`: iOS 홈 화면용 180×180 PNG다.
- `icon-192.png`, `icon-512.png`: PWA 일반 설치 아이콘이다.
- `icon-maskable-512.png`: 운영체제 마스크에 잘리지 않도록 브랜드 마크 주변에 안전 여백을 둔 전용 512×512 아이콘이다.
- `og-image.png`: 1200×630 크기의 소셜 공유 이미지다. 파란색 브랜드 배경, 건물·근무표 마크, 서비스명 `복돌이`, 설명 `사회복지시설 교대근무 관리`를 담는다.

모든 래스터 자산은 기존 `sharp` 의존성과 생성 스크립트를 사용해 SVG 원본에서 재현 가능하게 만든다. 새 패키지는 추가하지 않는다.

## HTML 메타데이터

`index.html`에 다음 항목을 구성한다.

- 표준 파비콘과 Apple Touch Icon 링크
- canonical URL: `https://bockdoli.web.app/`
- Open Graph: type, locale, site name, title, description, URL, 이미지, 이미지 크기와 대체 텍스트
- Twitter Card: `summary_large_image`, title, description, 이미지와 대체 텍스트

기존 페이지 제목과 PWA 관련 메타데이터는 유지하되 설명 문구는 매니페스트와 일치시킨다.

## PWA 매니페스트

일반 아이콘과 maskable 아이콘을 서로 다른 파일로 선언한다. 기존 모바일·데스크톱 스크린샷, 앱 범위, 표시 방식, 테마 색상은 변경하지 않는다.

## 검증

- 생성된 PNG의 파일 존재 여부와 픽셀 크기를 `sharp`로 확인한다.
- `manifest.json`이 유효한 JSON이고 선언한 파일이 모두 존재하는지 확인한다.
- HTML에 canonical, Open Graph, Twitter Card, 파비콘 링크가 모두 포함됐는지 검색한다.
- Node.js 22로 프로덕션 빌드를 실행한다.

## 범위 제외

- 앱 내부 레이아웃이나 `🗓️` 이모지 변경
- PWA 스크린샷 재촬영
- Firebase 배포
- 기존 SVG 브랜드 마크의 형태 변경
