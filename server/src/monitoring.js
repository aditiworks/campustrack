import { Alert, Asset } from "./models.js";

// Pure evaluation functions make alert decisions independently testable.
export function evaluateScan(asset, reader, event) {
  if (!asset)
    return [
      {
        type: "unknown_tag",
        severity: "medium",
        title: "Unknown RFID tag",
        detail: `${event.tagId} was detected at ${reader.zone}.`,
        recommendation: "Verify the tag and register the asset if appropriate.",
      },
    ];

  const alerts = [];
  const checkedOut = Boolean(asset.checkout?.borrower);
  if (reader.isExit && !checkedOut)
    alerts.push({
      type: "unauthorized_exit",
      severity: "high",
      title: "Unapproved exit-area detection",
      detail: `${asset.name} (${asset.assetCode}) was observed at ${reader.zone} without an active checkout.`,
      recommendation:
        "Contact campus security and verify whether movement is authorized.",
    });
  if (
    !reader.isExit &&
    asset.allowedZones?.length &&
    !asset.allowedZones.includes(reader.zone)
  )
    alerts.push({
      type: "restricted_zone",
      severity: "medium",
      title: "Asset outside approved zones",
      detail: `${asset.name} was observed at ${reader.zone}.`,
      recommendation:
        "Check the movement authorization and return the asset if necessary.",
    });
  return alerts;
}

export function evaluateOverdue(asset, now = new Date()) {
  if (
    !asset.checkout?.borrower ||
    !asset.checkout.dueAt ||
    new Date(asset.checkout.dueAt) >= now
  )
    return null;
  return {
    type: "overdue",
    severity: "medium",
    title: "Asset return overdue",
    detail: `${asset.name} is overdue for return by ${asset.checkout.borrower}.`,
    recommendation: "Contact the borrower to arrange a return.",
  };
}

const OBSERVATION_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

export function evaluateStaleObservation(asset, now = new Date()) {
  const lastObservation = asset.lastSeenAt || asset.createdAt;
  if (
    !lastObservation ||
    asset.checkout?.borrower ||
    now.getTime() - new Date(lastObservation).getTime() < OBSERVATION_WINDOW_MS
  ) {
    return null;
  }
  return {
    type: "stale_observation",
    severity: "low",
    title: "Inventory verification due",
    detail: `${asset.name} has no RFID observation within the last seven days.`,
    recommendation: "Perform a physical inventory check and scan the RFID tag.",
  };
}

export async function recordAlert(key, details, context = {}) {
  try {
    return await Alert.findOneAndUpdate(
      { key },
      { $setOnInsert: { key, ...details, ...context } },
      {
        upsert: true,
        new: true,
        setDefaultsOnInsert: true,
      },
    );
  } catch (error) {
    if (error.code !== 11000) throw error;
    return Alert.findOne({ key });
  }
}

export async function checkAssetPolicies() {
  const now = new Date();
  const cutoff = new Date(now.getTime() - OBSERVATION_WINDOW_MS);
  const assets = await Asset.find({
    $or: [
      { "checkout.dueAt": { $lt: now } },
      { lastSeenAt: { $lte: cutoff } },
      { lastSeenAt: { $exists: false }, createdAt: { $lte: cutoff } },
    ],
  });
  for (const asset of assets) {
    const details = evaluateOverdue(asset, now);
    if (details)
      await recordAlert(
        `overdue:${asset.id}:${asset.checkout.checkedOutAt?.toISOString()}`,
        details,
        { asset: asset._id },
      );
    const stale = evaluateStaleObservation(asset, now);
    if (stale)
      await recordAlert(
        `stale:${asset.id}:${(asset.lastSeenAt || asset.createdAt).toISOString()}`,
        stale,
        { asset: asset._id },
      );
  }
}
