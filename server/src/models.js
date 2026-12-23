import mongoose from "mongoose";

const { Schema, model } = mongoose;
const options = { timestamps: true };

export const Reader = model(
  "Reader",
  new Schema(
    {
      readerId: { type: String, required: true, unique: true, trim: true },
      name: { type: String, required: true },
      zone: { type: String, required: true },
      isExit: { type: Boolean, default: false },
    },
    options,
  ),
);

export const Asset = model(
  "Asset",
  new Schema(
    {
      assetCode: {
        type: String,
        required: true,
        unique: true,
        trim: true,
        uppercase: true,
      },
      name: { type: String, required: true, trim: true, maxlength: 120 },
      category: {
        type: String,
        required: true,
        enum: ["Laptop", "Projector", "Camera", "Lab Equipment", "Other"],
      },
      tagId: {
        type: String,
        required: true,
        unique: true,
        trim: true,
        uppercase: true,
      },
      homeZone: { type: String, required: true, trim: true },
      allowedZones: { type: [String], default: [] },
      lastZone: String,
      lastSeenAt: Date,
      checkout: {
        borrower: String,
        dueAt: Date,
        checkedOutAt: Date,
      },
    },
    options,
  ),
);

export const ScanEvent = model(
  "ScanEvent",
  new Schema(
    {
      eventId: { type: String, required: true, unique: true },
      tagId: { type: String, required: true },
      readerId: { type: String, required: true },
      zone: { type: String, required: true },
      observedAt: { type: Date, required: true },
      source: {
        type: String,
        enum: ["simulator", "reader"],
        default: "reader",
      },
      asset: { type: Schema.Types.ObjectId, ref: "Asset" },
      findings: { type: [Schema.Types.Mixed], default: undefined },
    },
    options,
  ),
);
ScanEvent.schema.index({ asset: 1, observedAt: -1 });

export const Alert = model(
  "Alert",
  new Schema(
    {
      key: { type: String, required: true, unique: true },
      type: { type: String, required: true },
      severity: {
        type: String,
        enum: ["high", "medium", "low"],
        required: true,
      },
      title: { type: String, required: true },
      detail: { type: String, required: true },
      recommendation: { type: String, required: true },
      status: { type: String, enum: ["open", "resolved"], default: "open" },
      asset: { type: Schema.Types.ObjectId, ref: "Asset" },
      eventId: String,
      resolvedAt: Date,
    },
    options,
  ),
);
