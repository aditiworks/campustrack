import "dotenv/config";
import mongoose from "mongoose";
import { Reader, Asset } from "./models.js";
import { ingestScan } from "./scans.js";

await mongoose.connect(
  process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/campustrack",
);
const readers = [
  { readerId: "R-01", name: "Computer lab reader", zone: "Computer Lab" },
  { readerId: "R-02", name: "Library reader", zone: "Library" },
  { readerId: "R-03", name: "Seminar hall reader", zone: "Seminar Hall" },
  { readerId: "R-04", name: "Storeroom reader", zone: "Storeroom" },
  {
    readerId: "R-05",
    name: "Main gate reader",
    zone: "Main Gate",
    isExit: true,
  },
];
const assets = [
  {
    assetCode: "LT-101",
    name: "Dell Latitude",
    category: "Laptop",
    tagId: "E20000101",
    homeZone: "Computer Lab",
    allowedZones: ["Computer Lab", "Library"],
  },
  {
    assetCode: "LT-102",
    name: "HP ProBook",
    category: "Laptop",
    tagId: "E20000102",
    homeZone: "Computer Lab",
    allowedZones: ["Computer Lab", "Library"],
  },
  {
    assetCode: "PJ-201",
    name: "Epson Projector",
    category: "Projector",
    tagId: "E20000201",
    homeZone: "Seminar Hall",
    allowedZones: ["Seminar Hall", "Storeroom"],
  },
  {
    assetCode: "CM-301",
    name: "Canon DSLR",
    category: "Camera",
    tagId: "E20000301",
    homeZone: "Storeroom",
    allowedZones: ["Storeroom", "Seminar Hall"],
  },
  {
    assetCode: "LE-401",
    name: "Digital Oscilloscope",
    category: "Lab Equipment",
    tagId: "E20000401",
    homeZone: "Computer Lab",
    allowedZones: ["Computer Lab"],
  },
];
try {
  for (const reader of readers)
    await Reader.updateOne(
      { readerId: reader.readerId },
      { $setOnInsert: reader },
      { upsert: true },
    );
  for (const asset of assets) {
    await Asset.updateOne(
      { assetCode: asset.assetCode },
      { $setOnInsert: asset },
      { upsert: true },
    );
    const reader = readers.find((item) => item.zone === asset.homeZone);
    await ingestScan({
      eventId: `seed:${asset.assetCode}`,
      tagId: asset.tagId,
      readerId: reader.readerId,
      observedAt: new Date(),
      source: "simulator",
    });
  }
  console.log("Demo readers and assets are ready.");
} finally {
  await mongoose.disconnect();
}
