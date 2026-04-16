import { useEffect, useRef, useCallback } from "react";
import L from "leaflet";
import type { Vessel } from "./types";
import { courseForVessel } from "./geo";

const TILES =
  "https://{s}.basemaps.cartocdn.com/dark_nolabels/{z}/{x}/{y}{r}.png";
const TILE_ATTR =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> &copy; <a href="https://carto.com/attributions">CARTO</a>';

const ACCENT = "#9cff93";
const ACCENT_MUTED = "rgba(90,143,82,0.75)";
const ACCENT_SELECTED = "#9cff93";
const COURSE_COLOR = "rgba(156,255,147,0.6)";

const DOT_RADIUS = 4;
const DOT_RADIUS_SELECTED = 8;
/** Course vector length in pixels at zoom 4. Scales with zoom. */
const ARROW_PX_BASE = 18;

const WORLD_CENTER: L.LatLngExpression = [30, 0];
const DEFAULT_ZOOM = 3;

type Map2DProps = {
  vessels: Vessel[];
  onSelectVessel: (mmsi: string) => void;
  selectedMmsi: string | null;
  showHeading: boolean;
};

/**
 * Custom Leaflet canvas overlay that draws all vessel points in a single
 * requestAnimationFrame pass — no React components, no DOM nodes per marker.
 */
class VesselCanvasLayer extends L.Layer {
  private _canvas: HTMLCanvasElement | null = null;
  private _ctx: CanvasRenderingContext2D | null = null;
  private _vessels: Vessel[] = [];
  private _selectedMmsi: string | null = null;
  private _showHeading = false;
  private _onSelect: ((mmsi: string) => void) | null = null;
  private _rafId: number | null = null;

  onAdd(map: L.Map): this {
    const canvas = L.DomUtil.create(
      "canvas",
      "vessel-canvas-layer"
    ) as HTMLCanvasElement;
    const pane = map.getPane("overlayPane")!;
    pane.appendChild(canvas);
    this._canvas = canvas;
    this._ctx = canvas.getContext("2d")!;

    map.on("move zoom moveend zoomend resize", this._scheduleRedraw, this);
    canvas.addEventListener("click", this._handleClick);

    this._resize();
    this._scheduleRedraw();
    return this;
  }

  onRemove(map: L.Map): this {
    map.off("move zoom moveend zoomend resize", this._scheduleRedraw, this);
    if (this._canvas) {
      this._canvas.removeEventListener("click", this._handleClick);
      this._canvas.remove();
    }
    if (this._rafId != null) cancelAnimationFrame(this._rafId);
    this._canvas = null;
    this._ctx = null;
    return this;
  }

  setData(
    vessels: Vessel[],
    selectedMmsi: string | null,
    showHeading: boolean,
    onSelect: (mmsi: string) => void
  ) {
    this._vessels = vessels;
    this._selectedMmsi = selectedMmsi;
    this._showHeading = showHeading;
    this._onSelect = onSelect;
    this._scheduleRedraw();
  }

