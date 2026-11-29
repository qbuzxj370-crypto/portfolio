import type { ImageInfo } from "../lib/content.server";

/** 콘텐츠의 이미지 경로(/images/...)는 사이트 루트 기준이다. 하위 경로 배포에서는 앞에 기준 경로를 붙인다 */
const withBase = (path: string) => `${import.meta.env.BASE_URL}${path.replace(/^\//, "")}`;

/** 파생 이미지 경로: /images/projects/a.png → /images/projects/generated/a-480.webp */
const variantSrc = (src: string, width: number) =>
  withBase(src.replace(/\/([^/]+)\.[a-z]+$/, (_, name: string) => `/generated/${name}-${width}.webp`));

interface Props {
  src: string;
  alt: string;
  info: ImageInfo | undefined;
  /** 화면에서 이미지가 차지하는 폭 (srcset 선택 기준, DATA_MODEL 9.4) */
  sizes: string;
  eager?: boolean;
}

/** 프로젝트 대표 이미지. 파생 이미지가 있으면 srcset으로 고르게 하고, 원본 크기로 자리를 잡아 레이아웃이 밀리지 않게 한다 */
export function ProjectImage({ src, alt, info, sizes, eager = false }: Props) {
  const srcSet = info?.variants.length
    ? [...info.variants.map((w) => `${variantSrc(src, w)} ${w}w`), `${withBase(src)} ${info.width}w`].join(", ")
    : undefined;
  return (
    <img
      className="media-placeholder cut"
      src={withBase(src)}
      srcSet={srcSet}
      sizes={srcSet ? sizes : undefined}
      width={info?.width}
      height={info?.height}
      alt={alt}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
    />
  );
}
