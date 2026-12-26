import { createPriceStore } from "./priceStore.js";
import { createPriceSync } from "./syncPrice.js";

const sendJson = (res, status, body) => {
  const payload = JSON.stringify(body);
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(payload);
};

const readPath = (req) => {
  const raw = String(req.url || "");
  const path = raw.split("?")[0];
  return decodeURIComponent(path);
};

export const createLocalPriceService = ({ dataDir, upstreamUrl, fetchJson }) => {
  const store = createPriceStore(dataDir);
  const syncApi = createPriceSync({ store, upstreamUrl, fetchJson });

  const metaPayload = () => {
    const status = syncApi.getStatus();
    return {
      code: 200,
      data: {
        hasSnapshot: status.hasSnapshot,
        sourceUpdatedAt: status.meta?.sourceUpdatedAt ?? null,
        syncedAt: status.meta?.syncedAt ?? null,
        online: status.online,
        updated: status.updated,
        syncing: status.syncing,
        error: status.hasSnapshot ? null : status.error,
      },
    };
  };

  const handle = async (req, res) => {
    const path = readPath(req);
    if (!path.startsWith("/local/price")) return false;

    if (req.method !== "GET" && req.method !== "POST") {
      sendJson(res, 405, { code: 405, error: "method not allowed" });
      return true;
    }

    if (path === "/local/price/meta" && req.method === "GET") {
      if (store.hasSnapshot()) {
        void syncApi.sync();
      } else {
        await syncApi.sync({ force: true });
      }
      const payload = metaPayload();
      if (!payload.data.hasSnapshot) {
        sendJson(res, 503, {
          code: 503,
          error: payload.data.error || "local price snapshot is missing",
          data: payload.data,
        });
        return true;
      }
      sendJson(res, 200, payload);
      return true;
    }

    if (path === "/local/price/sync" && (req.method === "GET" || req.method === "POST")) {
      await syncApi.sync({ force: true });
      const payload = metaPayload();
      sendJson(res, payload.data.hasSnapshot ? 200 : 503, payload);
      return true;
    }

    if (path === "/local/price/regions" && req.method === "GET") {
      if (!store.hasSnapshot()) {
        await syncApi.sync({ force: true });
      }
      if (!store.hasSnapshot()) {
        sendJson(res, 503, { code: 503, error: "local price snapshot is missing" });
        return true;
      }
      sendJson(res, 200, { code: 200, data: store.readRegions() });
      return true;
    }

    const listMatch = path.match(/^\/local\/price\/price-list\/(.+)$/);
    if (listMatch && req.method === "GET") {
      if (!store.hasSnapshot()) {
        await syncApi.sync({ force: true });
      }
      const regionCode = listMatch[1];
      const rows = store.readPriceList(regionCode);
      if (!rows) {
        sendJson(res, 404, { code: 404, error: `price list not found: ${regionCode}` });
        return true;
      }
      sendJson(res, 200, { code: 200, data: rows });
      return true;
    }

    sendJson(res, 404, { code: 404, error: "not found" });
    return true;
  };

  const middleware = (req, res, next) => {
    handle(req, res).then((handled) => {
      if (!handled && typeof next === "function") next();
    }).catch((error) => {
      sendJson(res, 500, {
        code: 500,
        error: error instanceof Error ? error.message : "internal error",
      });
    });
  };

  return {
    store,
    sync: syncApi.sync,
    getStatus: syncApi.getStatus,
    handle,
    middleware,
  };
};
