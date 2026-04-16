import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { ServerMessage, UpstreamStatus } from "./types";
import { vesselStore } from "./vesselStore";

const DEFAULT_WS =
  (import.meta.env.VITE_PROXY_WS as string | undefined)?.trim() ||
  "ws://127.0.0.1:8787/ws";

const RECONNECT_MAX_MS = 10_000;
const RECONNECT_BASE_MS = 400;

/**
 * Connects to the AIS proxy WebSocket, feeds batches into the singleton
 * VesselStore, and exposes reactive hooks for UI components.
 *
 * Vessel data never lives in React state — it stays in VesselStore.
 * React only re-renders when the store version bumps (for counts) or
 * when the upstream status changes.
 */
export function useAisStream() {
  const [upstream, setUpstream] = useState<UpstreamStatus>("disconnected");
  const wsRef = useRef<WebSocket | null>(null);

  // Subscribe to store version so React knows when counts change
  const storeVersion = useSyncExternalStore(
    vesselStore.subscribe,
    vesselStore.getSnapshot
  );

  useEffect(() => {
    let stopped = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let attempt = 0;

    const clearReconnect = () => {
      if (reconnectTimer != null) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
    };

    const scheduleReconnect = () => {
      clearReconnect();
      const delay = Math.min(
        RECONNECT_MAX_MS,
        RECONNECT_BASE_MS * 2 ** Math.min(attempt, 6)
      );
      attempt += 1;
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        if (!stopped) connect();
      }, delay);
    };

    const connect = () => {
      if (stopped) return;
      clearReconnect();

      const ws = new WebSocket(DEFAULT_WS);
      wsRef.current = ws;

      ws.onopen = () => {
        attempt = 0;
      };

      ws.onmessage = (ev) => {
        let msg: ServerMessage;
        try {
          msg = JSON.parse(ev.data as string) as ServerMessage;
        } catch {
          return;
        }

        if (msg.type === "status") {
          setUpstream(msg.upstream);
          return;
        }

        if (msg.type === "batch") {
          vesselStore.applyBatch(msg.vessels);
          return;
        }

        // Legacy single-vessel messages (backwards compat during transition)
        if (msg.type === "vessel") {
          vesselStore.applyBatch([msg]);
        }
      };

      ws.onclose = () => {
        wsRef.current = null;
        setUpstream("disconnected");
        if (!stopped) scheduleReconnect();
      };

      ws.onerror = () => {
        /* onclose fires next */
      };
    };

    connect();

    return () => {
      stopped = true;
      clearReconnect();
      const w = wsRef.current;
      wsRef.current = null;
      if (w) {
        w.onopen = null;
        w.onmessage = null;
        w.onerror = null;
        w.onclose = null;
        w.close();
      }
    };
  }, []);

  return { upstream, storeVersion };
}
