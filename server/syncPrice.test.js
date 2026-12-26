import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createPriceStore } from "./priceStore.js";
import { createPriceSync } from "./syncPrice.js";

const temps = [];

afterEach(() => {
  while (temps.length) {
    rmSync(temps.pop(), { recursive: true, force: true });
  }
});

const makeStore = () => {
  const dir = mkdtempSync(join(tmpdir(), "agprice-sync-"));
  temps.push(dir);
  return createPriceStore(dir);
};

const snapshotFetch = ({ completedAt, price }) => async (url) => {
  if (url.endsWith("/api/v2/import/last")) {
    return { code: 200, data: { completed_at: completedAt } };
  }
  if (url.endsWith("/commerce/regions")) {
    return { code: 200, data: [{ id: 1, code: "msk", name: "Москва" }] };
  }
  if (url.includes("/commerce/price-list/")) {
    return {
      code: 200,
      data: [{ code: "1088663", product_name: "Vetonit", price, m2: 0 }],
    };
  }
  throw new Error(`unexpected url ${url}`);
};

describe("price sync", () => {
  it("stores a snapshot from the network", async () => {
    const store = makeStore();
    const syncApi = createPriceSync({
      store,
      upstreamUrl: "https://example.test",
      fetchJson: snapshotFetch({
        completedAt: "2026-12-25T17:00:01.847Z",
        price: 1185,
      }),
    });

    const status = await syncApi.sync({ force: true });
    expect(status.online).toBe(true);
    expect(status.hasSnapshot).toBe(true);
    expect(store.readPriceList("msk")[0].price).toBe(1185);
    expect(store.readMeta().sourceUpdatedAt).toBe("2026-12-25T17:00:01.847Z");
  });

  it("keeps the previous snapshot when the network is unavailable", async () => {
    const store = makeStore();
    store.writeSnapshot({
      regions: [{ id: 1, code: "msk", name: "Москва" }],
      listsByRegion: {
        msk: [{ code: "1088663", price: 1185 }],
      },
      sourceUpdatedAt: "2026-12-25T17:00:01.847Z",
      syncedAt: "2026-12-26T06:00:00.000Z",
      source: "https://example.test",
    });

    const syncApi = createPriceSync({
      store,
      upstreamUrl: "https://example.test",
      fetchJson: async () => {
        throw new Error("offline");
      },
    });

    const status = await syncApi.sync({ force: true });
    expect(status.online).toBe(false);
    expect(status.hasSnapshot).toBe(true);
    expect(store.readPriceList("msk")[0].price).toBe(1185);
    expect(store.readMeta().sourceUpdatedAt).toBe("2026-12-25T17:00:01.847Z");
  });
});
