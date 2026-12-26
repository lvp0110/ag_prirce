import dns from "node:dns";

dns.setDefaultResultOrder("ipv4first");

const unwrapList = (body) => {
  if (Array.isArray(body)) return body;
  if (Array.isArray(body?.data)) return body.data;
  if (Array.isArray(body?.data?.items)) return body.data.items;
  if (Array.isArray(body?.items)) return body.items;
  return [];
};

export const fetchUpstreamJson = async (url, timeoutMs = 12000) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method: "GET",
      headers: { accept: "application/json" },
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
};

export const readSourceUpdatedAt = (body) => {
  const value = body?.data?.completed_at ?? body?.completed_at ?? null;
  if (value == null || value === "") return null;
  const time = Date.parse(value);
  return Number.isFinite(time) ? String(value) : null;
};

export { unwrapList };
