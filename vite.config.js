import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { createLocalPriceService } from "./server/localPriceApi.js";

const attachLocalPriceApi = (service) => ({
  name: "local-price-api",
  configureServer(server) {
    void service.sync({ force: true });
    server.middlewares.use(service.middleware);
  },
  configurePreviewServer(server) {
    void service.sync({ force: true });
    server.middlewares.use(service.middleware);
  },
});

const copyPriceSnapshot = () => ({
  name: "copy-price-snapshot",
  closeBundle() {
    const sourceDir = join(process.cwd(), "data");
    const targetDir = join(process.cwd(), "dist", "data");
    if (!existsSync(sourceDir)) return;
    mkdirSync(targetDir, { recursive: true });
    cpSync(sourceDir, targetDir, { recursive: true });
    const listsDir = join(targetDir, "price-list");
    if (existsSync(listsDir)) {
      for (const fileName of readdirSync(listsDir)) {
        if (!fileName.includes("%")) continue;
        const decodedName = decodeURIComponent(fileName);
        if (decodedName !== fileName) {
          copyFileSync(join(listsDir, fileName), join(listsDir, decodedName));
        }
      }
    }
    const indexPath = join(process.cwd(), "dist", "index.html");
    if (existsSync(indexPath)) {
      copyFileSync(indexPath, join(process.cwd(), "dist", "404.html"));
    }
  },
});

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const upstreamTarget =
    env.UPSTREAM_TARGET ||
    process.env.UPSTREAM_TARGET ||
    "https://isocalc.constrtodo.ru";
  const pagesBase = process.env.GITHUB_PAGES === "1" ? "/ag_prirce/" : "/";

  const service = createLocalPriceService({
    dataDir: join(process.cwd(), "data"),
    upstreamUrl: upstreamTarget,
  });

  return {
    base: pagesBase,
    plugins: [react(), attachLocalPriceApi(service), copyPriceSnapshot()],
    server: {
      host: true,
      port: 5186,
      strictPort: true,
    },
    preview: {
      host: true,
      port: 4176,
    },
  };
});
