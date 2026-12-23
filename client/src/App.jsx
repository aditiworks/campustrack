import React, { useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Box,
  CheckCircle2,
  ChevronRight,
  Cpu,
  Laptop,
  Camera,
  Presentation,
  FlaskConical,
  MapPin,
  Package,
  Plus,
  Radio,
  Search,
  Send,
  Sparkles,
} from "lucide-react";

import { api, post } from "./api.js";
import { fmtDate } from "./formatters.js";
import AssetForm from "./components/AssetForm.jsx";
import AssetDetail from "./components/AssetDetail.jsx";
import Welcome from "./components/Welcome.jsx";
import ScanReceiver from "./components/ScanReceiver.jsx";
import CampusNetwork from "./components/CampusNetwork.jsx";

const links = [
  "Overview",
  "Assets",
  "RFID simulator",
  "Alerts",
  "AI assistant",
];
const categoryIcons = {
  Laptop,
  Projector: Presentation,
  Camera,
  "Lab Equipment": FlaskConical,
};
export default function App() {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    function navigate() {
      setHash(window.location.hash);
    }
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);
  const entry = links.find((label) => "#" + label.toLowerCase().replaceAll(" ", "-") === hash);
  useEffect(() => {
    if (entry) window.scrollTo(0, 0);
    else document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [entry, hash]);
  return entry ? <Workspace key={entry} initialPage={entry} /> : <Welcome />;
}

