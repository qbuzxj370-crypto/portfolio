import { type MouseEvent, type ReactNode, useState } from "react";
import Lightbox from "yet-another-react-lightbox";
import Captions from "yet-another-react-lightbox/plugins/captions";
import Counter from "yet-another-react-lightbox/plugins/counter";
import Zoom from "yet-another-react-lightbox/plugins/zoom";
import "yet-another-react-lightbox/styles.css";
import "yet-another-react-lightbox/plugins/captions.css";
import "yet-another-react-lightbox/plugins/counter.css";
import type { ImageInfo } from "../lib/content.server";
import { withBase } from "./ProjectImage";

export interface ViewerImage {
  src: string;
  title: string;
}

const LABELS = {
  Previous: "이전 이미지",
  Next: "다음 이미지",
  Close: "닫기",
  "Zoom in": "확대",
  "Zoom out": "축소",
  Lightbox: "이미지 크게 보기",
  Carousel: "이미지 목록",
  "Photo gallery": "이미지 목록",
  Slide: "이미지",
  "{index} of {total}": "{total}장 중 {index}번째",
};

/**
 * 상세 페이지 이미지를 라이트박스로 크게 본다. 페이지의 이미지를 한 묶음으로 넘겨 보며 확대할 수 있다.
 * trigger로 감싼 이미지를 누르면 열린다. 스크립트가 없거나 새 탭으로 열면 링크로 원본을 연다.
 */
export function useImageViewer(list: ViewerImage[], images: Record<string, ImageInfo>) {
  const [index, setIndex] = useState(-1);

  const open = (src: string) => (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    setIndex(list.findIndex((i) => i.src === src));
  };

  const trigger = (src: string, children: ReactNode) => (
    <a className="zoomable" href={withBase(src)} onClick={open(src)}>
      {children}
    </a>
  );

  const viewer = (
    <Lightbox
      open={index >= 0}
      index={index}
      close={() => setIndex(-1)}
      slides={list.map((i) => ({ src: withBase(i.src), alt: i.title, title: i.title, width: images[i.src]?.width, height: images[i.src]?.height }))}
      plugins={[Captions, Counter, Zoom]}
      labels={LABELS}
      controller={{ closeOnBackdropClick: true }}
    />
  );

  return { trigger, viewer };
}
