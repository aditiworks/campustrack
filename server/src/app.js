import express from "express";
import cors from "cors";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Asset, Reader, ScanEvent, Alert } from "./models.js";
import { ingestScan } from "./scans.js";
import { checkAssetPolicies } from "./monitoring.js";
import { answerQuestion } from "./assistant.js";

const app = express();
app.use(cors({ origin: process.env.CLIENT_ORIGIN || "http://localhost:5173" }));
app.use(express.json({ limit: "64kb" }));
const asyncRoute = (handler) => (req, res, next) =>
  Promise.resolve(handler(req, res)).catch(next);
const fail = (res, status, message) =>
  res.status(status).json({ error: message });
const text = (value) => (typeof value === "string" ? value.trim() : "");

app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
app.get(
  "/api/readers",
  asyncRoute(async (_req, res) =>
    res.json(await Reader.find().sort({ name: 1 })),
  ),
);
app.get(
  "/api/assets",
  asyncRoute(async (_req, res) =>
    res.json(await Asset.find().sort({ assetCode: 1 })),
  ),
);
app.post(
  "/api/assets",
  asyncRoute(async (req, res) => {
    const { assetCode, name, category, tagId, homeZone, allowedZones } =
      req.body;
    if (
      ![assetCode, name, category, tagId, homeZone].every((value) =>
        text(value),
      )
    )
      return fail(
        res,
        400,
        "Asset code, name, category, RFID tag and home zone are required.",
      );
    if (
      allowedZones !== undefined &&
      (!Array.isArray(allowedZones) ||
        !allowedZones.every((value) => typeof value === "string"))
    )
      return fail(res, 400, "Allowed zones must be a list of location names.");
    const zones = await Reader.distinct("zone");
    if (
      !zones.includes(homeZone) ||
      allowedZones?.some((zone) => !zones.includes(zone))
    )
      return fail(res, 400, "Choose registered campus zones.");
    const asset = await Asset.create({
      assetCode,
      name,
      category,
      tagId,
      homeZone,
      allowedZones: allowedZones || [],
    });
    res.status(201).json(asset);
  }),
);
app.patch(
  "/api/assets/:id",
  asyncRoute(async (req, res) => {
    const asset = await Asset.findById(req.params.id);
    if (!asset) return fail(res, 404, "Asset was not found.");
    for (const field of ["name", "category"]) {
      if (req.body[field] !== undefined) {
        if (!text(req.body[field]))
          return fail(res, 400, `${field} cannot be empty.`);
        asset[field] = req.body[field];
      }
    }
    const zones = await Reader.distinct("zone");
    if (req.body.homeZone !== undefined) {
      if (!zones.includes(req.body.homeZone))
        return fail(res, 400, "Choose a registered home zone.");
      asset.homeZone = req.body.homeZone;
    }
    if (req.body.allowedZones !== undefined) {
      if (
        !Array.isArray(req.body.allowedZones) ||
        req.body.allowedZones.some((zone) => !zones.includes(zone))
      )
        return fail(res, 400, "Choose registered allowed zones.");
      asset.allowedZones = req.body.allowedZones;
    }
    res.json(await asset.save());
  }),
);
app.get(
  "/api/assets/:id/history",
  asyncRoute(async (req, res) => {
    const asset = await Asset.findById(req.params.id);
    if (!asset) return fail(res, 404, "Asset was not found.");
    res.json(
      await ScanEvent.find({ asset: asset._id })
        .sort({ observedAt: -1 })
        .limit(100),
    );
  }),
);
app.post(
  "/api/assets/:id/checkout",
  asyncRoute(async (req, res) => {
    const borrower = text(req.body.borrower);
    const dueAt = new Date(req.body.dueAt);
    if (!borrower || !Number.isFinite(dueAt.getTime()) || dueAt <= new Date())
      return fail(res, 400, "A borrower and future return date are required.");
    const asset = await Asset.findOneAndUpdate(
      { _id: req.params.id, "checkout.borrower": { $exists: false } },
      { $set: { checkout: { borrower, dueAt, checkedOutAt: new Date() } } },
      { new: true },
    );
    if (!asset) return fail(res, 409, "Asset is unavailable for checkout.");
    res.json(asset);
  }),
);
app.post(
  "/api/assets/:id/return",
  asyncRoute(async (req, res) => {
    const asset = await Asset.findOneAndUpdate(
      { _id: req.params.id, "checkout.borrower": { $exists: true } },
      { $unset: { checkout: 1 } },
      { new: true },
    );
    if (!asset) return fail(res, 409, "Asset has no active checkout.");
    res.json(asset);
  }),
);
app.get(
  "/api/scans",
  asyncRoute(async (_req, res) =>
    res.json(
      await ScanEvent.find()
        .sort({ observedAt: -1 })
        .limit(100)
        .populate("asset", "name assetCode"),
    ),
  ),
);
app.post(
  "/api/scans",
  asyncRoute(async (req, res) => {
    const receivedAt = new Date();
    const tagId = text(req.body.tagId).toUpperCase();
    const readerId = text(req.body.readerId);
    const eventId =
      req.body.eventId === undefined ? randomUUID() : text(req.body.eventId);
    const observedAt =
      req.body.observedAt === undefined
        ? receivedAt
        : new Date(req.body.observedAt);
    const source = req.body.source || "reader";
    if (
      !tagId ||
      !readerId ||
      !eventId ||
      [tagId, readerId, eventId].some((value) => value.length > 128) ||
      !["reader", "simulator"].includes(source) ||
      !Number.isFinite(observedAt.getTime()) ||
      observedAt.getTime() > receivedAt.getTime() + 60000
    )
      return fail(
        res,
        400,
        "Provide valid tag, reader, event ID, source and observation time.",
      );
    const result = await ingestScan({
      tagId,
      readerId,
      eventId,
      observedAt: new Date(Math.min(observedAt.getTime(), receivedAt.getTime())),
      source,
    });
    if (result.error) return fail(res, result.status, result.error);
    res.status(201).json(result);
  }),
);
app.get(
  "/api/alerts",
  asyncRoute(async (_req, res) => {
    await checkAssetPolicies();
    res.json(
      await Alert.find()
        .sort({ createdAt: -1 })
        .limit(100)
        .populate("asset", "name assetCode"),
    );
  }),
);
app.patch(
  "/api/alerts/:id/resolve",
  asyncRoute(async (req, res) => {
    const alert = await Alert.findByIdAndUpdate(
      req.params.id,
      { status: "resolved", resolvedAt: new Date() },
      { new: true },
    );
    if (!alert) return fail(res, 404, "Alert was not found.");
    res.json(alert);
  }),
);
app.post(
  "/api/assistant",
  asyncRoute(async (req, res) => {
    const question = text(req.body.question);
    if (!question || question.length > 500)
      return fail(res, 400, "Enter a question of 1–500 characters.");
    await checkAssetPolicies();
    res.json(await answerQuestion(question));
  }),
);
app.use("/api", (_req, res) => fail(res, 404, "API route was not found."));
const publicDirectory = fileURLToPath(
  new URL("../../client/dist", import.meta.url),
);
app.use(express.static(publicDirectory));
app.get("*", (_req, res) =>
  res.sendFile(path.join(publicDirectory, "index.html")),
);
app.use((error, _req, res, _next) => {
  if (error.code === 11000)
    return fail(
      res,
      409,
      "An asset code, RFID tag or event ID already exists.",
    );
  if (
    error.name === "ValidationError" ||
    error.name === "CastError" ||
    error.status === 400
  )
    return fail(res, 400, error.message);
  console.error(error);
  fail(res, 500, "An unexpected server error occurred.");
});
export default app;
