import test from "node:test";
import assert from "node:assert/strict";
import {
  campusCheckpoints,
  countReaderObservations,
  groupCheckpointObservations,
  pointAlongPath,
  walkwayBetween,
} from "../src/mapGeometry.js";

test("checkpoint history orders delayed reads and groups consecutive repeat observations", () => {
  const event = (id, readerId, observedAt) => ({
    _id: id,
    readerId,
    zone: readerId,
    observedAt,
  });
  const stops = groupCheckpointObservations([
    event("4", "R-01", "2026-01-01T10:03:00Z"),
    event("2", "R-01", "2026-01-01T10:01:00Z"),
    event("3", "R-02", "2026-01-01T10:02:00Z"),
    event("1", "R-01", "2026-01-01T10:00:00Z"),
  ]);
  assert.deepEqual(
    stops.map((stop) => stop.readerId),
    ["R-01", "R-02", "R-01"],
  );
  assert.equal(stops[0].scanCount, 2);
  assert.equal(stops[0].firstEventId, "1");
  assert.equal(stops[0].lastEventId, "2");
  assert.deepEqual([...countReaderObservations(stops)], [["R-01", 3], ["R-02", 1]]);
});

test("mapped walkways connect reader locations and reverse correctly", () => {
  const points = walkwayBetween("R-01", "R-05");
  assert.deepEqual(points[0], campusCheckpoints["R-01"].path[0]);
  assert.deepEqual(points.at(-1), campusCheckpoints["R-05"].path[0]);
  assert.deepEqual(walkwayBetween("R-05", "R-01"), [...points].reverse());
  assert.deepEqual(walkwayBetween("R-02", "R-02"), [
    campusCheckpoints["R-02"].path[0],
  ]);
  assert.deepEqual(walkwayBetween("R-02", "unmapped"), []);
});

test("route replay interpolates between actual checkpoint positions", () => {
  const points = [
    [0, 0],
    [20, 0],
    [20, 30],
  ];
  assert.deepEqual(pointAlongPath(points, 0), [0, 0]);
  assert.deepEqual(pointAlongPath(points, 0.25), [10, 0]);
  assert.deepEqual(pointAlongPath(points, 0.5), [20, 0]);
  assert.deepEqual(pointAlongPath(points, 0.75), [20, 15]);
  assert.deepEqual(pointAlongPath(points, 1), [20, 30]);
  assert.equal(pointAlongPath([], 0.5), null);
});
