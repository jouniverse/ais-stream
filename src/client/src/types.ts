export type UpstreamStatus = "connected" | "disconnected" | "reconnecting";

export type Vessel = {
  mmsi: string;
  lat?: number;
  lon?: number;
  sog?: number;
  cog?: number;
  trueHeading?: number;
  navStatus?: number;
  name?: string;
  destination?: string;
  shipType?: number;
  callSign?: string;
  imoNumber?: number;
  maxDraught?: number;
  messageType?: string;
  updatedAt: number;
};

export type VesselUpdate = {
  type: "vessel";
  messageType: string;
  mmsi: string;
  lat?: number;
  lon?: number;
  sog?: number;
  cog?: number;
  trueHeading?: number;
  navStatus?: number;
  name?: string;
  destination?: string;
  shipType?: number;
  callSign?: string;
  imoNumber?: number;
  maxDraught?: number;
  updatedAt: number;
};

export type BatchMessage = {
  type: "batch";
  vessels: VesselUpdate[];
};

export type StatusMessage = {
  type: "status";
  upstream: UpstreamStatus;
  error?: string;
};

export type ServerMessage =
  | VesselUpdate
  | BatchMessage
  | StatusMessage
  | { type: "pong" };
