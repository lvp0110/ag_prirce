import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createPriceStore } from "../server/priceStore.js";
import { createPriceSync } from "../server/syncPrice.js";

const rootDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = process.env.PRICE_DATA_DIR || join(rootDir, "data");
const upstreamUrl = (
  process.env.UPSTREAM_TARGET ||
  process.env.UPSTREAM_URL ||
  "https://isocalc.constrtodo.ru"
).replace(/\/$/, "");

const store = createPriceStore(dataDir);
const syncApi = createPriceSync({ store, upstreamUrl });
const status = await syncApi.sync({ force: true });

console.log(
  JSON.stringify({
    online: status.online,
    updated: status.updated,
    hasSnapshot: status.hasSnapshot,
    sourceUpdatedAt: status.meta?.sourceUpdatedAt ?? null,
    error: status.error,
  })
);

if (!status.hasSnapshot) {
  process.exit(1);
}
