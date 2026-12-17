import { describe, expect, it } from "vitest";
import { JpegError, readOrientation, stripMetadata } from "./jpeg.ts";

const ascii = (text: string) => [...text].map((char) => char.charCodeAt(0));

function segment(marker: number, payload: number[]): number[] {
  const length = payload.length + 2;
  return [0xff, marker, length >> 8, length & 0xff, ...payload];
}

function u16(value: number, little: boolean): number[] {
  return little ? [value & 0xff, value >> 8] : [value >> 8, value & 0xff];
}

function u32(value: number, little: boolean): number[] {
  const bytes = [
    value >>> 24,
    (value >>> 16) & 0xff,
    (value >>> 8) & 0xff,
    value & 0xff,
  ];
  return little ? bytes.reverse() : bytes;
}

// an exif block holding one tag: orientation
function exif(orientation: number, little = true): number[] {
  return segment(0xe1, [
    ...ascii("Exif\0\0"),
    ...ascii(little ? "II" : "MM"),
    ...u16(42, little),
    ...u32(8, little),
    ...u16(1, little),
    ...u16(0x0112, little),
    ...u16(3, little),
    ...u32(1, little),
    ...u16(orientation, little),
    0,
    0,
    ...u32(0, little),
  ]);
}

const SOI = [0xff, 0xd8];
const JFIF = segment(0xe0, ascii("JFIF\0\x01\x01\0\0\x01\0\x01\0\0"));
const ICC = segment(0xe2, [...ascii("ICC_PROFILE\0"), 1, 1, 9, 9]);
const MPF = segment(0xe2, ascii("MPF\0index"));
const IPTC = segment(0xed, ascii("Photoshop 3.0\0"));
const COMMENT = segment(0xfe, ascii("taken at home"));
const TABLES = segment(0xdb, [0, 1, 2, 3]);
const SCAN = [...segment(0xda, [1, 2, 3]), 0x12, 0xff, 0x00, 0x34, 0xff, 0xd9];
const GAIN_MAP = [...SOI, ...exif(1), 0xff, 0xd9];

const iphoneLike = new Uint8Array([
  ...SOI,
  ...JFIF,
  ...exif(1),
  ...ICC,
  ...MPF,
  ...IPTC,
  ...COMMENT,
  ...TABLES,
  ...SCAN,
  ...GAIN_MAP,
]);

describe("stripMetadata", () => {
  it("keeps the image and colour profile, and drops everything else", () => {
    expect([...stripMetadata(iphoneLike)]).toEqual([
      ...SOI,
      ...JFIF,
      ...ICC,
      ...TABLES,
      ...SCAN,
    ]);
  });

  it("produces a jpeg it can read again, with nothing left to strip", () => {
    const once = stripMetadata(iphoneLike);
    expect(readOrientation(once)).toBeNull();
    expect([...stripMetadata(once)]).toEqual([...once]);
  });

  it("skips fill bytes between segments", () => {
    const padded = new Uint8Array([...SOI, 0xff, ...JFIF, ...SCAN]);
    expect([...stripMetadata(padded)]).toEqual([...SOI, ...JFIF, ...SCAN]);
  });

  it.each([
    { why: "it isn't a jpeg", bytes: ascii("GIF89a") },
    {
      why: "a segment runs past the end",
      bytes: [...SOI, 0xff, 0xe1, 0x10, 0x00, 1, 2],
    },
    { why: "there's no image data", bytes: [...SOI, ...JFIF] },
    {
      why: "the image never ends",
      bytes: [...SOI, ...JFIF, ...segment(0xda, [1]), 9, 9],
    },
  ])("rejects input when $why", ({ bytes }) => {
    expect(() => stripMetadata(new Uint8Array(bytes))).toThrow(JpegError);
  });
});

describe("readOrientation", () => {
  it.each([
    { order: "little-endian", little: true },
    { order: "big-endian", little: false },
  ])("reads $order exif", ({ little }) => {
    const bytes = new Uint8Array([...SOI, ...exif(6, little), ...SCAN]);
    expect(readOrientation(bytes)).toBe(6);
  });

  it("is null without exif", () => {
    expect(
      readOrientation(new Uint8Array([...SOI, ...JFIF, ...SCAN])),
    ).toBeNull();
  });
});
