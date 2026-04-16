export type BBox = [[number, number], [number, number]];

export type ClientToServerMessage =
  | { type: "ping" };

export type NormalizedVesselUpdate = {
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
  vessels: NormalizedVesselUpdate[];
};

export type ServerToClientMessage =
  | NormalizedVesselUpdate
  | BatchMessage
  | { type: "status"; upstream: "connected" | "disconnected" | "reconnecting"; error?: string }
  | { type: "pong" };
