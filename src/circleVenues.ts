export type Zone = { id: string; name: string; radius: number; lat: number; lon: number };

export const pilotVenues: Zone[] = [
  { id: 'osm-way-24490739', name: 'HSR Club', radius: 50, lat: 12.90955, lon: 77.64328 },
  { id: 'osm-way-23029712', name: 'Sree Kanteerava Stadium', radius: 50, lat: 12.96945, lon: 77.5927 },
  { id: 'osm-way-393815407', name: 'Koramangala Indoor Stadium', radius: 50, lat: 12.94351, lon: 77.6228 },
  { id: 'osm-node-9103732101', name: 'cult.fit', radius: 50, lat: 12.91576, lon: 77.61033 },
];

type Point = Pick<Zone, 'lat' | 'lon'>;
export const nearbyRadius = 25;

export function distanceMetres(a: Point, b: Point) {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((a.lat - b.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((a.lon - b.lon) * rad) / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(Math.min(1, h)));
}

export function nearbyVenues(fix: Point, venues = pilotVenues) {
  return venues
    .map((venue) => ({ venue, metres: distanceMetres(fix, venue) }))
    .filter(({ metres }) => metres <= nearbyRadius)
    .sort((a, b) => a.metres - b.metres)
    .slice(0, 3);
}

export function nearbyPrompt(nearby: readonly Zone[], dismissed: readonly string[]) {
  return {
    venue: nearby.find(({ id }) => !dismissed.includes(id)),
    acknowledged: [...new Set([...dismissed, ...nearby.map(({ id }) => id)])],
  };
}
