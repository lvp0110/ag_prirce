import { describe, expect, it } from "vitest";
import { formatUpdatedAt } from "./formatUpdatedAt.js";

describe("formatUpdatedAt", () => {
  it("formats an ISO date for the price header", () => {
    const formatted = formatUpdatedAt("2026-12-25T17:00:01.847Z");
    expect(formatted).toMatch(/25\.12\.2026/);
    expect(formatted).toMatch(/\d{2}:\d{2}/);
  });

  it("returns an empty string for invalid values", () => {
    expect(formatUpdatedAt("")).toBe("");
    expect(formatUpdatedAt("not-a-date")).toBe("");
  });
});
