import React, { useState } from "react";
import {
  ArrowUpRight,
  BookOpen,
  DoorOpen,
  Laptop,
  Presentation,
  Radio,
  Warehouse,
} from "lucide-react";

const zoneIcons = {
  "Computer Lab": Laptop,
  Library: BookOpen,
  "Seminar Hall": Presentation,
  Storeroom: Warehouse,
  "Main Gate": DoorOpen,
};

export default function CampusNetwork({ readers, assets, onOpenZone }) {
  const [selectedReader, setSelectedReader] = useState(null);
  const selected =
    readers.find((reader) => reader.readerId === selectedReader) || readers[0];
  const zoneAssets = assets.filter(
    (asset) => asset.lastZone === selected?.zone,
  );

  return (
    <section className="panel network-panel">
      <div className="panel-head">
        <div>
          <h2>Campus network</h2>
          <p className="muted">Assets by last observed location</p>
        </div>
        <span className="network-label">
          <span className="status-dot" /> {readers.length} readers
        </span>
      </div>
      <div
        className="network-map"
        aria-label="Simulated campus reader schematic"
      >
        {readers.map((reader) => {
          const Icon = zoneIcons[reader.zone] || Radio;
          const count = assets.filter(
            (asset) => asset.lastZone === reader.zone,
          ).length;
          return (
            <button
              className={`network-node ${selected?.readerId === reader.readerId ? "selected" : ""}`}
              key={reader.readerId}
              aria-pressed={selected?.readerId === reader.readerId}
              onClick={() => setSelectedReader(reader.readerId)}
            >
              <div className="node-top">
                <Icon size={19} strokeWidth={1.7} />
                <span>{count}</span>
              </div>
              <strong>{reader.zone}</strong>
              <small>{reader.readerId}</small>
            </button>
          );
        })}
      </div>
      {selected && (
        <div className="network-detail">
          <div>
            <strong>{selected.zone}</strong>
            <span className="muted">
              {zoneAssets.length} {zoneAssets.length === 1 ? "asset" : "assets"}{" "}
              observed here
            </span>
          </div>
          <button
            className="text-button"
            onClick={() => onOpenZone(selected.zone)}
          >
            View assets <ArrowUpRight size={15} />
          </button>
        </div>
      )}
    </section>
  );
}