function Workspace({ initialPage }) {
  const [page, setPage] = useState(initialPage);
  const [data, setData] = useState({
    assets: [],
    readers: [],
    scans: [],
    alerts: [],
  });
  const [loading, setLoading] = useState(true);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState(null);
  const [adding, setAdding] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [history, setHistory] = useState([]);
  const [tagId, setTagId] = useState("");
  const [readerId, setReaderId] = useState("");
  const [scanResult, setScanResult] = useState(null);
  const [mapFocus, setMapFocus] = useState(null);
  const [busy, setBusy] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState([]);
  const openAlerts = data.alerts.filter((a) => a.status === "open");
  const selected = data.assets.find((a) => a._id === selectedId);
  async function refresh() {
    try {
      const [assets, readers, scans, alerts] = await Promise.all(
        ["/assets", "/readers", "/scans", "/alerts"].map((path) => api(path)),
      );
      setData({ assets, readers, scans, alerts });
      setConnected(true);
      setError("");
    } catch (err) {
      setConnected(false);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, 15000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (selectedId)
      api(`/assets/${selectedId}/history`)
        .then(setHistory)
        .catch((err) => setError(err.message));
    else setHistory([]);
  }, [selectedId, data.scans[0]?._id]);
  async function simulate(event) {
    event.preventDefault();
    setBusy(true);
    setScanResult(null);
    setError("");
    try {
      setScanResult(
        await post("/scans", {
          tagId,
          readerId,
          source: "simulator",
          eventId: crypto.randomUUID(),
        }),
      );
      await refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  async function resolve(id) {
    try {
      await api(`/alerts/${id}/resolve`, { method: "PATCH" });
      await refresh();
    } catch (err) {
      setError(err.message);
    }
  }
  async function ask(question) {
    if (!question.trim() || busy) return;
    setMessages((previous) => [...previous, { role: "user", text: question }]);
    setInput("");
    setBusy(true);
    try {
      const result = await post("/assistant", { question });
      setMessages((previous) => [
        ...previous,
        { role: "agent", text: result.answer, mode: result.mode },
      ]);
    } catch (err) {
      setMessages((previous) => [
        ...previous,
        { role: "agent", text: err.message },
      ]);
    } finally {
      setBusy(false);
    }
  }
  const filtered = data.assets.filter((asset) =>
    [
      asset.name,
      asset.assetCode,
      asset.category,
      asset.tagId,
      asset.lastZone,
    ].some((value) => value?.toLowerCase().includes(search.toLowerCase())),
  );
  const statCards = [
    ["Total assets", data.assets.length, Package, "registered inventory"],
    [
      "Tracked assets",
      data.assets.filter((a) => a.lastSeenAt).length,
      Radio,
      "with RFID observations",
    ],
    ["Active alerts", openAlerts.length, AlertTriangle, "requiring review"],
    ["Campus zones", data.readers.length, MapPin, "configured checkpoints"],
  ];
  function movements() {
    return (
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Asset</th>
              <th>Location</th>
              <th>Time</th>
              <th>Source</th>
            </tr>
          </thead>
          <tbody>
            {data.scans.slice(0, 8).map((scan) => (
              <tr key={scan._id}>
                <td>
                  <strong>{scan.asset?.name || "Unknown tag"}</strong>
                  <small>{scan.asset?.assetCode || scan.tagId}</small>
                </td>
                <td>
                  <MapPin size={14} /> {scan.zone}
                </td>
                <td>{fmtDate(scan.observedAt)}</td>
                <td>
                  <span className="pill">{scan.source}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!data.scans.length && <p className="empty">No movement events yet.</p>}
      </div>
    );
  }
  function alertsList(list) {
    return list.length ? (
      list.map((alert) => (
        <article className="alert-card" key={alert._id}>
          <div className={`alert-icon ${alert.severity}`}>
            <AlertTriangle size={20} />
          </div>
          <div>
            <div className="row compact">
              <strong>{alert.title}</strong>
              <span className={`pill ${alert.severity}`}>{alert.severity}</span>
            </div>
            <p>{alert.detail}</p>
            <small>{alert.recommendation}</small>
            <small>{fmtDate(alert.createdAt)}</small>
          </div>
          {alert.status === "open" ? (
            <button className="secondary" onClick={() => resolve(alert._id)}>
              Resolve
            </button>
          ) : (
            <span className="pill success">Resolved</span>
          )}
        </article>
      ))
    ) : (
      <div className="empty">
        <CheckCircle2 size={30} />
        <p>You're all caught up. No alerts to review.</p>
      </div>
    );
  }
  return (
    <div className="app">
      <header className="site-header">
        <div className="header-inner">
          <button
            className="brand"
            onClick={() => {
              window.location.hash = "welcome";
            }}
            aria-label="CampusTrack home"
          >
            <div className="brand-icon">
              <Box size={23} strokeWidth={2.2} />
            </div>
            <span>
              campus<span className="brand-accent">track</span>
              <span className="brand-period">.</span>
            </span>
          </button>
          <nav aria-label="Main navigation">
            {links.map((label) => (
              <button
                key={label}
                className={page === label ? "nav active" : "nav"}
                aria-label={label}
                aria-current={page === label ? "page" : undefined}
                onClick={() => {
                  setPage(label);
                  setError("");
                  if (label === "Assets") setSearch("");
                }}
              >
                <span className="nav-label">{label}</span>
                <span className="nav-label-compact">
                  {label === "RFID simulator"
                    ? "Scan"
                    : label === "AI assistant"
                      ? "Assistant"
                      : label}
                </span>
                {label === "Alerts" && openAlerts.length > 0 && (
                  <b className="badge">{openAlerts.length}</b>
                )}
              </button>
            ))}
          </nav>
          <div className="header-status">
            <span className={`system ${connected ? "" : "unavailable"}`}>
              <span className="status-dot" />
              {loading ? "Connecting" : connected ? "Live" : "Offline"}
            </span>
            <span className="header-divider" />
            <a className="intro-link" href="#welcome">
              Introduction <ArrowUpRight size={15} aria-hidden="true" />
            </a>
          </div>
        </div>
      </header>
      <main>
        <div className="content">
          {error && (
            <div className="error banner">
              {error}{" "}
              <button className="icon" onClick={refresh}>
                Retry
              </button>
            </div>
          )}
          {loading ? (
            <div className="empty">Connecting to campus database…</div>
          ) : (
            <>
              {page === "Overview" && (
                <>
                  <div className="overview-intro">
                    <div>
                      <p className="eyebrow">
                        {new Date().toLocaleDateString(undefined, {
                          weekday: "long",
                          month: "long",
                          day: "numeric",
                        })}
                      </p>
                      <h1>Asset overview</h1>
                      <p className="muted">
                        Last-known locations from campus RFID checkpoints.
                      </p>
                    <div className="heading-actions">
                      <button
                        className="secondary"
                        onClick={() => setPage("RFID simulator")}
                      >
                        <Radio size={16} /> Simulate scan
                      </button>
                      <button
                        className="primary"
                        onClick={() => setAdding(true)}
                      >
                        <Plus size={18} /> Register asset
                      </button>
                    </div>
                  </div>
                    <ScanReceiver scans={data.scans} />
                  </div>
                  <div className="stats">
                    {statCards.map(([label, count, Icon, desc]) => (
                      <article
                        className={`stat ${label === "Active alerts" && count > 0 ? "attention" : ""}`}
                        key={label}
                      >
                        <div className="row">
                          <span>{label}</span>
                          <Icon size={19} strokeWidth={1.7} />
                        </div>
                        <strong>{count}</strong>
                        <small>{desc}</small>
                      </article>
                    ))}
                  </div>
                  <div className="dashboard-grid overview-grid">
                    <CampusNetwork
                      readers={data.readers}
                      assets={data.assets}
                      scans={data.scans}
                      focus={mapFocus}
                      onFocusHandled={() => setMapFocus(null)}
                      onOpenZone={(zone) => {
                        setSearch(zone);
                        setPage("Assets");
                      }}
                    />
                    <section className="panel insights-panel">
                      <div className="panel-head">
                        <div>
                          <h2>Needs attention</h2>
                          <p className="muted">
                            Generated by the monitoring agent
                          </p>
                        </div>
                        <span className="notification-count">
                          {openAlerts.length}
                        </span>
                      </div>
                      {alertsList(openAlerts.slice(0, 3))}
                      <div className="insight-footer">
                        <button
                          className="agent-action"
                          disabled={busy}
                          onClick={() => {
                            setPage("AI assistant");
                            ask(
                              openAlerts[0]?.asset?.assetCode
                                ? `Why was ${openAlerts[0].asset.assetCode} flagged?`
                                : "Summarize campus monitoring alerts.",
                            );
                          }}
                        >
                          <Sparkles size={19} />
                          <span>
                            <strong>Ask Campus AI</strong>
                            <small>Understand monitoring alerts</small>
                          </span>
                          <ArrowUpRight size={16} />
                        </button>
                        <button
                          className="text-button"
                          onClick={() => setPage("Alerts")}
                        >
                          View all alerts <ArrowUpRight size={15} />
                        </button>
                      </div>
                    </section>
                  </div>
                  <section className="panel activity-panel">
                    <div className="panel-head">
                      <div>
                        <h2>Recent RFID activity</h2>
                        <p className="muted">
                          Latest observations from campus readers
                        </p>
                      </div>
                      <span className="muted activity-count">
                        {data.scans.length} recent events
                      </span>
                    </div>
                    {movements()}
                  </section>
                </>
              )}
              {page === "Assets" && (
                <>
                  <div className="page-heading">
                    <div>
                      <h1>Assets</h1>
                      <p className="muted">
                        Manage RFID-tagged campus equipment.
                      </p>
                    </div>
                    <button className="primary" onClick={() => setAdding(true)}>
                      <Plus size={17} /> Register asset
                    </button>
                  </div>
                  <section className="panel">
                    <div className="panel-head">
                      <h2>
                        Asset inventory{" "}
                        <span className="muted">({data.assets.length})</span>
                      </h2>
                      <div className="search">
                        <Search size={17} />
                        <input
                          placeholder="Search assets"
                          value={search}
                          onChange={(e) => setSearch(e.target.value)}
                        />
                      </div>
                    </div>
                    <div className="table-wrap">
                      <table>
                        <thead>
                          <tr>
                            <th>Asset</th>
                            <th>RFID tag</th>
                            <th>Last known zone</th>
                            <th>Status</th>
                            <th></th>
                          </tr>
                        </thead>
                        <tbody>
                          {filtered.map((asset) => {
                            const AssetIcon =
                              categoryIcons[asset.category] || Package;
                            return (
                              <tr key={asset._id}>
                                <td>
                                  <div className="asset-cell">
                                    <span className="asset-glyph">
                                      <AssetIcon size={21} strokeWidth={1.7} />
                                    </span>
                                    <div>
                                      <strong>{asset.name}</strong>
                                      <small>
                                        {asset.assetCode} · {asset.category}
                                      </small>
                                    </div>
                                  </div>
                                </td>
                                <td className="mono">{asset.tagId}</td>
                                <td>{asset.lastZone || "Unobserved"}</td>
                                <td>
                                  <span
                                    className={`pill ${asset.checkout?.borrower ? "medium" : "success"}`}
                                  >
                                    {asset.checkout?.borrower
                                      ? "On loan"
                                      : "Available"}
                                  </span>
                                </td>
                                <td>
                                  <button
                                    className="secondary"
                                    onClick={() => setSelectedId(asset._id)}
                                  >
                                    Details <ChevronRight size={15} />
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                      {!filtered.length && (
                        <p className="empty">No matching assets.</p>
                      )}
                    </div>
                  </section>
                </>
              )}
              {page === "RFID simulator" && (
                <>
                  <div className="page-heading">
                    <div>
                      <h1>RFID simulator</h1>
                      <p className="muted">
                        Generate a reader event to test campus asset movement.
                      </p>
                    </div>
                    <span className="pill medium">
                      <Radio size={15} /> Simulated hardware
                    </span>
                  </div>
                  <div className="dashboard-grid">
                    <section className="panel">
                      <div className="panel-head">
                        <h2>Generate scan</h2>
                        <Radio size={24} />
                      </div>
                      <form onSubmit={simulate}>
                        <label>
                          Registered asset
                          <select
                            value={
                              data.assets.some((a) => a.tagId === tagId)
                                ? tagId
                                : ""
                            }
                            onChange={(e) => setTagId(e.target.value)}
                          >
                            <option value="">
                              Choose asset or enter tag manually
                            </option>
                            {data.assets.map((a) => (
                              <option key={a._id} value={a.tagId}>
                                {a.assetCode} — {a.name}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label>
                          RFID tag ID
                          <input
                            required
                            value={tagId}
                            onChange={(e) => setTagId(e.target.value)}
                            placeholder="E20000102"
                          />
                        </label>
                        <label>
                          Campus reader
                          <select
                            required
                            value={readerId}
                            onChange={(e) => setReaderId(e.target.value)}
                          >
                            <option value="">Choose checkpoint</option>
                            {data.readers.map((r) => (
                              <option key={r._id} value={r.readerId}>
                                {r.zone} ({r.readerId})
                              </option>
                            ))}
                          </select>
                        </label>
                        <button className="primary full" disabled={busy}>
                          <Radio size={19} />
                          {busy ? "Transmitting…" : "Send RFID event"}
                        </button>
                      </form>
                    </section>
                    <section className="panel">
                      <div className="panel-head">
                        <h2>Scan result</h2>
                        <Activity size={21} />
                      </div>
                      {scanResult ? (
                        <>
                          <div className="scan-success">
                            <CheckCircle2 size={30} />
                            <div>
                              <h3>Event recorded</h3>
                              <p>
                                {scanResult.asset?.name || "Unknown asset"} ·{" "}
                                {scanResult.event.zone}
                              </p>
                            </div>
                          </div>
                          <p className="muted">
                            {fmtDate(scanResult.event.observedAt)}
                          </p>
                          <h3>Monitoring decision</h3>
                          {scanResult.alerts.length ? (
                            scanResult.alerts.map((a) => (
                              <div className="scan-warning" key={a._id}>
                                <AlertTriangle size={18} />
                                <div>
                                  <strong>{a.title}</strong>
                                  <p>{a.detail}</p>
                                </div>
                              </div>
                            ))
                          ) : (
                            <p className="scan-success">
                              <CheckCircle2 size={20} /> No policy violations
                              detected.
                            </p>
                          )}
                          {scanResult.asset && (
                            <button
                              className="secondary"
                              onClick={() => {
                                setMapFocus({
                                  assetId: scanResult.asset._id,
                                  eventId: scanResult.event._id,
                                });
                                setPage("Overview");
                                window.scrollTo({ top: 0, behavior: "smooth" });
                              }}
                            >
                              <MapPin size={16} /> View movement on map{" "}
                              <ArrowUpRight size={14} />
                            </button>
                          )}
                        </>
                      ) : (
                        <div className="empty">
                          <Radio size={35} />
                          <p>
                            Send a scan to see the result and any alerts
                            generated.
                          </p>
                        </div>
                      )}
                    </section>
                  </div>
                  <section className="panel">
                    <div className="panel-head">
                      <h2>Recent RFID activity</h2>
                    </div>
                    {movements()}
                  </section>
                </>
              )}
              {page === "Alerts" && (
                <>
                  <div className="page-heading">
                    <div>
                      <h1>Agent alerts</h1>
                      <p className="muted">
                        Review and resolve campus asset incidents.
                      </p>
                    </div>
                    <span className="pill high">{openAlerts.length} open</span>
                  </div>
                  <section className="panel">
                    <div className="panel-head">
                      <h2>Alert history</h2>
                    </div>
                    {alertsList(data.alerts)}
                  </section>
                </>
              )}
              {page === "AI assistant" && (
                <>
                  <div className="page-heading">
                    <div>
                      <h1>Campus AI assistant</h1>
                      <p className="muted">
                        Ask about your assets, locations and monitoring alerts.
                      </p>
                    </div>
                    <span className="pill">
                      <Cpu size={16} /> Campus records
                    </span>
                  </div>
                  <section className="panel chat">
                    <div className="chat-messages">
                      {messages.length ? (
                        messages.map((message, i) => (
                          <div key={i} className={`message ${message.role}`}>
                            <span className="message-person">
                              {message.role === "user" ? (
                                "You"
                              ) : (
                                <>
                                  <Sparkles size={15} /> Campus AI
                                </>
                              )}
                            </span>
                            <p>{message.text}</p>
                            {message.mode && (
                              <small>
                                {message.mode === "ollama"
                                  ? "Local language model"
                                  : message.mode === "ollama-query"
                                    ? "Ollama · inventory query"
                                    : "Local records assistant"}
                              </small>
                            )}
                          </div>
                        ))
                      ) : (
                        <div className="chat-intro">
                          <div className="agent-icon">
                            <Sparkles size={32} />
                          </div>
                          <h2>What would you like to know?</h2>
                          <p className="muted">
                            Search your campus inventory using everyday
                            language.
                          </p>
                          <div className="prompts">
                            {[
                              "Where is LT-102?",
                              "Show open alerts",
                              "Which assets are overdue?",
                            ].map((q) => (
                              <button
                                className="secondary"
                                key={q}
                                onClick={() => ask(q)}
                              >
                                {q} <ArrowUpRight size={15} />
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                      {busy && (
                        <p className="muted">Checking campus records…</p>
                      )}
                    </div>
                    <form
                      className="chat-form"
                      onSubmit={(e) => {
                        e.preventDefault();
                        ask(input);
                      }}
                    >
                      <input
                        maxLength={500}
                        placeholder="Ask about an asset…"
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                      />
                      <button
                        className="primary"
                        disabled={busy || !input.trim()}
                        aria-label="Send question"
                      >
                        <Send size={19} />
                      </button>
                    </form>
                  </section>
                </>
              )}
            </>
          )}
        </div>
      </main>
      {selected && !editing && (
        <AssetDetail
          asset={selected}
          history={history}
          close={() => setSelectedId(null)}
          reload={refresh}
          setEditing={setEditing}
        />
      )}
      {(adding || editing) && (
        <AssetForm
          asset={editing}
          readers={data.readers}
          close={() => {
            setAdding(false);
            setEditing(null);
          }}
          onSaved={refresh}
        />
      )}
    </div>
  );
}
