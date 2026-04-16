import { useMemo, useState } from "react";
import "./App.css";
import { DetailsPanel } from "./DetailsPanel";
import { Globe3D } from "./Globe3D";
import { Map2D } from "./Map2D";
import { MapToolbar } from "./MapToolbar";
import { useAisStream } from "./useAisStream";
import { vesselStore } from "./vesselStore";
import {
  defaultMapFilters,
  applyFilters,
  parseMaxDisplayed,
  type MapFilterState,
} from "./vesselFilters";

type ViewMode = "2d" | "3d";

export default function App() {
  const [mode, setMode] = useState<ViewMode>("2d");
  const [selectedMmsi, setSelectedMmsi] = useState<string | null>(null);
  const [filters, setFilters] = useState<MapFilterState>(defaultMapFilters);
  const [showHeading, setShowHeading] = useState(false);

  // Connects WS, feeds VesselStore; storeVersion triggers re-render for counts
  const { upstream, storeVersion } = useAisStream();

  const maxDisplayed = parseMaxDisplayed(filters.maxDisplayedStr);

  // Pull filtered vessel list from the store (re-runs when storeVersion bumps)
  const displayVessels = useMemo(() => {
    // storeVersion dependency ensures this recalculates on new data
    void storeVersion;
    const capped = vesselStore.getFiltered(maxDisplayed);
    return applyFilters(capped, filters);
  }, [storeVersion, maxDisplayed, filters]);

  const selectedVessel = useMemo(() => {
    if (!selectedMmsi) return null;
    return vesselStore.get(selectedMmsi) ?? null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedMmsi, storeVersion]);

  const indexedTotal = vesselStore.size;

  return (
    <div className="app app--terminal">
      <header className="app__toolbar">
        <div className="app__title-block">
          <p className="app__kicker">COMMAND &gt; AIS_TRACK</p>
          <h1>GLOBAL · LIVE FEED</h1>
        </div>
        <div className="app__toolbar-actions">
          <span
            className="app__status"
            data-state={upstream}
            title="Connection to local AIS proxy"
          >
            proxy: {upstream}
          </span>
          <div
            className="app__toggle"
            role="group"
            aria-label="Map projection"
          >
            <button
              type="button"
              aria-pressed={mode === "2d"}
              onClick={() => setMode("2d")}
            >
              2D
            </button>
            <button
              type="button"
              aria-pressed={mode === "3d"}
              onClick={() => setMode("3d")}
            >
              3D
            </button>
          </div>
        </div>
      </header>
      <MapToolbar
        filters={filters}
        onFiltersChange={setFilters}
        showHeading={showHeading}
        onShowHeadingChange={setShowHeading}
        indexedTotal={indexedTotal}
        displayedCount={displayVessels.length}
      />
      <div className="app__main">
        <div className="app__map-wrap">
          {mode === "2d" ? (
            <Map2D
              vessels={displayVessels}
              onSelectVessel={setSelectedMmsi}
              selectedMmsi={selectedMmsi}
              showHeading={showHeading}
            />
          ) : (
            <Globe3D
              vessels={displayVessels}
              onSelectVessel={setSelectedMmsi}
              selectedMmsi={selectedMmsi}
            />
          )}
        </div>
        <DetailsPanel
          vessel={selectedVessel}
          onClose={() => setSelectedMmsi(null)}
        />
      </div>
    </div>
  );
}
