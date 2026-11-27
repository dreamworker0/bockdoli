/**
 * BrandLogo — 복돌이 브랜드 마크 (근무표 2×2 칸: 주간·야간 / 휴무·주간)
 *
 * 48px 이하는 단순형(/favicon.svg), 그보다 크면 상세형(/icons/icon-512.svg)을 쓴다.
 * 두 파일의 원본은 scripts/generate-icons.ts — 모양을 바꿀 때는 그 스크립트를 고치고 다시 생성한다.
 * 옆에 '복돌이' 글자가 함께 있는 자리에서 쓰므로 장식 이미지로 처리한다(alt="").
 */
interface BrandLogoProps {
    /** 한 변 길이(px) */
    size?: number;
    className?: string;
}

export default function BrandLogo({ size = 40, className = '' }: BrandLogoProps) {
    const src = size <= 48 ? '/favicon.svg' : '/icons/icon-512.svg';
    return (
        <img
            src={src}
            width={size}
            height={size}
            alt=""
            aria-hidden="true"
            draggable={false}
            className={`shrink-0 select-none rounded-[22%] ${className}`}
        />
    );
}
