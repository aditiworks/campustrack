// Coordinates in percentages of the illustrative campus map.
const courtyard = [49.2, 50.1];
const southWalk = [49.2, 79.1];

export const campusCheckpoints = {
  "R-01": {
    hub: courtyard,
    path: [
      [20.1, 36.8],
      [20.1, 39.5],
      [22.3, 42.4],
      [41.8, 42.5],
      [43, 46.9],
      [46, 49.3],
      courtyard,
    ],
  },
  "R-02": {
    hub: courtyard,
    path: [
      [78.6, 36.8],
      [78.6, 39.7],
      [76.2, 42.5],
      [56.2, 42.5],
      [55.6, 46],
      [53, 49],
      courtyard,
    ],
  },
  "R-03": {
    hub: southWalk,
    path: [[78.7, 75.3], [68.5, 76.1], [66.9, 78.5], [63, 79.1], southWalk],
  },
  "R-04": {
    hub: southWalk,
    path: [[19.7, 73.2], [26.8, 74.6], [28.1, 77.6], [31.8, 79.1], southWalk],
  },
  "R-05": {
    hub: southWalk,
    path: [[49.2, 87.6], southWalk],
  },
};

// These walkways illustrate transitions between actual observed checkpoints.
// RFID observations do not determine the route taken between readers.
export function walkwayBetween(from, to) {
  const start = campusCheckpoints[from];
  const end = campusCheckpoints[to];
  if (!start || !end) return [];
  if (from === to) return [start.path[0]];
  return [
    ...start.path,
    ...(start.hub === end.hub ? [] : [end.hub]),
    ...end.path.slice(0, -1).reverse(),
  ];
}

export function groupCheckpointObservations(events) {
  const ordered = [...events].sort(
    (a, b) =>
      new Date(a.observedAt) - new Date(b.observedAt) ||
      String(a._id).localeCompare(String(b._id)),
  );
  const stops = [];
  for (const event of ordered) {
    const previous = stops.at(-1);
    if (previous?.readerId === event.readerId) {
      previous.observedAt = event.observedAt;
      previous.lastEventId = event._id;
      previous.scanCount += 1;
    } else {
      stops.push({
        readerId: event.readerId,
        zone: event.zone,
        observedAt: event.observedAt,
        firstEventId: event._id,
        lastEventId: event._id,
        scanCount: 1,
      });
    }
  }
  return stops;
}

export function countReaderObservations(stops) {
  const totals = new Map();
  for (const stop of stops) {
    totals.set(stop.readerId, (totals.get(stop.readerId) || 0) + stop.scanCount);
  }
  return totals;
}

// Equal playback time per percentage point of the map at its 3:2 aspect ratio.
export function pointAlongPath(points, fraction) {
  if (!points.length) return null;
  if (points.length === 1 || fraction <= 0) return points[0];
  if (fraction >= 1) return points.at(-1);

  const lengths = points
    .slice(1)
    .map(([x, y], index) =>
      Math.hypot((x - points[index][0]) * 1.5, y - points[index][1]),
    );
  let distance =
    lengths.reduce((total, length) => total + length, 0) * fraction;
  for (let index = 0; index < lengths.length; index += 1) {
    if (lengths[index] > 0 && distance <= lengths[index]) {
      const progress = distance / lengths[index];
      const [x1, y1] = points[index];
      const [x2, y2] = points[index + 1];
      return [x1 + (x2 - x1) * progress, y1 + (y2 - y1) * progress];
    }
    distance -= lengths[index];
  }
  return points.at(-1);
}
