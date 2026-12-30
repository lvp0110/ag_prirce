import { useEffect, useState } from "react";

/**
 * Прайс читается из локального снимка в папке проекта:
 *   GET /local/price/meta
 *   GET /local/price/regions
 *   GET /local/price/price-list/{regionCode}
 *
 * Локальный сервер при наличии сети обновляет снимок из ConstrTodo.
 */
const withBase = (path) =>
  `${import.meta.env.BASE_URL}${String(path).replace(/^\//, "")}`;

const useStaticSnapshot = import.meta.env.VITE_STATIC_PRICE === "1";

const fetchJson = async (path) => {
  const response = await fetch(path, {
    method: "GET",
    headers: { accept: "application/json" },
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(body?.error || `HTTP ${response.status}`);
  }
  return body;
};

const fetchPriceJson = async (localPath, staticPath) => {
  if (useStaticSnapshot) {
    return fetchJson(withBase(staticPath));
  }
  try {
    return await fetchJson(withBase(localPath));
  } catch (localError) {
    try {
      return await fetchJson(withBase(staticPath));
    } catch {
      throw localError;
    }
  }
};

const NORMALIZE_SCHEMA_VERSION = 2;

const cache = {
  list: [],
  regions: [],
  regionCatalog: [],
  selectedRegion: "",
  loaded: false,
  loadingPromise: null,
  refreshPromise: null,
  error: null,
  schemaVersion: 0,
  listByRegion: new Map(),
  sourceUpdatedAt: null,
  online: false,
};

const invalidatePriceCacheIfStale = () => {
  if (cache.schemaVersion === NORMALIZE_SCHEMA_VERSION) return;
  cache.schemaVersion = NORMALIZE_SCHEMA_VERSION;
  cache.loaded = false;
  cache.list = [];
  cache.listByRegion = new Map();
  cache.regionCatalog = [];
  cache.regions = [];
  cache.loadingPromise = null;
  cache.refreshPromise = null;
  cache.error = null;
  cache.sourceUpdatedAt = null;
  cache.online = false;
};

const DEFAULT_REGION_CANDIDATES = ["msk", "moscow", "москва"];

const listeners = new Set();

const notifyListeners = () => {
  listeners.forEach((listener) => listener());
};

const toNumberOrUndefined = (value) => {
  if (value == null || value === "") return undefined;
  const normalized = typeof value === "string" ? value.replace(",", ".") : value;
  const num = Number(normalized);
  return Number.isFinite(num) ? num : undefined;
};

const normalizeRegionName = (value) => {
  if (value == null) return "";
  return String(value).trim();
};

const unwrapList = (body) => {
  if (Array.isArray(body)) return body;
  if (Array.isArray(body?.data)) return body.data;
  if (Array.isArray(body?.data?.items)) return body.data.items;
  if (Array.isArray(body?.items)) return body.items;
  return [];
};

const normalizePriceRegion = (row) => {
  if (!row || typeof row !== "object") return null;
  const code = normalizeRegionName(row.code);
  if (!code) return null;
  const id = Number(row.id);
  return {
    id: Number.isFinite(id) && id > 0 ? id : null,
    code,
    name: normalizeRegionName(row.name) || code,
    is_active: row.is_active !== false,
  };
};

export const catalogToRegionSelectOptions = (regions) =>
  (regions ?? [])
    .filter((row) => row && row.is_active !== false)
    .map((row) => {
      const code = normalizeRegionName(row.code);
      if (!code) return null;
      const name = normalizeRegionName(row.name);
      return { value: code, label: name || code };
    })
    .filter(Boolean);

const toActiveCatalog = (rows) =>
  rows
    .map(normalizePriceRegion)
    .filter((row) => row && row.is_active !== false && row.code);

const applyMeta = (body) => {
  const data = body?.data && typeof body.data === "object" ? body.data : body;
  cache.sourceUpdatedAt = data?.sourceUpdatedAt ?? cache.sourceUpdatedAt;
  cache.online = Boolean(data?.online);
};

const fetchLocalMeta = async () => {
  const body = await fetchPriceJson("local/price/meta", "data/meta.json");
  applyMeta(body);
  return body;
};

const fetchLocalRegionCatalog = async () => {
  const rows = toActiveCatalog(
    unwrapList(await fetchPriceJson("local/price/regions", "data/regions.json"))
  );
  if (!rows.length) {
    throw new Error("локальный справочник регионов пуст");
  }
  return rows;
};

const normalizeCommercePriceRow = (raw, regionCode) => {
  if (!raw || typeof raw !== "object") return null;
  const article = String(raw.code ?? raw.article ?? "").trim();
  if (!article) return null;

  const pricePerM2 = toNumberOrUndefined(raw.m2 ?? raw.pricePerM2);
  const pricePerUnit = toNumberOrUndefined(
    raw.price ?? raw.pricePerUnit ?? raw.price_unit
  );
  const region = normalizeRegionName(regionCode);
  const name = String(raw.product_name ?? raw.name ?? "").trim();
  const units = String(raw.units ?? "").trim();

  return {
    article,
    name,
    units,
    pricePerM2,
    pricePerUnit,
    currencyCode: String(raw.currency_code ?? "").trim(),
    regionalPrices: region
      ? { [region]: { pricePerM2, pricePerUnit } }
      : {},
  };
};

const fetchLocalPriceList = async (regionCode) => {
  const region = normalizeRegionName(regionCode);
  if (!region) return [];
  const body = await fetchPriceJson(
    `local/price/price-list/${encodeURIComponent(region)}`,
    `data/price-list/${region}.json`
  );
  return unwrapList(body)
    .map((row) => normalizeCommercePriceRow(row, region))
    .filter(Boolean);
};

const pickDefaultRegion = (regions) => {
  if (!Array.isArray(regions) || !regions.length) return "";
  const found = regions.find((region) =>
    DEFAULT_REGION_CANDIDATES.includes(String(region).toLowerCase())
  );
  return found ?? regions[0] ?? "";
};

const applyCatalogToCache = (catalog) => {
  const rows = Array.isArray(catalog) ? catalog : [];
  cache.regionCatalog = [...rows];
  cache.regions = rows.map((row) => row.code);
  if (!cache.regions.includes(cache.selectedRegion)) {
    cache.selectedRegion = pickDefaultRegion(cache.regions);
  }
};

const applyRowsToCache = (rows) => {
  cache.list = rows;
  cache.loaded = true;
  cache.error = null;
};

const loadPriceListForRegion = async (regionCode) => {
  const region = normalizeRegionName(regionCode);
  if (!region) {
    applyRowsToCache([]);
    return;
  }

  if (cache.listByRegion.has(region)) {
    applyRowsToCache(cache.listByRegion.get(region));
    return;
  }

  const rows = await fetchLocalPriceList(region);
  cache.listByRegion.set(region, rows);
  applyRowsToCache(rows);
};

const loadLocalSnapshot = async () => {
  const [, catalog] = await Promise.all([
    fetchLocalMeta(),
    fetchLocalRegionCatalog(),
  ]);
  applyCatalogToCache(catalog);

  if (!cache.selectedRegion || !cache.regions.includes(cache.selectedRegion)) {
    cache.selectedRegion = pickDefaultRegion(cache.regions);
  }

  cache.listByRegion = new Map();
  await loadPriceListForRegion(cache.selectedRegion);
};

const refreshFromNetwork = async () => {
  if (cache.refreshPromise) return cache.refreshPromise;

  cache.refreshPromise = (async () => {
    const previousUpdatedAt = cache.sourceUpdatedAt;
    try {
      const body = await fetchJson(withBase("local/price/sync"));
      applyMeta(body);
      if (body?.data?.hasSnapshot && body?.data?.online) {
        await loadLocalSnapshot();
      } else if (
        body?.data?.hasSnapshot &&
        cache.sourceUpdatedAt &&
        cache.sourceUpdatedAt !== previousUpdatedAt
      ) {
        await loadLocalSnapshot();
      }
    } catch {
      cache.online = false;
    } finally {
      cache.refreshPromise = null;
      notifyListeners();
    }
  })();

  return cache.refreshPromise;
};

export const ensurePriceDataLoaded = async (options = {}) => {
  invalidatePriceCacheIfStale();

  const forceRegion = normalizeRegionName(options.forceRegion);
  if (forceRegion) {
    cache.selectedRegion = forceRegion;
  }

  const regionReady =
    cache.selectedRegion && cache.listByRegion.has(cache.selectedRegion);

  if (!forceRegion && regionReady && cache.regionCatalog.length > 0) {
    if (!cache.loaded) {
      applyRowsToCache(cache.listByRegion.get(cache.selectedRegion));
      notifyListeners();
    }
    return;
  }

  if (cache.loadingPromise) {
    await cache.loadingPromise;
    if (cache.selectedRegion && cache.listByRegion.has(cache.selectedRegion)) {
      return;
    }
  }

  cache.loadingPromise = (async () => {
    try {
      if (!cache.regionCatalog.length) {
        await loadLocalSnapshot();
      } else {
        if (
          !cache.selectedRegion ||
          !cache.regions.includes(cache.selectedRegion)
        ) {
          cache.selectedRegion = pickDefaultRegion(cache.regions);
        }
        await loadPriceListForRegion(cache.selectedRegion);
      }
    } catch (error) {
      cache.error = error instanceof Error ? error.message : "unknown error";
      cache.loaded = true;
      cache.list = [];
    } finally {
      cache.loadingPromise = null;
      notifyListeners();
    }
  })();

  await cache.loadingPromise;

  if (!cache.error && !useStaticSnapshot) {
    void refreshFromNetwork();
  }
};

const refreshPublishedSnapshot = async () => {
  if (!useStaticSnapshot) return;
  if (cache.refreshPromise) return cache.refreshPromise;

  cache.refreshPromise = (async () => {
    try {
      if (cache.loadingPromise) await cache.loadingPromise;
      await loadLocalSnapshot();
      cache.error = null;
    } catch {
      // Оставляем уже показанный снимок, если свежие файлы недоступны.
    } finally {
      cache.refreshPromise = null;
      notifyListeners();
    }
  })();

  return cache.refreshPromise;
};

export const subscribePriceData = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const setPriceRegion = (region) => {
  const nextRegion = normalizeRegionName(region);
  if (!nextRegion || nextRegion === cache.selectedRegion) return;
  if (cache.regions.length > 0 && !cache.regions.includes(nextRegion)) {
    return;
  }
  cache.selectedRegion = nextRegion;
  cache.loaded = false;
  cache.error = null;
  notifyListeners();
  void ensurePriceDataLoaded({ forceRegion: cache.selectedRegion });
};

export const getPriceState = () => ({
  loaded: cache.loaded,
  loading: Boolean(cache.loadingPromise),
  error: cache.error,
  list: cache.list,
  regions: cache.regions,
  regionCatalog: cache.regionCatalog,
  selectedRegion: cache.selectedRegion,
  sourceUpdatedAt: cache.sourceUpdatedAt,
  online: cache.online,
});

export const usePriceData = () => {
  const [state, setState] = useState(getPriceState);

  useEffect(() => {
    const unsubscribe = subscribePriceData(() => {
      setState(getPriceState());
    });

    ensurePriceDataLoaded();

    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") {
        void refreshPublishedSnapshot();
      }
    };
    document.addEventListener("visibilitychange", refreshWhenVisible);

    return () => {
      unsubscribe();
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, []);

  return state;
};
