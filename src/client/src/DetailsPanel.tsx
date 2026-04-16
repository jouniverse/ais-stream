import type { Vessel } from "./types";
import { describeShipType, describeNavStatus } from "./vesselFilters";

function fmtNum(n: number | undefined, suffix = ""): string {
  if (n == null || Number.isNaN(n)) return "—";
  return `${n.toFixed(1)}${suffix}`;
}

function fmtInt(n: number | undefined): string {
  if (n == null || Number.isNaN(n)) return "—";
  return String(n);
}

type DetailsPanelProps = {
  vessel: Vessel | null;
  onClose: () => void;
};

export function DetailsPanel({ vessel, onClose }: DetailsPanelProps) {
  return (
    <aside className="details-panel">
      <div className="details-panel__head">
        <h2>vessel · record</h2>
        {vessel ? (
          <button
            type="button"
            className="details-panel__close"
            onClick={onClose}
          >
            clear
          </button>
        ) : null}
      </div>
      {!vessel ? (
        <p className="details-panel__hint">
          Select a contact on the map or globe. MMSI and position are the most
          reliable fields; static AIS (name, destination, type) arrives
          intermittently.
        </p>
      ) : (
        <dl className="details-panel__dl">
          <dt>MMSI</dt>
          <dd>
            {vessel.mmsi}{" "}
            <a
              className="details-panel__ext-link"
              href={`https://www.vesselfinder.com/vessels/details/${vessel.mmsi}`}
              target="_blank"
              rel="noopener noreferrer"
              title="Look up on VesselFinder"
            >
              [mmsi]
            </a>
          </dd>
          <dt>Name</dt>
          <dd>
            {vessel.name ?? "—"}
            {vessel.name && (
              <>
                {" "}
                <a
                  className="details-panel__ext-link"
                  href={`https://www.shipindex.org/ships/${encodeURIComponent(
                    vessel.name.toLowerCase().replace(/\s+/g, "_")
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Look up on ShipIndex.org"
                >
                  [name]
                </a>
              </>
            )}
          </dd>
          <dt>Latitude</dt>
          <dd>{fmtNum(vessel.lat, "°")}</dd>
          <dt>Longitude</dt>
          <dd>{fmtNum(vessel.lon, "°")}</dd>
          <dt>SOG (kn)</dt>
          <dd>{fmtNum(vessel.sog)}</dd>
          <dt>COG (°)</dt>
          <dd>{fmtNum(vessel.cog)}</dd>
          <dt>Heading</dt>
          <dd>{fmtInt(vessel.trueHeading)}</dd>
          <dt>Nav status</dt>
          <dd>
            {describeNavStatus(vessel.navStatus)}
            {vessel.navStatus != null && vessel.navStatus !== 15
              ? ` (${vessel.navStatus})`
              : ""}
          </dd>
          <dt>Destination</dt>
          <dd>{vessel.destination ?? "—"}</dd>
          <dt>Ship type (AIS)</dt>
          <dd>
            {describeShipType(vessel.shipType)}
            {vessel.shipType != null ? ` (${fmtInt(vessel.shipType)})` : ""}
          </dd>
          <dt>IMO number</dt>
          <dd>
            {vessel.imoNumber ?? "—"}
            {vessel.imoNumber && (
              <>
                {" "}
                <a
                  className="details-panel__ext-link"
                  href={`https://gisis.imo.org/Public/SHIPS/ShipDetails.aspx?IMONumber=${vessel.imoNumber}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Look up on IMO GISIS"
                >
                  [imo]
                </a>
              </>
            )}
          </dd>
          <dt>Max draught (m)</dt>
          <dd>{fmtNum(vessel.maxDraught)}</dd>
          <dt>Call sign</dt>
          <dd>{vessel.callSign ?? "—"}</dd>
          <dt>Last message</dt>
          <dd>{vessel.messageType ?? "—"}</dd>
        </dl>
      )}
    </aside>
  );
}
