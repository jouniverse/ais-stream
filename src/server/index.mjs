import http from "node:http";
import { Buffer } from "node:buffer";
import WebSocket, { WebSocketServer } from "ws";
import dotenv from "dotenv";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { normalizeAisMessage } from "./aisParser.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const AIS_URL = "wss://stream.aisstream.io/v0/stream";
const PORT = Number(process.env.PORT) || 8787;
const API_KEY = process.env.AIS_STREAM_KEY;

/** Global bounding box — receive all available AIS data worldwide. */
const WORLD_BBOX = /** @type {import('./types.d.ts').BBox} */ ([
  [90, -180],
  [-90, 180],
]);

const DEFAULT_MESSAGE_TYPES = [];

/** Minimum ms between accepted updates per MMSI (dedup before batching). */
const PER_MMSI_MIN_MS = 220;

/** How often batched diffs are sent to browser clients (ms). */
const BATCH_INTERVAL_MS = 500;

if (!API_KEY) {
  console.error("Missing AIS_STREAM_KEY in .env (see .env.example)");
  process.exit(1);
}

/** @type {import('./types.d.ts').BBox} */
let currentBbox = WORLD_BBOX;
/** @type {string[]} */
let currentFilterTypes = [...DEFAULT_MESSAGE_TYPES];

/** @type {import('ws').WebSocket | null} */
let upstream = null;
let reconnectTimer = null;
let reconnectAttempt = 0;

/** @type {Set<import('ws').WebSocket>} */
const browserClients = new Set();

/** Per-MMSI dedup timestamps. */
/** @type {Map<string, number>} */
const lastAcceptedAt = new Map();

/**
 * Canonical vessel state on the server. Keeps the latest known data per MMSI
 * so new clients can receive a full snapshot immediately on connect.
 * @type {Map<string, import('./types.d.ts').NormalizedVesselUpdate>}
 */
const vesselMap = new Map();

/**
 * Vessels that have changed since the last batch broadcast.
 * Cleared after each broadcast tick.
 * @type {Map<string, import('./types.d.ts').NormalizedVesselUpdate>}
 */
const dirtyVessels = new Map();

let debugParseLogged = false;
let debugFirstJsonLogged = false;
let debugFirstVesselLogged = false;

/** Message type counters for diagnostics. */
const msgTypeCounts = new Map();
let lastStatsTime = Date.now();

function debugParseOnce(raw) {
  if (debugParseLogged) return;
  debugParseLogged = true;
  const r = raw && typeof raw === "object" ? raw : {};
  const msg = /** @type {Record<string, unknown>} */ (r).Message ??
    /** @type {Record<string, unknown>} */ (r).message;
  console.warn(
    "[ais-debug] first unparseable message:",
    "MessageType=",
    /** @type {Record<string, unknown>} */ (r).MessageType,
    "topKeys=",
    Object.keys(r),
    "messageKeys=",
    msg && typeof msg === "object" ? Object.keys(msg) : "n/a"
  );
}

function buildSubscription() {
  const sub = {
    Apikey: API_KEY,
    BoundingBoxes: [currentBbox],
  };
  if (currentFilterTypes.length > 0) {
    sub.FilterMessageTypes = currentFilterTypes;
  }
  return sub;
}

function broadcastRaw(json) {
  for (const client of browserClients) {
    if (client.readyState === WebSocket.OPEN) client.send(json);
  }
}

function broadcastObj(obj) {
  broadcastRaw(JSON.stringify(obj));
}

/** Send the current batch of dirty vessels and clear it. */
function flushBatch() {
  if (dirtyVessels.size === 0) return;
  const vessels = Array.from(dirtyVessels.values());
  dirtyVessels.clear();
  broadcastObj({ type: "batch", vessels });
}

/** Send a full snapshot to a single client (on first connect). */
function sendSnapshot(socket) {
  if (vesselMap.size === 0) return;
  const CHUNK = 2000;
  const all = Array.from(vesselMap.values());
  for (let i = 0; i < all.length; i += CHUNK) {
    const slice = all.slice(i, i + CHUNK);
    socket.send(JSON.stringify({ type: "batch", vessels: slice }));
  }
}

function scheduleReconnect() {
  if (reconnectTimer) return;
  const delay = Math.min(30_000, 1000 * 2 ** reconnectAttempt);
  reconnectAttempt++;
  broadcastObj({
    type: "status",
    upstream: "reconnecting",
    error: `reconnect in ${delay}ms`,
  });
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connectUpstream();
  }, delay);
}

let upstreamOpenCount = 0;

/** @param {string | Buffer | ArrayBuffer | ArrayBufferView} data */
function upstreamPayloadToString(data) {
  if (typeof data === "string") return data;
  if (Buffer.isBuffer(data)) return data.toString("utf8");
  if (data instanceof ArrayBuffer) {
    return Buffer.from(data).toString("utf8");
  }
  if (ArrayBuffer.isView(data)) {
    return Buffer.from(data.buffer, data.byteOffset, data.byteLength).toString(
      "utf8"
    );
  }
  return String(data);
}

