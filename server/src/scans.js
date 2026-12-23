import { Asset, Reader, ScanEvent } from "./models.js";
import { evaluateScan, recordAlert } from "./monitoring.js";

export async function ingestScan(input) {
  const reader = await Reader.findOne({ readerId: input.readerId });
  if (!reader) return { error: "RFID reader was not found.", status: 404 };
  let event = await ScanEvent.findOne({ eventId: input.eventId });
  if (
    event &&
    (event.tagId !== input.tagId || event.readerId !== input.readerId)
  ) {
    return {
      error: "This event ID belongs to another RFID observation.",
      status: 409,
    };
  }
  if (!event) {
    const asset = await Asset.findOne({ tagId: input.tagId });
    try {
      event = await ScanEvent.create({
        ...input,
        zone: reader.zone,
        asset: asset?._id,
        findings: evaluateScan(asset, reader, input),
      });
    } catch (error) {
      if (error.code !== 11000) throw error;
      return ingestScan(input);
    }
  }
  const asset = event.asset ? await Asset.findById(event.asset) : null;
  // Delayed reader events stay in history without moving the current location backwards.
  if (asset)
    await Asset.updateOne(
      {
        _id: asset._id,
        $or: [
          { lastSeenAt: { $exists: false } },
          { lastSeenAt: { $lt: event.observedAt } },
        ],
      },
      {
        $set: { lastZone: event.zone, lastSeenAt: event.observedAt },
      },
    );
  const alerts = await Promise.all(
    (event.findings ?? evaluateScan(asset, reader, event)).map((details) =>
      recordAlert(`${event.eventId}:${details.type}`, details, {
        asset: asset?._id,
        eventId: event.eventId,
      }),
    ),
  );
  return {
    event,
    alerts,
    asset: asset ? await Asset.findById(asset._id) : null,
  };
}
