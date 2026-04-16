# _AIS_STREAM_ - AIS Vessel Tracker

A real-time **global terrestrial AIS vessel tracker**: a **Node.js WebSocket proxy** plus a **Vite + React** client with high-performance canvas rendering and CesiumJS 3D globe.

## UI

#### 2D MAP

![2D MAP](./imgs/ui-1-x.png)

#### 2D MAP with Course Vectors

![2D MAP with course vectors](./imgs/ui-2-x.png)

#### 3D Globe

![3D Gobe](./imgs/ui-3-x.png)

#### Walkthrough

A walkthrough of the app is available [here](https://youtu.be/xjG7R45eEu0).

## What it does

- Subscribes to **live AIS data worldwide** via the [AIS Stream](https://aisstream.io/) WebSocket API.
- **2D map** (Leaflet): dark basemap, **custom canvas layer** draws thousands of vessel points in a single pass — no per-marker DOM nodes.
- **3D globe** (CesiumJS): interactive globe with `PointPrimitiveCollection` for efficient rendering of large vessel counts.
- **Details panel** for the selected vessel: MMSI, position, motion fields, navigational status, IMO number, draught, and static AIS (name, destination, ship type, call sign). Includes direct links to external databases for further lookup.
- **Filters**: MMSI, name, destination text search, minimum SOG, configurable cap on displayed vessels.
- **Batched data pipeline**: the server accumulates AIS updates and broadcasts diffs every 500ms, dramatically reducing WebSocket message frequency.
- **Terminal-style UI** ("Sovereign Interface" design).
- **Responsive layout** for desktop, tablet, and mobile.

## Architecture

```
AIS Stream API ──WebSocket──▶ Node.js Proxy (parse, deduplicate, batch)
                                    │
                              WebSocket /ws (batched vessel arrays, 2/sec)
                                    │
                              Browser Client
                              ├── VesselStore (plain JS, outside React)
                              ├── Leaflet Canvas Layer (2D, direct draw)
                              ├── CesiumJS PointPrimitiveCollection (3D)
                              └── React UI (toolbar, details, stats only)
```

| Part          | Role                                                                                                                                                                           |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/server/` | Connects to `wss://stream.aisstream.io/v0/stream`, normalizes AIS messages, deduplicates per MMSI, batches updates, broadcasts to browser clients on `ws://127.0.0.1:8787/ws`. |
| `src/client/` | Vite + React app with VesselStore (decoupled from React state), custom Leaflet canvas renderer, CesiumJS globe, and terminal-style UI.                                         |

## Prerequisites

- **Node.js** (v20+ recommended) and **npm**.
- **AIS Stream API key** — free at [aisstream.io/apikeys](https://aisstream.io/apikeys).
- **Cesium Ion token** (optional, for 3D globe terrain/imagery) — free at [cesium.com/ion](https://cesium.com/ion/).

## Configuration

1. Copy **`.env.example`** to **`.env`** in the repository root.
2. Set **`AIS_STREAM_KEY`** to your AIS Stream API key.
3. (Optional) Set **`VITE_CESIUM_ION_TOKEN`** for CesiumJS terrain/imagery in the 3D globe.

Optional server settings:

- **`PORT`** — proxy HTTP/WebSocket port (default **8787**).
- **`AIS_DEBUG=1`** — verbose logging of upstream AIS messages.
- **`VITE_PROXY_WS`** — override the WebSocket URL if the proxy runs elsewhere.

## Install and run

From the **repository root**:

```bash
npm install
npm install --prefix src/client
npm run dev
```

- **`npm run dev`** starts both the **AIS proxy** and the **Vite dev server** (via `concurrently`).
- Open **`http://127.0.0.1:5173`** in the browser.
- The browser connects to the proxy at **`ws://127.0.0.1:8787/ws`** by default.

Other scripts:

| Script               | Purpose                                    |
| -------------------- | ------------------------------------------ |
| `npm run dev:server` | Proxy only                                 |
| `npm run dev:client` | Vite only (needs proxy running separately) |
| `npm run build`      | Production build of the client             |
| `npm run preview`    | Preview the production build               |

## Performance design

The app is built for high-throughput streaming data:

1. **Server-side batching**: instead of forwarding every AIS message individually (~100+/sec), the server accumulates changes and broadcasts a batch every 500ms.
2. **VesselStore outside React**: vessel data lives in a plain JavaScript `Map`, not React state. React only re-renders for UI chrome (counts, selected vessel, connection status).
3. **Canvas rendering (2D)**: a custom Leaflet layer draws all vessel dots in one canvas pass (~2ms for 10k points), replacing thousands of React `CircleMarker` components.
4. **PointPrimitiveCollection (3D)**: CesiumJS renders vessel points as GPU primitives, not individual entities.
5. **Per-MMSI deduplication**: the server throttles updates per vessel (220ms minimum interval) before batching.

## Data source: AIS Stream

- **AIS Stream** provides a **WebSocket API** with bounding-box subscriptions.
- This app subscribes to **global coverage** (full world bounding box).
- Coverage is primarily **terrestrial AIS** — best within ~200km of coastlines (especially Europe). Open-ocean vessels require satellite AIS from commercial providers.
- **Ship type**, **destination** and **IMO number** arrive via slower static AIS reports; many contacts will initially show unknown type.

## External databases

The details panel links to external vessel databases when relevant data is available:

- **[VesselFinder](https://www.vesselfinder.com/)** — linked from the **MMSI** field. Real-time vessel tracking, photos, and technical details. Free to browse; API access requires a paid subscription.
- **[ShipIndex.org](https://www.shipindex.org/)** — linked from the vessel **Name** field. Comprehensive ship encyclopedia with historical and technical data. Free registration required; subscription for full access. Particularly useful for older or well-known vessels.
- **[IMO GISIS](https://www.imo.org/)** — linked from the **IMO number** field. The International Maritime Organization's Global Integrated Shipping Information System. Free registration required. Extensive records for commercial vessels; smaller vessels may not be listed.

## Useful links

- [AIS Stream](https://aisstream.io/) — service home.
- [AIS Stream documentation](https://aisstream.io/documentation) — WebSocket API reference.
- [Cesium Ion](https://cesium.com/ion/) — free token for 3D globe terrain.
- [NOAA Marine Cadastre](https://hub.marinecadastre.gov/pages/vesseltraffic) — historical vessel traffic data.
- [Marine Traffic](https://www.marinetraffic.com/) - Real-time, global tracking of ships and maritime vessels (free to browse, paid API).
- [VesselFinder](https://www.vesselfinder.com/) — real-time vessel tracking and details (free to browse, paid API).
- [ShipIndex.org](https://www.shipindex.org/) — vessel encyclopedia (free registration, subscription for full access).
- [IMO GISIS](https://gisis.imo.org/) — IMO ship database (free registration).

## Troubleshooting

- **`EADDRINUSE` on port 8787** — stop the previous proxy process, then retry.
- **No vessels appearing** — check that `.env` has a valid `AIS_STREAM_KEY`. Run with `AIS_DEBUG=1` to see upstream connection logs.
- **3D globe blank/dark** — add a `VITE_CESIUM_ION_TOKEN` to `.env` for terrain imagery, or the globe will show a plain dark sphere (still functional).
- **Performance** — adjust "max on map" in the toolbar. The canvas renderer handles 10k+ points smoothly; beyond that, reduce the cap or use filters.

## Tweaks

| What                      | File                                                                 |
| ------------------------- | -------------------------------------------------------------------- |
| AIS bounding box (server) | `src/server/index.mjs` (`WORLD_BBOX`)                                |
| Batch interval            | `src/server/index.mjs` (`BATCH_INTERVAL_MS`)                         |
| Per-MMSI throttle         | `src/server/index.mjs` (`PER_MMSI_MIN_MS`)                           |
| Default max vessels       | `src/client/src/vesselFilters.ts` (`DEFAULT_MAX`)                    |
| 2D map center/zoom        | `src/client/src/Map2D.tsx` (`WORLD_CENTER`, `DEFAULT_ZOOM`)          |
| 3D globe camera           | `src/client/src/Globe3D.tsx` (`INITIAL_LAT/LNG/HEIGHT`)              |
| Dot sizes / colors        | `src/client/src/Map2D.tsx` (constants), `src/client/src/Globe3D.tsx` |

## License

All rights reserved.

Private project — not licensed for redistribution.

See the [**LICENSE**](LICENSE.txt) file in this repository.
