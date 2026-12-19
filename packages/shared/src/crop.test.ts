import { describe, expect, it } from "vitest";
import { cropBox, objectPosition } from "./crop.ts";

// a 3:4 portrait, like apple's medium jpegs
const WIDTH = 1536;
const HEIGHT = 2048;

describe("cropBox", () => {
  it("centers the focus point when the crop has room", () => {
    const box = cropBox({ x: 50, y: 40 }, WIDTH, HEIGHT, 1);
    expect(box.width).toBe(1);
    expect(box.height).toBe(0.75);
    expect(box.top + box.height / 2).toBeCloseTo(0.4);
  });

  it("stops at the edge instead of leaving the image", () => {
    const box = cropBox({ x: 50, y: 5 }, WIDTH, HEIGHT, 1);
    expect(box.top).toBe(0);
  });

  it("cuts the sides when the crop is narrower than the image", () => {
    const box = cropBox({ x: 30, y: 50 }, WIDTH, HEIGHT, 9 / 16);
    expect(box.height).toBe(1);
    expect(box.width).toBeCloseTo(0.75);
    expect(box.left + box.width / 2).toBeCloseTo(0.375);
  });

  it("keeps the whole image when the shapes match", () => {
    expect(cropBox({ x: 10, y: 90 }, WIDTH, HEIGHT, 3 / 4)).toEqual({
      left: 0,
      top: 0,
      width: 1,
      height: 1,
    });
  });
});

describe("objectPosition", () => {
  it("turns a box into the matching css position", () => {
    expect(objectPosition({ left: 0, top: 0.125, width: 1, height: 0.75 })).toBe("50% 50%");
    expect(objectPosition({ left: 0, top: 0.25, width: 1, height: 0.75 })).toBe("50% 100%");
    expect(objectPosition({ left: 0, top: 0, width: 1, height: 0.75 })).toBe("50% 0%");
  });
});
