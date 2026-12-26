import express from "express";
import { existsSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import { createLocalPriceService } from "./server/localPriceApi.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const distDir = process.env.DIST_DIR || join(__dirname, "dist");
const dataDir = process.env.PRICE_DATA_DIR || join(__dirname, "data");
const port = Number(process.env.PORT) || 3008;
const host = process.env.HOST || "0.0.0.0";
const upstreamUrl = (
  process.env.UPSTREAM_URL ||
  process.env.UPSTREAM_TARGET ||
  "https://isocalc.constrtodo.ru"
).replace(/\/$/, "");

if (!existsSync(distDir)) {
  console.error(`dist not found: ${distDir}. Run npm run build first.`);
  process.exit(1);
}

const service = createLocalPriceService({ dataDir, upstreamUrl });
const app = express();

app.use(service.middleware);
app.use(express.static(distDir));
app.use((_req, res) => {
  res.sendFile(join(distDir, "index.html"));
});

app.listen(port, host, () => {
  const publicHost = host === "0.0.0.0" ? "127.0.0.1" : host;
  console.log(`AGprice http://${publicHost}:${port}`);
});

void service.sync({ force: true }).then((status) => {
  const mode = status.hasSnapshot
    ? status.online
      ? "online snapshot ready"
      : "offline snapshot ready"
    : "no local snapshot";
  console.log(`AGprice sync: ${mode}`);
});
