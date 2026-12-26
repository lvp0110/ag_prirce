import { describe, expect, it } from "vitest";
import { isAndroidDevice, isIosDevice } from "./installSupport.js";

describe("installSupport", () => {
  it("detects iPhone, iPad and Android", () => {
    expect(isIosDevice("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", "iPhone", 5)).toBe(true);
    expect(isIosDevice("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", "MacIntel", 5)).toBe(true);
    expect(isAndroidDevice("Mozilla/5.0 (Linux; Android 14; Pixel 8)")).toBe(true);
    expect(isIosDevice("Mozilla/5.0 (Linux; Android 14; Pixel 8)", "Linux armv8l", 5)).toBe(false);
    expect(isAndroidDevice("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)")).toBe(false);
  });
});
