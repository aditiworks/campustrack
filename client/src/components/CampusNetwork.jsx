import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  BookOpen,
  DoorOpen,
  Laptop,
  MapPin,
  Minus,
  Package,
  Pause,
  Play,
  Plus,
  Presentation,
  Radio,
  Warehouse,
} from "lucide-react";
import campusImage from "../assets/campus-map.png";
import { api } from "../api.js";
import { fmtDate } from "../formatters.js";
import {
  campusCheckpoints,
  countReaderObservations,
  groupCheckpointObservations,
  pointAlongPath,
  walkwayBetween,
} from "../mapGeometry.js";
import CampusTrail from "./CampusTrail.jsx";

const zoneIcons = {
  "Computer Lab": Laptop,
  Library: BookOpen,
  "Seminar Hall": Presentation,
  Storeroom: Warehouse,
  "Main Gate": DoorOpen,
};
const MAX_MAP_STOPS = 8;
const HOP_DURATION = 1800;

export default function CampusNetwork({
  readers,
  assets,
  scans,
  focus,
  onFocusHandled,
  onOpenZone,
}) {
  const [assetChoice, setAssetChoice] = useState(focus?.assetId || "latest");
  const [selectedReader, setSelectedReader] = useState(null);
  const [history, setHistory] = useState(null);
  const [playback, setPlayback] = useState(null);
  const [zoom, setZoom] = useState(1);
  const viewportRef = useRef(null);

  const latestAssetId = scans.find((scan) => scan.asset?._id)?.asset._id;
  const activeAsset =
    assets.find(
      (asset) =>
        asset._id === (assetChoice === "latest" ? latestAssetId : assetChoice),
    ) ||
    (assetChoice === "latest"
      ? assets.find((asset) => asset.lastSeenAt) || assets[0]
      : null);
  const activeId = activeAsset?._id;
  const recentEvents = useMemo(
    () => scans.filter((scan) => scan.asset?._id === activeId),
    [scans, activeId],
  );
  const signature = recentEvents.map((scan) => scan._id).join(",");

  useEffect(() => {
    if (!activeId) return;
    let cancelled = false;
    api(`/assets/${activeId}/history`)
      .then((events) => {
        if (!cancelled) setHistory({ assetId: activeId, signature, events });
      })
      .catch((error) => {
        if (!cancelled)
          setHistory({ assetId: activeId, signature, error: error.message });
      });
    return () => {
      cancelled = true;
    };
  }, [activeId, signature]);

  const historyMatches =
    history?.assetId === activeId && history?.signature === signature;
  const events =
    historyMatches && history.events ? history.events : recentEvents;
  const observations = useMemo(
    () => groupCheckpointObservations(events),
    [events],
  );
  const readsByReader = useMemo(() => countReaderObservations(observations), [observations]);
  const mapped = useMemo(
    () => observations.filter((stop) => campusCheckpoints[stop.readerId]),
    [observations],
  );
  const stops = useMemo(() => mapped.slice(-MAX_MAP_STOPS), [mapped]);
  const legs = useMemo(
    () =>
      stops
        .slice(1)
        .map((stop, index) =>
          walkwayBetween(stops[index].readerId, stop.readerId),
        ),
    [stops],
  );
  const routeKey = `${activeId}:${stops.map((stop) => stop.lastEventId).join(",")}`;
  const lastStep = Math.max(0, stops.length - 1);
  const progress = playback?.key === routeKey ? playback.progress : lastStep;
  const playing = playback?.key === routeKey && playback.playing;
  const checkpointIndex = Math.min(Math.floor(progress), lastStep);
  const checkpoint = stops[checkpointIndex];
  const betweenCheckpoints = progress < lastStep && progress % 1 > 0;
  const mapPoint = checkpoint
    ? progress < lastStep
      ? pointAlongPath(legs[checkpointIndex], progress - checkpointIndex)
      : campusCheckpoints[checkpoint.readerId].path[0]
    : null;

  // Replays are deliberately paced for demonstration, not the time gaps between RFID observations.
  useEffect(() => {
    if (!playing) return;
    let frame;
    let previousTime;
    function animate(now) {
      const elapsed =
        previousTime === undefined ? 0 : Math.min(now - previousTime, 100);
      previousTime = now;
      setPlayback((previous) => {
        if (!previous || previous.key !== routeKey || !previous.playing)
          return previous;
        const next = Math.min(
          previous.progress + elapsed / HOP_DURATION,
          lastStep,
        );
        return { key: routeKey, progress: next, playing: next < lastStep };
      });
      frame = requestAnimationFrame(animate);
    }
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [playing, routeKey, lastStep]);

  // A simulator scan can open this map and replay the newest recorded transition.
  useEffect(() => {
    if (!focus || focus.assetId !== activeId || !historyMatches) return;
    if (stops.at(-1)?.firstEventId === focus.eventId && lastStep > 0) {
      setPlayback({ key: routeKey, progress: lastStep - 1, playing: true });
    }
    onFocusHandled();
  }, [
    focus,
    activeId,
    historyMatches,
    lastStep,
    routeKey,
    stops,
    onFocusHandled,
  ]);

  function togglePlayback() {
    if (lastStep === 0) return;
    setPlayback({
      key: routeKey,
      progress: playing || progress < lastStep ? progress : 0,
      playing: !playing,
    });
  }

  function changeZoom(delta) {
    const next = Math.max(1, Math.min(2, zoom + delta));
    setZoom(next);
    if (next === 1 && viewportRef.current) viewportRef.current.scrollTo(0, 0);
  }

  const selected =
    readers.find((reader) => reader.readerId === selectedReader) ||
    readers.find((reader) => reader.zone === activeAsset?.lastZone) ||
    readers[0];
  const zoneAssets = assets.filter(
    (asset) => asset.lastZone === selected?.zone,
  );

  return (
    <section className="panel network-panel">
      <div className="panel-head">
        <div>
          <h2>Interactive campus map</h2>
          <p className="muted">RFID checkpoints and recorded asset movements</p>
        </div>
        <span className="network-label">
          <span className="status-dot" /> {readers.length} readers
        </span>
      </div>

      <div className="map-toolbar">
        <label className="map-asset-select">
          <span>Track asset</span>
          <select
            value={assetChoice}
            onChange={(event) => setAssetChoice(event.target.value)}
          >
            <option value="latest">Follow latest scan</option>
            {assets.map((asset) => (
              <option key={asset._id} value={asset._id}>
                {asset.assetCode} — {asset.name}
              </option>
            ))}
          </select>
        </label>
        <button
          className="secondary map-replay"
          disabled={lastStep === 0}
          onClick={togglePlayback}
        >
          {playing ? <Pause size={16} /> : <Play size={16} />}
          {playing
            ? "Pause replay"
            : progress < lastStep
              ? "Resume replay"
              : "Replay movement"}
        </button>
      </div>

      <div className="campus-map-frame">
        <div className="campus-map-viewport" ref={viewportRef}>
          <div
            className="campus-map-surface"
            style={{ width: `${zoom * 100}%` }}
            aria-label="Illustrative campus map with RFID reader checkpoints"
          >
            <img
              className="campus-map-image"
              src={campusImage}
              alt="Overhead illustration of four campus buildings, garden walkways, and the main entrance"
            />
            <CampusTrail legs={legs} />
            {readers
              .filter((reader) => campusCheckpoints[reader.readerId])
              .map((reader) => {
                const Icon = zoneIcons[reader.zone] || Radio;
                const count = assets.filter(
                  (asset) => asset.lastZone === reader.zone,
                ).length;
                const scanCount = readsByReader.get(reader.readerId) || 0;
                const [x, y] = campusCheckpoints[reader.readerId].path[0];
                return (
                  <button
                    className={`campus-pin ${selected?.readerId === reader.readerId ? "selected" : ""}`}
                    style={{ left: `${x}%`, top: `${y}%` }}
                    key={reader.readerId}
                    aria-label={`${reader.zone}, ${count} assets, RFID reader ${reader.readerId}, ${scanCount} recorded reads for the selected asset`}
                    aria-pressed={selected?.readerId === reader.readerId}
                    onClick={() => setSelectedReader(reader.readerId)}
                  >
                    <span className="campus-pin-label">
                      <Icon size={16} strokeWidth={1.8} />
                      <span className="pin-text">
                        <strong>{reader.zone}</strong>
                        <small>{reader.readerId}</small>
                      </span>
                      <span className="pin-count">{count}</span>
                    </span>
                    {scanCount > 1 && <span className="pin-scan-count">{scanCount} reads</span>}
                    <span className="pin-stem" />
                    <span className="pin-dot" />
                  </button>
                );
              })}
            {mapPoint && activeAsset && (
              <div
                className="campus-asset-marker"
                style={{ left: `${mapPoint[0]}%`, top: `${mapPoint[1]}%` }}
                aria-label={`${activeAsset.assetCode} replay position`}
              >
                <span className="asset-marker-icon">
                  <Package size={16} />
                </span>
                <span className="asset-marker-label">
                  {activeAsset.assetCode}
                </span>
              </div>
            )}
          </div>
        </div>
        <div className="map-zoom" aria-label="Map zoom controls">
          <button
            className="icon"
            aria-label="Zoom in"
            disabled={zoom === 2}
            onClick={() => changeZoom(0.25)}
          >
            <Plus size={17} />
          </button>
          <button
            className="icon"
            aria-label="Zoom out"
            disabled={zoom === 1}
            onClick={() => changeZoom(-0.25)}
          >
            <Minus size={17} />
          </button>
        </div>
        <div className="map-caption">Simulated campus</div>
      </div>

      <div className="map-legend">
        <span>
          <span className="legend-route" /> Recorded checkpoint trail
        </span>
        <span>
          <span className="legend-asset" /> Selected asset
        </span>
        <span>Read badges show selected asset history</span>
        <span className="muted">Path between reads is illustrative</span>
      </div>

      <div className="movement-summary">
        <div>
          <span className="muted">
            {betweenCheckpoints
              ? playing
                ? "Replaying movement"
                : "Replay paused"
              : progress < lastStep
                ? "Earlier observation"
                : "Last observed location"}
          </span>
          <strong>
            <MapPin size={15} />{" "}
            {betweenCheckpoints
              ? `${checkpoint.zone} → ${stops[checkpointIndex + 1]?.zone}`
              : progress < lastStep
                ? checkpoint?.zone
                : activeAsset?.lastZone || "Unobserved"}
          </strong>
        </div>
        {activeAsset && (
          <span className="movement-asset">
            {activeAsset.assetCode} · {activeAsset.name}
          </span>
        )}
      </div>
      {stops.length ? (
        <div
          className="checkpoint-timeline"
          aria-label="Recorded movement timeline"
        >
          {stops.map((stop, index) => (
            <button
              className={`checkpoint-stop ${checkpointIndex === index ? "current" : ""}`}
              key={stop.firstEventId}
              aria-current={checkpointIndex === index ? "step" : undefined}
              onClick={() =>
                setPlayback({ key: routeKey, progress: index, playing: false })
              }
            >
              <span className="stop-num">{index + 1}</span>
              <span>
                <strong>{stop.zone}</strong>
                <small>{fmtDate(stop.observedAt)}{stop.scanCount > 1 ? ` · ${stop.scanCount} reads` : ""}</small>
              </span>
            </button>
          ))}
        </div>
      ) : (
        <p className="muted map-empty">
          No mapped RFID observations for this asset yet.
        </p>
      )}
      {mapped.length > MAX_MAP_STOPS && (
        <p className="muted map-note">
          Showing the latest {MAX_MAP_STOPS} of {mapped.length} mapped
          checkpoints.
        </p>
      )}
      {observations.length > mapped.length && (
        <p className="muted map-note">
          {observations.length - mapped.length} recorded checkpoints are outside
          this campus illustration.
        </p>
      )}
      {historyMatches && history.error && (
        <p className="muted map-note">
          Showing recent scans. Full movement history could not be loaded.
        </p>
      )}

      {selected && (
        <div className="network-detail">
          <div>
            <strong>{selected.zone}</strong>
            <span className="muted">
              {zoneAssets.length} {zoneAssets.length === 1 ? "asset" : "assets"}{" "}
              last seen here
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
