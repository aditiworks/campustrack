import "dotenv/config";
import mongoose from "mongoose";
import app from "./app.js";
import { checkAssetPolicies } from "./monitoring.js";

await mongoose.connect(
  process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/campustrack",
);
const port = Number(process.env.PORT || 5000);
const host = process.env.HOST || "127.0.0.1";
app.listen(port, host, () =>
  console.log(`CampusTrack API ready at http://${host}:${port}`),
);
setInterval(() => checkAssetPolicies().catch(console.error), 60000).unref();
