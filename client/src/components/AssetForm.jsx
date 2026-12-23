import React, { useState } from "react";
import { X } from "lucide-react";
import { api, post } from "../api.js";

const categories = ["Laptop", "Projector", "Camera", "Lab Equipment", "Other"];
const emptyForm = {
  assetCode: "",
  name: "",
  tagId: "",
  category: "Laptop",
  homeZone: "",
  allowedZones: [],
};

export default function AssetForm({ readers, asset, close, onSaved }) {
  const [form, setForm] = useState(
    asset
      ? { ...asset, allowedZones: asset.allowedZones || [] }
      : { ...emptyForm, homeZone: readers[0]?.zone || "" },
  );
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const update = (field, value) =>
    setForm((previous) => ({ ...previous, [field]: value }));
  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      if (asset)
        await api(`/assets/${asset._id}`, {
          method: "PATCH",
          body: JSON.stringify(form),
        });
      else await post("/assets", form);
      await onSaved();
      close();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <div className="overlay" onClick={close}>
      <section className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="row">
          <h2>{asset ? "Edit asset" : "Register asset"}</h2>
          <button className="icon" onClick={close} aria-label="Close">
            <X />
          </button>
        </div>
        <form onSubmit={submit}>
          <label>
            Asset name
            <input
              required
              value={form.name}
              onChange={(e) => update("name", e.target.value)}
              placeholder="Dell Latitude"
            />
          </label>
          <div className="form-grid">
            <label>
              Asset code
              <input
                required
                disabled={Boolean(asset)}
                value={form.assetCode}
                onChange={(e) => update("assetCode", e.target.value)}
                placeholder="LT-103"
              />
            </label>
            <label>
              RFID tag
              <input
                required
                disabled={Boolean(asset)}
                value={form.tagId}
                onChange={(e) => update("tagId", e.target.value)}
                placeholder="E20000103"
              />
            </label>
          </div>
          <div className="form-grid">
            <label>
              Category
              <select
                value={form.category}
                onChange={(e) => update("category", e.target.value)}
              >
                {categories.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label>
              Home zone
              <select
                required
                value={form.homeZone}
                onChange={(e) => update("homeZone", e.target.value)}
              >
                {readers.map((r) => (
                  <option key={r.readerId}>{r.zone}</option>
                ))}
              </select>
            </label>
          </div>
          <label>
            Approved zones <span className="muted">(optional)</span>
          </label>
          <div className="zone-options">
            {readers
              .filter((r) => !r.isExit)
              .map((r) => (
                <label className="checkbox" key={r.readerId}>
                  <input
                    type="checkbox"
                    checked={form.allowedZones.includes(r.zone)}
                    onChange={(e) =>
                      update(
                        "allowedZones",
                        e.target.checked
                          ? [...form.allowedZones, r.zone]
                          : form.allowedZones.filter((z) => z !== r.zone),
                      )
                    }
                  />
                  {r.zone}
                </label>
              ))}
          </div>
          {error && <p className="error">{error}</p>}
          <button className="primary full" disabled={saving}>
            {saving ? "Saving…" : "Save asset"}
          </button>
        </form>
      </section>
    </div>
  );
}
