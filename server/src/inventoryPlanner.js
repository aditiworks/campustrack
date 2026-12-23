import { Asset } from "./models.js";

const categories = Asset.schema.path("category").enumValues;
const categoryDescriptions = {
  Laptop: "portable personal computers",
  Camera: "devices for taking photographs",
  Projector: "devices that project images onto a screen",
  "Lab Equipment": "instruments used for laboratory work",
};
const actions = ["count", "list", "other", "clarify"];

async function askModel(schema, messages) {
  try {
    const response = await fetch(
      `${process.env.OLLAMA_URL || "http://127.0.0.1:11434"}/api/chat`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(30000),
        body: JSON.stringify({
          model: process.env.OLLAMA_MODEL, stream: false, format: schema,
          options: { temperature: 0, seed: 42, num_predict: 100 },
          messages,
        }),
      },
    );
    if (!response.ok) return null;
    return (await response.json()).message?.content;
  } catch {
    return null;
  }
}

export async function planInventoryQuestion(question, zones) {
  const selectableCategories = categories.filter((name) => name !== "Other" || /\bother\b/i.test(question));
  const mentionedZones = zones.filter((zone) => question.toLowerCase().includes(zone.toLowerCase()));
  const schema = {
    type: "object",
    properties: {
      unsupportedDetail: { type: "string" },
      action: { type: "string", enum: actions },
      category: { type: "string", enum: ["all", ...selectableCategories] },
      zone: { type: "string", enum: ["all", ...mentionedZones] },
    },
    required: ["unsupportedDetail", "action", "category", "zone"],
    additionalProperties: false,
  };
  const messages = [
    { role: "system", content: [
      "First extract any user-requested property that the database cannot filter (example: red, broken, expensive, purchased yesterday) into unsupportedDetail. Use an empty string when every requested filter is supported. Then select one read-only inventory operation for the user's question. Do not answer the question.",
      "count gives the quantity of registered equipment. list shows matching equipment. Use other for explanations, specific asset details, loans, alerts, movement, edits or unrelated topics.",
      "The only supported filters are one equipment category and one last-observed campus zone. Use clarify if the requested inventory filter cannot be represented. Color, purchase price and hardware specifications are unsupported filters. Never silently drop a filter or choose Other for an unknown type.",
      "Campus computers and portable PCs are catalogued as Laptop. A zone name is not an equipment type.",
      "Generic gear, items, and equipment mean all categories. Other is only for the explicitly named Other category. Never infer a location from a category. Set category and zone to all unless the user asks to filter on them. For other and clarify set both to all.",
      `Available categories: ${selectableCategories.join(", ")}. Available zones: ${mentionedZones.join(", ") || "none mentioned"}.`,
      'Example: "How many blue cameras?" -> {"unsupportedDetail":"blue","action":"clarify","category":"all","zone":"all"}',
      'Example: "What equipment is at the Library?" -> {"unsupportedDetail":"","action":"list","category":"all","zone":"Library"}',
      'Example: "Show every piece of gear" -> {"unsupportedDetail":"","action":"list","category":"all","zone":"all"}',
    ].join("\n") },
    { role: "user", content: question },
  ];
  const content = await askModel(schema, messages);
  if (!content) return null;
  let plan;
  try {
    plan = JSON.parse(content);
  } catch {
    return { action: "clarify" };
  }
  if (!plan || plan.unsupportedDetail !== "" || !actions.includes(plan.action) ||
      !schema.properties.category.enum.includes(plan.category) ||
      !schema.properties.zone.enum.includes(plan.zone) ||
      Object.keys(plan).some((key) => !Object.hasOwn(schema.properties, key))) {
    return { action: "clarify" };
  }
  if (plan.action === "count" || plan.action === "list") {
    const subject = plan.category === "all" ? "campus assets" : `campus assets classified as ${plan.category}`;
    const definition = categoryDescriptions[plan.category];
    const description = definition ? `${subject} (${definition})` : subject;
    const location = plan.zone === "all" ? "" : ` last observed in ${plan.zone}`;
    const interpretation = {
      selection: description + location,
      result: plan.action === "count" ? "total number registered" : "matching names, IDs and last observed locations",
    };
    const verdict = await askModel({
      type: "object",
      properties: { coverage: { type: "string", enum: ["incomplete", "complete"] } },
      required: ["coverage"], additionalProperties: false,
    }, [
      { role: "system", content: "Check for missing filters. Start with complete. A category includes every registered item of that type. A list includes each matching location and resolves ambiguous references by showing all candidates. Return incomplete only if the selection is wrong or a separate requirement is missing, such as a specific color, price, brand, condition or location. Example: asking for green cameras and selecting every camera is incomplete." },
      { role: "user", content: JSON.stringify({ question, interpretation }) },
    ]);
    try {
      if (JSON.parse(verdict)?.coverage !== "complete") return { action: "clarify" };
    } catch {
      return { action: "clarify" };
    }
  }
  return {
    action: plan.action,
    category: plan.category === "all" ? null : plan.category,
    zone: plan.zone === "all" ? null : plan.zone,
  };
}

export async function runInventoryPlan(plan) {
  if (plan.action === "clarify") {
    return "I can filter inventory by equipment category and last-observed campus zone. Could you restate the query using those fields?";
  }
  const filter = {};
  if (plan.category) filter.category = plan.category;
  if (plan.zone) filter.lastZone = plan.zone;
  const scope = [
    plan.category ? `Registered assets in the ${plan.category} category` : "Registered assets",
    plan.zone && `last observed in ${plan.zone}`,
  ].filter(Boolean).join(" ");
  if (plan.action === "count") return `${scope}: ${await Asset.countDocuments(filter)}.`;
  const rows = await Asset.find(filter).sort({ assetCode: 1 }).limit(26).select("assetCode name lastZone").lean();
  if (!rows.length) return `${scope}: 0.`;
  const lines = rows.slice(0, 25).map((asset) =>
    `- ${asset.assetCode} — ${asset.name} (${asset.lastZone || "no recorded checkpoint"})`);
  const heading = rows.length > 25 ? scope : `${scope}: ${rows.length}`;
  return [heading, ...lines, ...(rows.length > 25 ? ["Showing the first 25 matches."] : [])].join("\n");
}