  private _resize() {
    const map = this._map;
    const canvas = this._canvas;
    if (!map || !canvas) return;
    const size = map.getSize();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = size.x * dpr;
    canvas.height = size.y * dpr;
    canvas.style.width = `${size.x}px`;
    canvas.style.height = `${size.y}px`;
    if (this._ctx) this._ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private _scheduleRedraw = () => {
    if (this._rafId != null) return;
    this._rafId = requestAnimationFrame(() => {
      this._rafId = null;
      this._draw();
    });
  };

  private _draw() {
    const map = this._map;
    const ctx = this._ctx;
    const canvas = this._canvas;
    if (!map || !ctx || !canvas) return;

    this._resize();

    const size = map.getSize();
    ctx.clearRect(0, 0, size.x, size.y);

    const bounds = map.getBounds();
    const topLeft = map.containerPointToLayerPoint([0, 0]);
    L.DomUtil.setPosition(canvas, topLeft);

    const zoom = map.getZoom();
    const arrowLen = ARROW_PX_BASE * Math.pow(2, (zoom - 4) * 0.3);

    // Draw non-selected first, selected on top
    let selectedVessel: Vessel | null = null;

    for (const v of this._vessels) {
      if (v.lat == null || v.lon == null) continue;
      if (!bounds.contains([v.lat, v.lon])) continue;

      if (v.mmsi === this._selectedMmsi) {
        selectedVessel = v;
        continue;
      }

      const pt = map.latLngToContainerPoint([v.lat, v.lon]);
      this._drawDot(ctx, pt.x, pt.y, DOT_RADIUS, ACCENT_MUTED, false);

      if (this._showHeading) {
        this._drawCourseVector(ctx, v, pt.x, pt.y, arrowLen);
      }
    }

    // Draw selected vessel on top
    if (selectedVessel && selectedVessel.lat != null && selectedVessel.lon != null) {
      const pt = map.latLngToContainerPoint([selectedVessel.lat, selectedVessel.lon]);
      this._drawDot(ctx, pt.x, pt.y, DOT_RADIUS_SELECTED, ACCENT_SELECTED, true);
      if (this._showHeading) {
        this._drawCourseVector(ctx, selectedVessel, pt.x, pt.y, arrowLen);
      }
    }
  }

  private _drawDot(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    color: string,
    glow: boolean
  ) {
    if (glow) {
      ctx.shadowColor = ACCENT;
      ctx.shadowBlur = 12;
    }
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    if (glow) {
      ctx.shadowColor = "transparent";
      ctx.shadowBlur = 0;
    }
  }

  private _drawCourseVector(
    ctx: CanvasRenderingContext2D,
    v: Vessel,
    x: number,
    y: number,
    len: number
  ) {
    const course = courseForVessel(v);
    if (course == null) return;
    const radN = (course * Math.PI) / 180;
    const dx = Math.sin(radN) * len;
    const dy = -Math.cos(radN) * len;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + dx, y + dy);
    ctx.strokeStyle = COURSE_COLOR;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  private _handleClick = (e: MouseEvent) => {
    const map = this._map;
    if (!map || !this._onSelect) return;

    const rect = this._canvas!.getBoundingClientRect();
    const cx = e.clientX - rect.left;
    const cy = e.clientY - rect.top;
    const hitRadius = 12;

    let closest: { mmsi: string; dist: number } | null = null;

    for (const v of this._vessels) {
      if (v.lat == null || v.lon == null) continue;
      const pt = map.latLngToContainerPoint([v.lat, v.lon]);
      const dx = pt.x - cx;
      const dy = pt.y - cy;
      const dist = dx * dx + dy * dy;
      if (dist < hitRadius * hitRadius) {
        if (!closest || dist < closest.dist) {
          closest = { mmsi: v.mmsi, dist };
        }
      }
    }

    if (closest) {
      this._onSelect(closest.mmsi);
    }
  };
}

export function Map2D({
  vessels,
  onSelectVessel,
  selectedMmsi,
  showHeading,
}: Map2DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<VesselCanvasLayer | null>(null);

  // Initialize map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: WORLD_CENTER,
      zoom: DEFAULT_ZOOM,
      zoomControl: true,
      attributionControl: true,
      preferCanvas: true,
    });

    L.tileLayer(TILES, { attribution: TILE_ATTR }).addTo(map);

    const layer = new VesselCanvasLayer();
    layer.addTo(map);

    mapRef.current = map;
    layerRef.current = layer;

    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  // Stable callback ref
  const onSelectRef = useRef(onSelectVessel);
  onSelectRef.current = onSelectVessel;
  const stableOnSelect = useCallback(
    (mmsi: string) => onSelectRef.current(mmsi),
    []
  );

  // Update layer data when vessels/selection/heading changes
  useEffect(() => {
    layerRef.current?.setData(vessels, selectedMmsi, showHeading, stableOnSelect);
  }, [vessels, selectedMmsi, showHeading, stableOnSelect]);

  return <div ref={containerRef} className="map-2d" />;
}
