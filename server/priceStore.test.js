import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createPriceStore } from "./priceStore.js";

const temps = [];

afterEach(() => {
  while (temps.length) {
    rmSync(temps.pop(), { recursive: true, force: true });
  }
});

const makeStore = () => {
  const dir = mkdtempSync(join(tmpdir(), "agprice-"));
  temps.push(dir);
  return createPriceStore(dir);
};

describe("priceStore", () => {
  it("writes and reads a full snapshot", () => {
    const store = makeStore();
    store.writeSnapshot({
      regions: [
        { id: 1, code: "msk", name: "Москва" },
        { id: 7, code: "ovb", name: "Новосибирск" },
      ],
      listsByRegion: {
        msk: [{ code: "1088663", price: 1185, m2: 0 }],
        ovb: [{ code: "1088663", price: 1437.45, m2: 0 }],
      },
      sourceUpdatedAt: "2026-12-25T17:00:01.847Z",
      syncedAt: "2026-12-26T06:00:00.000Z",
      source: "https://example.test",
    });

    expect(store.hasSnapshot()).toBe(true);
    expect(store.readMeta().sourceUpdatedAt).toBe("2026-12-25T17:00:01.847Z");
    expect(store.readRegions()).toHaveLength(2);
    expect(store.readPriceList("msk")[0].price).toBe(1185);
    expect(store.readPriceList("ovb")[0].price).toBe(1437.45);
  });
});
