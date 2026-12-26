import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";

const META_FILE = "meta.json";
const REGIONS_FILE = "regions.json";
const LISTS_DIR = "price-list";

const regionFileName = (code) => `${encodeURIComponent(String(code).trim())}.json`;

const readJson = (path) => {
  if (!existsSync(path)) return null;
  return JSON.parse(readFileSync(path, "utf8"));
};

const writeJsonAtomic = (path, value) => {
  mkdirSync(dirname(path), { recursive: true });
  const tmpPath = `${path}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(tmpPath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  renameSync(tmpPath, path);
};

export const createPriceStore = (dataDir) => {
  const metaPath = join(dataDir, META_FILE);
  const regionsPath = join(dataDir, REGIONS_FILE);
  const listsDir = join(dataDir, LISTS_DIR);

  const readMeta = () => readJson(metaPath);

  const readRegions = () => {
    const body = readJson(regionsPath);
    return Array.isArray(body) ? body : [];
  };

  const readPriceList = (regionCode) => {
    const code = String(regionCode ?? "").trim();
    if (!code) return null;
    const body = readJson(join(listsDir, regionFileName(code)));
    return Array.isArray(body) ? body : null;
  };

  const hasSnapshot = () => {
    const meta = readMeta();
    const regions = readRegions();
    if (!meta?.sourceUpdatedAt || regions.length === 0) return false;
    return regions.every((region) => Array.isArray(readPriceList(region.code)));
  };

  const writeSnapshot = ({
    regions,
    listsByRegion,
    sourceUpdatedAt,
    syncedAt,
    source,
  }) => {
    const stagingDir = join(dataDir, `.staging-${process.pid}-${Date.now()}`);
    const stagingLists = join(stagingDir, LISTS_DIR);
    mkdirSync(stagingLists, { recursive: true });

    try {
      writeJsonAtomic(join(stagingDir, REGIONS_FILE), regions);
      for (const region of regions) {
        const code = String(region.code ?? "").trim();
        const rows = listsByRegion[code];
        if (!code || !Array.isArray(rows)) {
          throw new Error(`empty price list for region ${code || "?"}`);
        }
        writeJsonAtomic(join(stagingLists, regionFileName(code)), rows);
      }

      mkdirSync(listsDir, { recursive: true });
      writeJsonAtomic(regionsPath, regions);
      for (const region of regions) {
        const fileName = regionFileName(region.code);
        renameSync(join(stagingLists, fileName), join(listsDir, fileName));
      }

      const keep = new Set(regions.map((region) => regionFileName(region.code)));
      for (const fileName of readdirSync(listsDir)) {
        if (!keep.has(fileName)) {
          rmSync(join(listsDir, fileName), { force: true });
        }
      }

      const meta = {
        sourceUpdatedAt,
        syncedAt,
        source,
        regionCodes: regions.map((region) => region.code),
      };
      writeJsonAtomic(metaPath, meta);
      return meta;
    } finally {
      rmSync(stagingDir, { recursive: true, force: true });
    }
  };

  return {
    dataDir,
    readMeta,
    readRegions,
    readPriceList,
    hasSnapshot,
    writeSnapshot,
  };
};
