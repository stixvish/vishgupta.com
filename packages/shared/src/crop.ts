import type { Photo } from "./photos.ts";

type Focus = Photo["focus"];

// the part of the image a crop keeps, as fractions of the image's width and height
export interface CropBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

// centers the focus point in a crop of the given width-to-height ratio, stopping at the image's edges
export function cropBox(
  focus: Focus,
  imageWidth: number,
  imageHeight: number,
  ratio: number,
): CropBox {
  const imageRatio = imageWidth / imageHeight;
  // a wider crop keeps the full width and cuts height; a narrower one keeps the full height
  const width = ratio >= imageRatio ? 1 : ratio / imageRatio;
  const height = ratio >= imageRatio ? imageRatio / ratio : 1;
  return {
    left: clamp(focus.x / 100 - width / 2, 0, 1 - width),
    top: clamp(focus.y / 100 - height / 2, 0, 1 - height),
    width,
    height,
  };
}

// the css object-position that shows exactly this box in an element of the crop's shape
export function objectPosition(box: CropBox): string {
  const x = box.width < 1 ? (box.left / (1 - box.width)) * 100 : 50;
  const y = box.height < 1 ? (box.top / (1 - box.height)) * 100 : 50;
  return `${round(x)}% ${round(y)}%`;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}
