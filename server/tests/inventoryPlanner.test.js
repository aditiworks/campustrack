import { test } from "node:test";
import assert from "node:assert/strict";
import { planInventoryQuestion } from "../src/inventoryPlanner.js";

test("inventory plans are validated before use", async (t) => {
  const plan = { unsupportedDetail: "", action: "count", category: "Laptop", zone: "all" };
  const replies = [
    { ...plan, category: { $ne: "" } },
    { ...plan, zone: "Library" },
    plan, { coverage: "incomplete" },
    plan, { coverage: "complete" },
  ];
  t.mock.method(globalThis, "fetch", async () => ({
    ok: true, json: async () => ({ message: { content: JSON.stringify(replies.shift()) } }),
  }));
  for (let i = 0; i < 3; i++) {
    assert.deepEqual(await planInventoryQuestion("Total computers?", ["Library"]), { action: "clarify" });
  }
  assert.deepEqual(await planInventoryQuestion("Total computers?", ["Library"]), {
    action: "count", category: "Laptop", zone: null,
  });
  assert.equal(replies.length, 0);
});
