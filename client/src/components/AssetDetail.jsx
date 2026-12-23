import React, { useState } from "react";
import { X, MapPin } from "lucide-react";
import { post } from "../api.js";
import { fmtDate } from "../formatters.js";

export default function AssetDetail({
  asset,
  history,
  close,
  reload,
  setEditing,
}) {
  const [borrower, setBorrower] = useState("");
  const [dueAt, setDueAt] = useState("");
  const [error, setError] = useState("");
  async function checkout(event) {
    event.preventDefault();
    try {
      await post(`/assets/${asset._id}/checkout`, {
        borrower,
        dueAt: new Date(dueAt).toISOString(),
      });
      await reload();
    } catch (err) {
      setError(err.message);
    }
  }
  async function returnAsset() {
    try {
      await post(`/assets/${asset._id}/return`, {});
      await reload();
    } catch (err) {
      setError(err.message);
    }
  }
  return (
    <div className="overlay" onClick={close}>
      <section className="modal detail" onClick={(e) => e.stopPropagation()}>
        <div className="row">
          <span className="eyebrow">{asset.assetCode}</span>
          <button className="icon" onClick={close} aria-label="Close">
            <X />
          </button>
        </div>
        <h2>{asset.name}</h2>
        <p className="muted">
          {asset.category} · {asset.tagId}
        </p>
        <div className="detail-location">
          <MapPin size={20} />
          <div>
            <small>Last observed location</small>
            <strong>{asset.lastZone || "Unobserved"}</strong>
            <small>{fmtDate(asset.lastSeenAt)}</small>
          </div>
        </div>
        <div className="row">
          <h3>Asset information</h3>
          <button className="secondary" onClick={() => setEditing(asset)}>
            Edit details
          </button>
        </div>
        <p>Home zone: {asset.homeZone}</p>
        <p>
          Approved zones: {asset.allowedZones?.join(", ") || "All campus zones"}
        </p>
        <h3>Checkout</h3>
        {asset.checkout?.borrower ? (
          <div className="row">
            <div>
              {asset.checkout.borrower}
              <p className="muted">Due {fmtDate(asset.checkout.dueAt)}</p>
            </div>
            <button className="secondary" onClick={returnAsset}>
              Record return
            </button>
          </div>
        ) : (
          <form onSubmit={checkout}>
            <label>
              Borrower
              <input
                required
                value={borrower}
                onChange={(e) => setBorrower(e.target.value)}
                placeholder="Student or staff ID"
              />
            </label>
            <label>
              Return deadline
              <input
                required
                type="datetime-local"
                value={dueAt}
                onChange={(e) => setDueAt(e.target.value)}
              />
            </label>
            <button className="secondary">Check out asset</button>
          </form>
        )}
        {error && <p className="error">{error}</p>}
        <h3>Movement history</h3>
        <div className="timeline">
          {history.length ? (
            history.map((event) => (
              <div className="timeline-item" key={event._id}>
                <span className="dot" />
                <div>
                  <strong>{event.zone}</strong>
                  <small>
                    {fmtDate(event.observedAt)} · {event.source}
                  </small>
                </div>
              </div>
            ))
          ) : (
            <p className="muted">No RFID observations yet.</p>
          )}
        </div>
      </section>
    </div>
  );
}
