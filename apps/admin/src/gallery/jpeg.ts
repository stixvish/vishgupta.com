// segments that only carry metadata: app1 (exif, xmp), app12, app13 (iptc), comments
const METADATA_MARKERS = new Set([0xe1, 0xec, 0xed, 0xfe]);
const APP2 = 0xe2;
const START_OF_SCAN = 0xda;
const ICC_PROFILE = "ICC_PROFILE\0";

export class JpegError extends Error {}

function startsWith(view: DataView, offset: number, text: string): boolean {
  if (offset + text.length > view.byteLength) {
    return false;
  }
  for (let i = 0; i < text.length; i++) {
    if (view.getUint8(offset + i) !== text.charCodeAt(i)) {
      return false;
    }
  }
  return true;
}

interface Segment {
  marker: number;
  // where the segment starts (its 0xff), where its payload starts, and where it ends
  start: number;
  payload: number;
  end: number;
}

// the header segments, up to (not including) the start of scan
function readHeader(bytes: Uint8Array): {
  segments: Segment[];
  scanStart: number;
} {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.byteLength < 4 || view.getUint16(0) !== 0xffd8) {
    throw new JpegError("not a jpeg");
  }
  const segments: Segment[] = [];
  let offset = 2;
  while (offset + 4 <= view.byteLength) {
    if (view.getUint8(offset) !== 0xff) {
      throw new JpegError(`expected a marker at byte ${offset}`);
    }
    const marker = view.getUint8(offset + 1);
    if (marker === 0xff) {
      // fill byte before a marker
      offset += 1;
      continue;
    }
    if (marker === START_OF_SCAN) {
      return { segments, scanStart: offset };
    }
    // the length counts its own two bytes but not the marker
    const end = offset + 2 + view.getUint16(offset + 2);
    if (end > view.byteLength) {
      throw new JpegError(`segment at byte ${offset} runs past the end`);
    }
    segments.push({ marker, start: offset, payload: offset + 4, end });
    offset = end;
  }
  throw new JpegError("no image data");
}

// the image ends at the first end-of-image marker; anything after it (like an hdr gain map) is dropped
function scanEnd(bytes: Uint8Array, scanStart: number): number {
  for (let i = scanStart; i + 1 < bytes.length; i++) {
    if (bytes[i] === 0xff && bytes[i + 1] === 0xd9) {
      return i + 2;
    }
  }
  throw new JpegError("no end of image");
}

// the exif orientation (1 means upright), or null without exif
export function readOrientation(bytes: Uint8Array): number | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (const segment of readHeader(bytes).segments) {
    if (
      segment.marker !== 0xe1 ||
      !startsWith(view, segment.payload, "Exif\0\0")
    ) {
      continue;
    }
    const tiff = segment.payload + 6;
    const little = view.getUint16(tiff) === 0x4949;
    const ifd = tiff + view.getUint32(tiff + 4, little);
    const count = view.getUint16(ifd, little);
    for (let entry = 0; entry < count; entry++) {
      const at = ifd + 2 + entry * 12;
      if (at + 12 > segment.end) {
        break;
      }
      if (view.getUint16(at, little) === 0x0112) {
        return view.getUint16(at + 8, little);
      }
    }
    return null;
  }
  return null;
}

// copies the jpeg without its metadata; keeps the image data and the colour profile
export function stripMetadata(bytes: Uint8Array): Uint8Array {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const { segments, scanStart } = readHeader(bytes);
  const kept = segments.filter(
    (segment) =>
      !METADATA_MARKERS.has(segment.marker) &&
      // app2 holds the colour profile, but also apple's multi-picture index; keep only the profile
      (segment.marker !== APP2 ||
        startsWith(view, segment.payload, ICC_PROFILE)),
  );
  const parts = [
    bytes.subarray(0, 2),
    ...kept.map((segment) => bytes.subarray(segment.start, segment.end)),
    bytes.subarray(scanStart, scanEnd(bytes, scanStart)),
  ];
  const out = new Uint8Array(
    parts.reduce((total, part) => total + part.length, 0),
  );
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

export interface Size {
  width: number;
  height: number;
}

// frame headers hold the pixel size; c4, c8 and cc sit in the same range but aren't frames
function isFrame(marker: number): boolean {
  return (
    marker >= 0xc0 &&
    marker <= 0xcf &&
    marker !== 0xc4 &&
    marker !== 0xc8 &&
    marker !== 0xcc
  );
}

// the real pixel size, read from the file itself rather than trusted from icloud
export function readSize(bytes: Uint8Array): Size {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.byteLength < 4 || view.getUint16(0) !== 0xffd8) {
    throw new JpegError("not a jpeg");
  }
  let offset = 2;
  while (offset + 4 <= view.byteLength) {
    if (view.getUint8(offset) !== 0xff) {
      throw new JpegError("expected a marker");
    }
    const marker = view.getUint8(offset + 1);
    if (marker === 0xff) {
      // padding byte before a marker
      offset += 1;
      continue;
    }
    if (marker === 0xda || marker === 0xd9) {
      // image data or the end, and still no frame header
      break;
    }
    const length = view.getUint16(offset + 2);
    if (length < 2) {
      throw new JpegError("bad segment length");
    }
    if (isFrame(marker)) {
      if (offset + 9 > view.byteLength) {
        break;
      }
      const height = view.getUint16(offset + 5);
      const width = view.getUint16(offset + 7);
      if (width === 0 || height === 0) {
        throw new JpegError("frame has no size");
      }
      return { width, height };
    }
    offset += 2 + length;
  }
  throw new JpegError("no frame header");
}
