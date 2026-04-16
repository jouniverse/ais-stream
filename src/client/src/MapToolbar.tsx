import type { MapFilterState } from "./vesselFilters";

const DEFAULT_CAP = 5000;

type MapToolbarProps = {
  filters: MapFilterState;
  onFiltersChange: (f: MapFilterState) => void;
  showHeading: boolean;
  onShowHeadingChange: (v: boolean) => void;
  indexedTotal: number;
  displayedCount: number;
};

export function MapToolbar({
  filters,
  onFiltersChange,
  showHeading,
  onShowHeadingChange,
  indexedTotal,
  displayedCount,
}: MapToolbarProps) {
  return (
    <div className="map-toolbar">
      <div className="map-toolbar__row">
        <label className="map-toolbar__field">
          <span className="map-toolbar__label">MMSI</span>
          <input
            type="search"
            placeholder="e.g. 211476060"
            value={filters.mmsiQuery}
            onChange={(e) =>
              onFiltersChange({ ...filters, mmsiQuery: e.target.value })
            }
          />
        </label>
        <label className="map-toolbar__field map-toolbar__field--grow">
          <span className="map-toolbar__label">name (all words)</span>
          <input
            type="search"
            placeholder="e.g. ever given"
            value={filters.nameQuery}
            onChange={(e) =>
              onFiltersChange({ ...filters, nameQuery: e.target.value })
            }
          />
        </label>
        <label className="map-toolbar__field map-toolbar__field--grow">
          <span className="map-toolbar__label">destination (all words)</span>
          <input
            type="search"
            placeholder="e.g. rotterdam"
            value={filters.destinationQuery}
            onChange={(e) =>
              onFiltersChange({
                ...filters,
                destinationQuery: e.target.value,
              })
            }
          />
        </label>
        <label className="map-toolbar__field">
          <span className="map-toolbar__label">min SOG (kn)</span>
          <input
            type="number"
            min={0}
            step={0.5}
            placeholder="0"
            value={filters.minSog}
            onChange={(e) =>
              onFiltersChange({ ...filters, minSog: e.target.value })
            }
          />
        </label>
        <label className="map-toolbar__field">
          <span className="map-toolbar__label">max on map</span>
          <div className="map-toolbar__stepper">
            <button
              type="button"
              className="map-toolbar__step"
              aria-label="Decrease max vessels by 500"
              onClick={() => {
                const n =
                  parseInt(filters.maxDisplayedStr.replace(/\s/g, ""), 10) ||
                  DEFAULT_CAP;
                onFiltersChange({
                  ...filters,
                  maxDisplayedStr: String(Math.max(100, n - 500)),
                });
              }}
            >
              −
            </button>
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete="off"
              title="Type a number (100–100000)"
              value={filters.maxDisplayedStr}
              onChange={(e) =>
                onFiltersChange({
                  ...filters,
                  maxDisplayedStr: e.target.value,
                })
              }
              onBlur={() => {
                const n = parseInt(
                  filters.maxDisplayedStr.replace(/\s/g, ""),
                  10
                );
                if (!Number.isFinite(n) || n < 100) {
                  onFiltersChange({
                    ...filters,
                    maxDisplayedStr: String(DEFAULT_CAP),
                  });
                }
              }}
            />
            <button
              type="button"
              className="map-toolbar__step"
              aria-label="Increase max vessels by 500"
              onClick={() => {
                const n =
                  parseInt(filters.maxDisplayedStr.replace(/\s/g, ""), 10) ||
                  DEFAULT_CAP;
                onFiltersChange({
                  ...filters,
                  maxDisplayedStr: String(Math.min(100000, n + 500)),
                });
              }}
            >
              +
            </button>
          </div>
        </label>
        <label className="map-toolbar__check">
          <input
            type="checkbox"
            checked={showHeading}
            onChange={(e) => onShowHeadingChange(e.target.checked)}
          />
          <span>course vectors (2D)</span>
        </label>
      </div>
      <p className="map-toolbar__hint">
        SCOPE // GLOBAL AIS FEED · drawn{" "}
        <strong>{displayedCount}</strong> / indexed <strong>{indexedTotal}</strong> ·
        pan/zoom is local only
      </p>
    </div>
  );
}
