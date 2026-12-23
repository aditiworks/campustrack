import React, { useState } from "react";
import { ArrowLeft, ArrowRight, Radio } from "lucide-react";
import { fmtDate } from "../formatters.js";
import "./ScanReceiver.css";

export default function ScanReceiver({ scans }) {
  const recent = scans.slice(0, 5);
  const [selectedId, setSelectedId] = useState(null);
  const index = Math.max(0, recent.findIndex((scan) => scan._id === selectedId));
  const scan = recent[index];

  return (
    <section className="receiver" aria-label="Recent RFID observations">
      <div className="receiver-art" aria-hidden="true"><Radio size={30} /></div>
      <div className="receiver-label">RFID receiver</div>
      <div key={scan?._id} className="receiver-reading" aria-live="polite">
        <strong>{scan ? scan.zone : "Waiting for a scan"}</strong>
        <p>{scan ? scan.asset?.name || scan.tagId : "Simulate a scan to see its checkpoint here."}</p>
        {scan && <time dateTime={scan.observedAt}>{fmtDate(scan.observedAt)}</time>}
      </div>
      {scan && <div className="receiver-controls">
        <span>{index === 0 ? "Latest scan" : "Earlier scan"} · {index + 1}/{recent.length}</span>
        <button aria-label="Newer scan" disabled={index === 0} onClick={() => setSelectedId(index === 1 ? null : recent[index - 1]._id)}><ArrowLeft size={16} /></button>
        <button aria-label="Older scan" disabled={index === recent.length - 1} onClick={() => setSelectedId(recent[index + 1]._id)}><ArrowRight size={16} /></button>
      </div>}
    </section>
  );
}
