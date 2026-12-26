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

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const upstreamTarget =
    env.UPSTREAM_TARGET ||
    process.env.UPSTREAM_TARGET ||
    "https://isocalc.constrtodo.ru";

  const service = createLocalPriceService({
    dataDir: join(process.cwd(), "data"),
    upstreamUrl: upstreamTarget,
  });

  return {
    plugins: [react(), attachLocalPriceApi(service)],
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
