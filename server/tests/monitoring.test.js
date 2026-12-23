import test from "node:test";
import assert from "node:assert/strict";
import {
  evaluateScan,
  evaluateOverdue,
  evaluateStaleObservation,
} from "../src/monitoring.js";

const asset = {
  name: "Test laptop",
  assetCode: "LT-900",
  allowedZones: ["Computer Lab"],
};
const event = { tagId: "E900" };

test("stale assets are flagged for physical inventory verification", () => {
  const now = new Date("2025-01-15");
  assert.equal(
    evaluateStaleObservation(
      { ...asset, lastSeenAt: new Date("2025-01-01") },
      now,
    ).type,
    "stale_observation",
  );
  assert.equal(
    evaluateStaleObservation(
      { ...asset, lastSeenAt: new Date("2025-01-14") },
      now,
    ),
    null,
  );
});

test("approved zone generates no alert", () => {
  assert.deepEqual(evaluateScan(asset, { zone: "Computer Lab" }, event), []);
});
test("unapproved exit-area scan generates high priority alert", () => {
  const [result] = evaluateScan(
    asset,
    { zone: "Main Gate", isExit: true },
    event,
  );
  assert.equal(result.type, "unauthorized_exit");
  assert.equal(result.severity, "high");
});
test("active checkout permits an exit-area observation", () => {
  assert.deepEqual(
    evaluateScan(
      { ...asset, checkout: { borrower: "Student 1" } },
      { zone: "Main Gate", isExit: true },
      event,
    ),
    [],
  );
});
test("unknown tag is recorded for review", () => {
  const [result] = evaluateScan(null, { zone: "Library" }, event);
  assert.equal(result.type, "unknown_tag");
});
test("restricted zone generates a movement alert", () => {
  const [result] = evaluateScan(asset, { zone: "Library" }, event);
  assert.equal(result.type, "restricted_zone");
});
test("overdue loans are detected", () => {
  const now = new Date("2025-01-02");
  assert.equal(
    evaluateOverdue(
      {
        ...asset,
        checkout: { borrower: "Student 1", dueAt: new Date("2025-01-01") },
      },
      now,
    ).type,
    "overdue",
  );
  assert.equal(
    evaluateOverdue(
      {
        ...asset,
        checkout: { borrower: "Student 1", dueAt: new Date("2025-01-03") },
      },
      now,
    ),
    null,
  );
});
