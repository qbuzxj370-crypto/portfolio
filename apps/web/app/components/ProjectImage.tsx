import type { ImageInfo } from "../lib/content.server";

/** 콘텐츠의 이미지 경로(/images/...)는 사이트 루트 기준이다. 기본 경로 배포에서는 앞에 기준 경로를 붙인다 */
export const withBase = (path: string) => `${import.meta.env.BASE_URL}${path.replace(/^\//, "")}`;

/** 파생 이미지 경로: /images/projects/a.png → /images/projects/generated/a-480.webp */
const variantSrc = (src: string, width: number) =>
  withBase(src.replace(/\/([^/]+)\.[a-z]+$/, (_, name: string) => `/generated/${name}-${width}.webp`));

/** 파생 이미지가 있으면 폭별 후보 목록, 없으면 undefined(원본만) */
const srcSetOf = (src: string, info: ImageInfo | undefined) =>
  info?.variants.length
    ? [...info.variants.map((w) => `${variantSrc(src, w)} ${w}w`), `${withBase(src)} ${info.width}w`].join(", ")
    : undefined;

interface Props {
  src: string;
  alt: string;
  info: ImageInfo | undefined;
  /** 화면에서 이미지가 차지하는 폭 (srcset 선택 기준, DATA_MODEL 9.4) */
  sizes: string;
  eager?: boolean;
  /** 설계 그림: 가장자리 상자까지 읽혀야 해서 비율과 상관없이 잘라내지 않고 흰 바탕에 전체를 보인다 */
  whole?: boolean;
}

/** 이보다 세로로 긴 이미지(모바일 화면 등)는 틀을 채우면 위아래가 크게 잘린다 */
const TALL_RATIO = 1.2;

/** 프로젝트 대표 이미지. 파생 이미지가 있으면 srcset으로 고르게 하고, 원본 크기로 자리를 잡아 레이아웃이 밀리지 않게 한다 */
export function ProjectImage({ src, alt, info, sizes, eager = false, whole = false }: Props) {
  const srcSet = srcSetOf(src, info);
  // 틀 비율은 모든 이미지가 같게 두고(목록 정렬), 세로형만 잘라내지 않고 가운데 맞춘다
  const tall = info !== undefined && info.width / info.height < TALL_RATIO;
  return (
    <img
      className={whole ? "media-placeholder media--contain media--whole" : tall ? "media-placeholder media--contain cut" : "media-placeholder cut"}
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

const isTall = (info: ImageInfo | undefined) => info !== undefined && info.width / info.height < TALL_RATIO;

/** 가로 틀에 나란히 놓는 세로 화면 수 */
const STRIP_MAX = 3;
/** 나란히 놓인 한 장의 폭: 가장 넓은 틀(상세 1120px)의 1/3 */
const STRIP_SIZES = "(max-width: 1200px) 34vw, 380px";

/**
 * 대표 이미지가 세로형(앱 화면)이면 가로 틀 가운데 한 장만 작게 남는다.
 * 그럴 때는 기능 화면 중 세로형을 함께 골라 최대 3장을 나란히 보인다. 합친 파일은 만들지 않는다 (DD-012)
 */
export function coverImages(
  p: { image: string | null; features: { image: string | null }[] },
  images: Record<string, ImageInfo>,
): string[] {
  if (!p.image) return [];
  if (!isTall(images[p.image])) return [p.image];
  const tall = [p.image, ...p.features.map((f) => f.image)].filter((src): src is string => src !== null && isTall(images[src]));
  return [...new Set(tall)].slice(0, STRIP_MAX);
}

interface CoverProps {
  project: { title: string; image: string | null; features: { image: string | null }[] };
  images: Record<string, ImageInfo>;
  sizes: string;
  eager?: boolean;
}

/** 프로젝트 대표 시각 자료: 이미지 한 장, 또는 세로 화면 여러 장을 한 틀에 나란히 */
export function ProjectCover({ project, images, sizes, eager = false }: CoverProps) {
  const list = coverImages(project, images);
  const [first] = list;
  if (!first) return null;
  const alt = `${project.title} 대표 이미지`;
  if (list.length === 1) return <ProjectImage src={first} alt={alt} info={images[first]} sizes={sizes} eager={eager} />;
  return (
    <div className="media-placeholder media-strip cut" role="img" aria-label={`${project.title} 화면 ${list.length}장`}>
      {list.map((src) => {
        const info = images[src];
        const srcSet = srcSetOf(src, info);
        return (
          <img
            key={src}
            src={withBase(src)}
            srcSet={srcSet}
            sizes={srcSet ? STRIP_SIZES : undefined}
            width={info?.width}
            height={info?.height}
            alt=""
            loading={eager ? "eager" : "lazy"}
            decoding="async"
          />
        );
      })}
    </div>
  );
}
