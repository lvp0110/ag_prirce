import {
  fetchUpstreamJson,
  readSourceUpdatedAt,
  unwrapList,
} from "./upstream.js";

const SYNC_DEBOUNCE_MS = 15000;

export const createPriceSync = ({ store, upstreamUrl, fetchJson = fetchUpstreamJson }) => {
  const upstream = String(upstreamUrl || "").replace(/\/$/, "");
  let syncPromise = null;
  let lastAttemptAt = 0;
  let lastResult = {
    online: false,
    updated: false,
    error: null,
  };

  const getStatus = () => ({
    ...lastResult,
    syncing: Boolean(syncPromise),
    hasSnapshot: store.hasSnapshot(),
    meta: store.readMeta(),
  });

  const downloadSnapshot = async () => {
    let sourceUpdatedAt = null;
    try {
      sourceUpdatedAt = readSourceUpdatedAt(
        await fetchJson(`${upstream}/api/v2/import/last`)
      );
    } catch {
      sourceUpdatedAt = null;
    }

    const regions = unwrapList(await fetchJson(`${upstream}/commerce/regions`))
      .map((row) => ({
        id: row?.id ?? null,
        code: String(row?.code ?? "").trim(),
        name: String(row?.name ?? "").trim(),
      }))
      .filter((row) => row.code);

    if (!regions.length) {
      throw new Error("empty region catalog");
    }

    const listsByRegion = {};
    for (const region of regions) {
      listsByRegion[region.code] = unwrapList(
        await fetchJson(
          `${upstream}/commerce/price-list/${encodeURIComponent(region.code)}`
        )
      );
    }

    const syncedAt = new Date().toISOString();
    const meta = store.writeSnapshot({
      regions,
      listsByRegion,
      sourceUpdatedAt: sourceUpdatedAt || syncedAt,
      syncedAt,
      source: upstream,
    });

    return meta;
  };

  const runSync = async ({ force = false } = {}) => {
    const now = Date.now();
    if (!force && now - lastAttemptAt < SYNC_DEBOUNCE_MS && store.hasSnapshot()) {
      return getStatus();
    }
    lastAttemptAt = now;

    try {
      const previous = store.readMeta()?.sourceUpdatedAt ?? null;
      let remoteUpdatedAt = null;
      try {
        remoteUpdatedAt = readSourceUpdatedAt(
          await fetchJson(`${upstream}/api/v2/import/last`)
        );
      } catch {
        remoteUpdatedAt = null;
      }

      if (
        !force &&
        store.hasSnapshot() &&
        remoteUpdatedAt &&
        previous &&
        remoteUpdatedAt === previous
      ) {
        lastResult = { online: true, updated: false, error: null };
        return getStatus();
      }

      const meta = await downloadSnapshot();
      lastResult = {
        online: true,
        updated: meta.sourceUpdatedAt !== previous,
        error: null,
      };
      return getStatus();
    } catch (error) {
      lastResult = {
        online: false,
        updated: false,
        error: error instanceof Error ? error.message : "sync failed",
      };
      return getStatus();
    }
  };

  const sync = (options) => {
    if (syncPromise) return syncPromise;
    syncPromise = runSync(options).finally(() => {
      syncPromise = null;
    });
    return syncPromise;
  };

  return { sync, getStatus };
};
