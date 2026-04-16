import type { Vessel, VesselUpdate } from "./types";

type Listener = () => void;

/**
 * Plain-JS vessel state store, decoupled from React.
 * Map renderers read directly from this; React components subscribe via
 * useSyncExternalStore for minimal re-renders (counts, selected vessel, etc.).
 */
export class VesselStore {
  private vessels = new Map<string, Vessel>();
  private listeners = new Set<Listener>();
  private _version = 0;
  private _dirty = false;

  get version() {
    return this._version;
  }

  get dirty() {
    return this._dirty;
  }

  clearDirty() {
    this._dirty = false;
  }

  get size() {
    return this.vessels.size;
  }

  get(mmsi: string): Vessel | undefined {
    return this.vessels.get(mmsi);
  }

  getAll(): Vessel[] {
    return Array.from(this.vessels.values());
  }

  /**
   * Returns vessels that have lat/lon, sorted by updatedAt (newest first),
   * capped at maxCount.
   */
  getFiltered(maxCount: number): Vessel[] {
    const list: Vessel[] = [];
    for (const v of this.vessels.values()) {
      if (v.lat != null && v.lon != null) list.push(v);
    }
    list.sort((a, b) => b.updatedAt - a.updatedAt);
    if (list.length > maxCount) list.length = maxCount;
    return list;
  }

  applyBatch(updates: VesselUpdate[]) {
    for (const u of updates) {
      const prev = this.vessels.get(u.mmsi);
      if (prev) {
        if (u.lat != null) prev.lat = u.lat;
        if (u.lon != null) prev.lon = u.lon;
        if (u.sog != null) prev.sog = u.sog;
        if (u.cog != null) prev.cog = u.cog;
        if (u.trueHeading != null) prev.trueHeading = u.trueHeading;
        if (u.navStatus != null) prev.navStatus = u.navStatus;
        if (u.name != null) prev.name = u.name;
        if (u.destination != null) prev.destination = u.destination;
        if (u.shipType != null) prev.shipType = u.shipType;
        if (u.callSign != null) prev.callSign = u.callSign;
        if (u.imoNumber != null) prev.imoNumber = u.imoNumber;
        if (u.maxDraught != null) prev.maxDraught = u.maxDraught;
        if (u.messageType) prev.messageType = u.messageType;
        prev.updatedAt = u.updatedAt;
      } else {
        this.vessels.set(u.mmsi, {
          mmsi: u.mmsi,
          lat: u.lat,
          lon: u.lon,
          sog: u.sog,
          cog: u.cog,
          trueHeading: u.trueHeading,
          navStatus: u.navStatus,
          name: u.name,
          destination: u.destination,
          shipType: u.shipType,
          callSign: u.callSign,
          imoNumber: u.imoNumber,
          maxDraught: u.maxDraught,
          messageType: u.messageType,
          updatedAt: u.updatedAt,
        });
      }
    }
    this._version++;
    this._dirty = true;
    this.notify();
  }

  /** For useSyncExternalStore. */
  subscribe = (fn: Listener): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  /** Snapshot function for useSyncExternalStore — returns the version counter. */
  getSnapshot = (): number => {
    return this._version;
  };

  private notify() {
    for (const fn of this.listeners) fn();
  }
}

/** Singleton store instance shared across the app. */
export const vesselStore = new VesselStore();
