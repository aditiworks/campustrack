import { test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import request from "supertest";
import app from "../src/app.js";
import { Reader, Asset, ScanEvent, Alert } from "../src/models.js";

test("registration, validation, scan ingestion, alert lifecycle and assistant", async (t) => {
  const database = `campustrack_test_${Date.now()}`;
  await mongoose.connect(
    process.env.TEST_MONGODB_URI || "mongodb://127.0.0.1:27017",
    { dbName: database, serverSelectionTimeoutMS: 5000 },
  );
  t.after(async () => {
    if (mongoose.connection.name === database)
      await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  await Promise.all([
    Reader.init(),
    Asset.init(),
    ScanEvent.init(),
    Alert.init(),
  ]);
  await Reader.create([
    { readerId: "LAB", name: "Lab reader", zone: "Lab" },
    { readerId: "GATE", name: "Gate reader", zone: "Gate", isExit: true },
  ]);
  const payload = {
    assetCode: "LT-TEST",
    name: "HP ProBook",
    category: "Laptop",
    tagId: "E200TEST",
    homeZone: "Lab",
    allowedZones: ["Lab"],
  };
  const created = await request(app)
    .post("/api/assets")
    .send(payload)
    .expect(201);
  const id = created.body._id;
  await Asset.updateOne({ _id: id }, { $set: { lastSeenAt: null } });
  await request(app).post("/api/assets").send(payload).expect(409);
  await request(app).post("/api/assets").send({}).expect(400);
  await request(app)
    .post("/api/scans")
    .send({ tagId: payload.tagId, readerId: "NONEXISTENT" })
    .expect(404);
  const scan = {
    tagId: payload.tagId,
    readerId: "LAB",
    eventId: "first",
    source: "simulator",
    observedAt: new Date(Date.now() - 1000).toISOString(),
  };
  const first = await request(app).post("/api/scans").send(scan).expect(201);
  assert.equal(first.body.asset.lastZone, "Lab");
  const gate = await request(app)
    .post("/api/scans")
    .send({
      ...scan,
      readerId: "GATE",
      eventId: "second",
      observedAt: new Date().toISOString(),
    })
    .expect(201);
  assert.equal(gate.body.alerts[0].type, "unauthorized_exit");
  // Submitting the same eventId with a different readerId is a conflict.
  await request(app)
    .post("/api/scans")
    .send({ ...scan, eventId: "first", readerId: "GATE" })
    .expect(409);
  await request(app).post("/api/scans").send(scan).expect(201);
  await request(app)
    .post("/api/scans")
    .send({
      ...scan,
      eventId: "delayed",
      observedAt: new Date(Date.now() - 10000).toISOString(),
    })
    .expect(201);
  const history = await request(app)
    .get(`/api/assets/${id}/history`)
    .expect(200);
  assert.equal(history.body.length, 3);
  const assets = await request(app).get("/api/assets").expect(200);
  assert.equal(assets.body[0].lastZone, "Gate");
  const alert = await request(app).get("/api/alerts").expect(200);
  assert.equal(alert.body.length, 1);
  await request(app)
    .patch(`/api/alerts/${alert.body[0]._id}/resolve`)
    .expect(200);
  const response = await request(app)
    .post("/api/assistant")
    .send({ question: "Where is LT-TEST?" })
    .expect(200);
  assert.match(response.body.answer, /Gate/i);
  await request(app)
    .post(`/api/assets/${id}/checkout`)
    .send({ borrower: "Student 1", dueAt: new Date(Date.now() + 86400000) })
    .expect(200);
  await request(app)
    .post(`/api/assets/${id}/checkout`)
    .send({ borrower: "Student 2", dueAt: new Date(Date.now() + 86400000) })
    .expect(409);
  await request(app).post(`/api/assets/${id}/return`).send({}).expect(200);
  await request(app).post(`/api/assets/${id}/return`).send({}).expect(409);

  // A reader with a small amount of clock skew cannot set the asset's location in the future.
  const skewed = await request(app)
    .post("/api/scans")
    .send({ ...scan, eventId: "clock-skew", observedAt: new Date(Date.now() + 30000).toISOString() })
    .expect(201);
  assert.ok(new Date(skewed.body.event.observedAt) <= new Date());
  assert.equal(skewed.body.asset.lastSeenAt, skewed.body.event.observedAt);
  await request(app)
    .post("/api/scans")
    .send({ ...scan, eventId: "excessive-clock-skew", observedAt: new Date(Date.now() + 120000).toISOString() })
    .expect(400);

  const unobserved = await Asset.create({
    ...payload,
    assetCode: "LT-STALE",
    tagId: "E200STALE",
    lastSeenAt: null,
    createdAt: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000),
  });
  await Asset.create({
    ...payload, assetCode: "PJ-1", tagId: "PROJECTOR1", name: "Epson", category: "Projector",
    lastZone: "Gate",
  });
  for (const [question, expected] of [
    ["How many computers do we have?", "Registered assets in the Laptop category: 2."],
    ["Count our notebooks", "Registered assets in the Laptop category: 2."],
    ["Number of PCs in Lab?", "Registered assets in the Laptop category last observed in Lab: 1."],
    ["How many cameras are registered?", "Registered assets in the Camera category: 0."],
  ]) {
    const result = await request(app).post("/api/assistant").send({ question }).expect(200);
    assert.equal(result.body.answer, expected);
    assert.equal(result.body.mode, "local-records");
  }
  const policies = await request(app).get("/api/alerts").expect(200);
  assert.ok(policies.body.some((item) => item.type === "stale_observation" && item.asset?._id === String(unobserved._id)));
});
