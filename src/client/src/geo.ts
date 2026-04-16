/** COG / heading in degrees, 0 = north, 90 = east. Distance in nautical miles. */
export function pointAtBearingNm(
  lat: number,
  lon: number,
  bearingDeg: number,
  distanceNm: number
): [number, number] {
  const R = 3440.065;
  const δ = distanceNm / R;
  const θ = (bearingDeg * Math.PI) / 180;
  const φ1 = (lat * Math.PI) / 180;
  const λ1 = (lon * Math.PI) / 180;
  const φ2 = Math.asin(
    Math.sin(φ1) * Math.cos(δ) + Math.cos(φ1) * Math.sin(δ) * Math.cos(θ)
  );
  const λ2 =
    λ1 +
    Math.atan2(
      Math.sin(θ) * Math.sin(δ) * Math.cos(φ1),
      Math.cos(δ) - Math.sin(φ1) * Math.sin(φ2)
    );
  return [(φ2 * 180) / Math.PI, (λ2 * 180) / Math.PI];
}

/**
 * AIS often uses 511 for "not available" (heading). COG is 0–360°.
 */
export function courseForVessel(v: {
  cog?: number;
  trueHeading?: number;
}): number | undefined {
  const raw = v.cog ?? v.trueHeading;
  if (raw == null || Number.isNaN(raw)) return undefined;
  if (raw === 511) return undefined;
  if (raw < 0 || raw > 360) return undefined;
  if (raw === 360) return 0;
  return raw;
}