function connectUpstream() {
  if (upstream && upstream.readyState === WebSocket.OPEN) return;

  upstream = new WebSocket(AIS_URL);

  upstream.on("open", () => {
    reconnectAttempt = 0;
    upstreamOpenCount += 1;
    upstream?.send(JSON.stringify(buildSubscription()));
    broadcastObj({ type: "status", upstream: "connected" });
    if (process.env.AIS_DEBUG === "1") {
      console.log(
        `[ais-debug] AIS upstream WebSocket open #${upstreamOpenCount}; subscription bbox:`,
        JSON.stringify(currentBbox)
      );
    }
  });

  upstream.on("message", (data, isBinary) => {
    const text = upstreamPayloadToString(data);
    if (process.env.AIS_DEBUG === "1" && !debugFirstJsonLogged) {
      debugFirstJsonLogged = true;
      console.log(
        "[ais-debug] first WebSocket payload from aisstream.io (length:",
        text.length,
        isBinary ? ", frame=binary" : ", frame=text",
        ")"
      );
    }
    let raw;
    try {
      raw = JSON.parse(text);
    } catch {
      return;
    }

    const normalized = normalizeAisMessage(raw);
    if (process.env.AIS_DEBUG === "1" && (!normalized || !normalized.mmsi)) {
      debugParseOnce(raw);
    }
    if (!normalized || !normalized.mmsi) return;

    // Track message type distribution
    const mt = normalized.messageType || "Unknown";
    msgTypeCounts.set(mt, (msgTypeCounts.get(mt) ?? 0) + 1);

    if (process.env.AIS_DEBUG === "1" && !debugFirstVesselLogged) {
      debugFirstVesselLogged = true;
      console.log(
        "[ais-debug] first normalized vessel (MMSI / MessageType):",
        normalized.mmsi,
        normalized.messageType
      );
    }

    const now = Date.now();
    const last = lastAcceptedAt.get(normalized.mmsi) ?? 0;
    if (now - last < PER_MMSI_MIN_MS) return;
    lastAcceptedAt.set(normalized.mmsi, now);

    // Merge into canonical map (keeps full latest state per MMSI)
    const prev = vesselMap.get(normalized.mmsi);
    const merged = prev ? { ...prev, ...strip(normalized) } : normalized;
    vesselMap.set(normalized.mmsi, merged);

    // Mark as dirty for next batch broadcast
    dirtyVessels.set(normalized.mmsi, merged);
  });

  upstream.on("close", () => {
    broadcastObj({ type: "status", upstream: "disconnected" });
    upstream = null;
    scheduleReconnect();
  });

  upstream.on("error", (err) => {
    console.error("Upstream AIS error:", err.message);
  });
}

/**
 * Strip undefined values so spread-merge doesn't overwrite existing data
 * with undefined.
 */
function strip(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

const server = http.createServer((_req, res) => {
  res.writeHead(200, { "Content-Type": "text/plain" });
  res.end("AIS proxy — use WebSocket /ws\n");
});

const wss = new WebSocketServer({ server, path: "/ws" });

wss.on("connection", (socket) => {
  browserClients.add(socket);

  socket.send(
    JSON.stringify({
      type: "status",
      upstream:
        upstream && upstream.readyState === WebSocket.OPEN
          ? "connected"
          : "disconnected",
    })
  );

  // Send current vessel snapshot so the client doesn't start empty
  sendSnapshot(socket);

  socket.on("message", (buf) => {
    let msg;
    try {
      msg = JSON.parse(buf.toString());
    } catch {
      return;
    }
    if (msg?.type === "ping") {
      socket.send(JSON.stringify({ type: "pong" }));
      return;
    }
  });

  socket.on("close", () => {
    browserClients.delete(socket);
  });
});

server.on("error", (err) => {
  if (/** @type {NodeJS.ErrnoException} */ (err).code === "EADDRINUSE") {
    console.error(
      `Port ${PORT} is already in use. Stop the other process (e.g. another terminal running npm run dev:server), then retry.`
    );
    process.exit(1);
  }
  throw err;
});

server.listen(PORT, () => {
  console.log(`AIS proxy listening on http://127.0.0.1:${PORT} (WS /ws)`);
  connectUpstream();

  // Periodic batch broadcast
  setInterval(flushBatch, BATCH_INTERVAL_MS);

  // Periodic diagnostics (every 30s)
  setInterval(() => {
    const elapsed = ((Date.now() - lastStatsTime) / 1000).toFixed(0);
    const parts = [];
    for (const [type, count] of [...msgTypeCounts.entries()].sort(
      (a, b) => b[1] - a[1]
    )) {
      parts.push(`${type}=${count}`);
    }
    if (parts.length) {
      const withImo = [...vesselMap.values()].filter(
        (v) => v.imoNumber != null && v.imoNumber > 0
      ).length;
      console.log(
        `[stats ${elapsed}s] msgs: ${parts.join(", ")} | vessels=${vesselMap.size} withIMO=${withImo}`
      );
    }
  }, 30_000);
});
