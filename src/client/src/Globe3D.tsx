import { useEffect, useRef, useState } from "react";
import type { Vessel } from "./types";

const ACCENT = "#9cff93";
const BG = "#0e0e0e";

const INITIAL_LAT = 30;
const INITIAL_LNG = 0;
const INITIAL_HEIGHT = 18_000_000;

type Globe3DProps = {
  vessels: Vessel[];
  onSelectVessel: (mmsi: string) => void;
  selectedMmsi: string | null;
};

type CesiumModule = typeof import("cesium");

let cesiumModule: CesiumModule | null = null;
let cssLoaded = false;

async function loadCesium(): Promise<CesiumModule> {
  if (cesiumModule) return cesiumModule;

  if (!cssLoaded) {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "/cesium/Widgets/widgets.css";
    document.head.appendChild(link);
    cssLoaded = true;
  }

  const Cesium = await import("cesium");

  const token = (
    import.meta.env.VITE_CESIUM_ION_TOKEN as string | undefined
  )?.trim();
  if (token) {
    Cesium.Ion.defaultAccessToken = token;
  }

  cesiumModule = Cesium;
  return Cesium;
}

export function Globe3D({ vessels, onSelectVessel, selectedMmsi }: Globe3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewerRef = useRef<any>(null);
  const pointCollectionRef = useRef<any>(null);
  const selectedPointRef = useRef<any>(null);
  const cesiumRef = useRef<CesiumModule | null>(null);
  const onSelectRef = useRef(onSelectVessel);
  onSelectRef.current = onSelectVessel;

  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Initialize Cesium viewer once
  useEffect(() => {
    let destroyed = false;

    (async () => {
      try {
        const Cesium = await loadCesium();
        if (destroyed || !containerRef.current) return;

        cesiumRef.current = Cesium;

        const creditDiv = document.createElement("div");
        creditDiv.style.display = "none";
        containerRef.current.appendChild(creditDiv);

        const viewer = new Cesium.Viewer(containerRef.current, {
          animation: false,
          baseLayerPicker: false,
          fullscreenButton: false,
          geocoder: false,
          homeButton: false,
          infoBox: false,
          navigationHelpButton: false,
          sceneModePicker: false,
          selectionIndicator: false,
          timeline: false,
          scene3DOnly: true,
          requestRenderMode: false,
          creditContainer: creditDiv,
        });

        viewer.scene.globe.enableLighting = false;
        viewer.scene.backgroundColor = Cesium.Color.fromCssColorString(BG);
        viewer.scene.globe.baseColor =
          Cesium.Color.fromCssColorString("#111111");

        viewer.camera.setView({
          destination: Cesium.Cartesian3.fromDegrees(
            INITIAL_LNG,
            INITIAL_LAT,
            INITIAL_HEIGHT
          ),
        });

        const pointCollection = new Cesium.PointPrimitiveCollection();
        viewer.scene.primitives.add(pointCollection);

        const handler = new Cesium.ScreenSpaceEventHandler(
          viewer.scene.canvas
        );
        handler.setInputAction(
          (click: any) => {
            const picked = viewer.scene.pick(click.position);
            if (Cesium.defined(picked) && picked.primitive?._mmsi) {
              onSelectRef.current(picked.primitive._mmsi);
            }
          },
          Cesium.ScreenSpaceEventType.LEFT_CLICK
        );

        viewer.scene.renderError.addEventListener(
          (_scene: unknown, _error: unknown) => {
            console.warn("Cesium render error:", _error);
          }
        );

        viewerRef.current = viewer;
        pointCollectionRef.current = pointCollection;

        if (!destroyed) setReady(true);
      } catch (err) {
        if (!destroyed) {
          setError(
            err instanceof Error ? err.message : "Failed to load Cesium"
          );
        }
      }
    })();

    return () => {
      destroyed = true;
      if (viewerRef.current && !viewerRef.current.isDestroyed()) {
        viewerRef.current.destroy();
      }
      viewerRef.current = null;
      pointCollectionRef.current = null;
      cesiumRef.current = null;
    };
  }, []);

  // Dynamically size points based on camera altitude
  useEffect(() => {
    const Cesium = cesiumRef.current;
    const viewer = viewerRef.current;
    if (!Cesium || !viewer || !ready) return;

    const updatePointSizes = () => {
      const pc = pointCollectionRef.current;
      if (!pc) return;
      const height = viewer.camera.positionCartographic?.height ?? INITIAL_HEIGHT;
      const size = Math.max(4, Math.min(8, 10 - Math.log10(Math.max(height, 1)) * 0.8));
      const selSize = size * 2.2;
      for (let i = 0; i < pc.length; i++) {
        const pt = pc.get(i);
        pt.pixelSize = pt === selectedPointRef.current ? selSize : size;
      }
    };

    viewer.camera.changed.addEventListener(updatePointSizes);
    return () => {
      if (!viewer.isDestroyed()) {
        viewer.camera.changed.removeEventListener(updatePointSizes);
      }
    };
  }, [ready]);

  // Update points when vessels change
  useEffect(() => {
    const Cesium = cesiumRef.current;
    const pc = pointCollectionRef.current;
    const viewer = viewerRef.current;
    if (!Cesium || !pc || !viewer || !ready) return;

    pc.removeAll();
    selectedPointRef.current = null;

    const accentDim = Cesium.Color.fromCssColorString(ACCENT).withAlpha(0.75);
    const accentBright = Cesium.Color.fromCssColorString(ACCENT);

    const height = viewer.camera.positionCartographic?.height ?? INITIAL_HEIGHT;
    const pixelSize = Math.max(4, Math.min(8, 10 - Math.log10(Math.max(height, 1)) * 0.8));
    const selectedSize = pixelSize * 2.2;

    for (const v of vessels) {
      if (v.lat == null || v.lon == null) continue;
      const isSelected = v.mmsi === selectedMmsi;
      const pt = pc.add({
        position: Cesium.Cartesian3.fromDegrees(v.lon, v.lat, 0),
        pixelSize: isSelected ? selectedSize : pixelSize,
        color: isSelected ? accentBright : accentDim,
        outlineColor: isSelected ? accentBright : Cesium.Color.TRANSPARENT,
        outlineWidth: isSelected ? 3 : 0,
      }) as any;
      pt._mmsi = v.mmsi;
      if (isSelected) selectedPointRef.current = pt;
    }
  }, [vessels, ready, selectedMmsi]);

  return (
    <div ref={containerRef} className="globe-3d">
      {!ready && !error && (
        <div className="globe-3d__loading">
          <p>LOADING 3D ENGINE</p>
        </div>
      )}
      {error && (
        <div className="globe-3d__error">
          <p>CESIUM_LOAD_FAILED</p>
          <p>{error}</p>
        </div>
      )}
    </div>
  );
}
