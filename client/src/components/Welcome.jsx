import React, { useState } from "react";
import {
  ArrowDown, ArrowRight, ArrowUpRight, Box, Camera, Check, ChevronRight,
  Laptop, MapPin, Presentation, Radio, ScanLine, Tag,
} from "lucide-react";
import campus from "../assets/campus-map.png";
import { campusCheckpoints, walkwayBetween } from "../mapGeometry.js";
import "./Welcome.css";

const journeys = [
  { label: "Laptop", icon: Laptop, name: "HP ProBook", tag: "E20000102", from: "R-01", to: "R-02" },
  { label: "Camera", icon: Camera, name: "Canon DSLR", tag: "E20000301", from: "R-04", to: "R-03" },
  { label: "Projector", icon: Presentation, name: "Epson Projector", tag: "E20000201", from: "R-03", to: "R-04" },
];
const zones = {
  "R-01": "Computer Lab", "R-02": "Library", "R-03": "Seminar Hall", "R-04": "Storeroom",
};

const lessons = [
  [Tag, "Pair a tag", "Attach a radio-frequency identification (RFID) tag to the equipment. Register its unique ID alongside the asset name and the zones where it belongs."],
  [Radio, "Read the signal", "A reader sends out radio waves. A nearby passive tag uses that energy to send its ID back. In this demo, choosing a reader and submitting a scan simulates that exchange."],
  [ScanLine, "Record the visit", "CampusTrack matches the tag to an asset and stores the reader and time. The latest observation gives you a checkpoint. The line between checkpoints illustrates a possible route."],
  [Check, "Check the rules", "The monitoring agent compares the checkpoint with the asset’s allowed zones and checkout status. An unexpected scan can trigger an alert for staff to review."],
];

const cases = [
  ["IT & inventory", "Register laptops and search by name, asset code or RFID tag. Find equipment with no recorded scans before an inventory check.", "Assets", "assets"],
  ["Libraries & equipment loans", "Check a device out to a borrower, set a due date and record its return. Review overdue loans from the alerts page.", "Manage loans", "assets"],
  ["Labs & classrooms", "Follow a projector between the storeroom and seminar hall. Replay checkpoint history to see where staff last scanned it.", "Explore the map", "overview"],
  ["Security & exceptions", "Review unfamiliar tags, equipment outside approved zones and gate scans without an active checkout. Verify what happened before resolving an alert.", "Review alerts", "alerts"],
  ["Inventory questions", "Ask “How many computers do we have?” or “Where was LT-102 last seen?” The assistant looks up campus records and can use Ollama to interpret inventory questions.", "Ask the assistant", "ai-assistant"],
];

function JourneyMap({ asset }) {
  const path = walkwayBetween(asset.from, asset.to).map(([x,y]) => [x * 3, y * 2].join(",")).join(" ");
  return (
    <div className="tour-map" key={asset.name} aria-hidden="true">
      <img src={campus} alt="" />
      <svg viewBox="0 0 300 200">
        <polyline points={path} stroke="#21382d" strokeWidth="2.8" />
        <polyline points={path} stroke="#e2fe77" strokeWidth="1.5" pathLength="100" />
      </svg>
      {[asset.from, asset.to].map((id, index) => {
        const [left, top] = campusCheckpoints[id].path[0];
        return (
          <div key={id} className={index ? "tour-stop arrival" : "tour-stop"}
            style={{ left: left + "%", top: top + "%" }}>
            <span>{index ? <Radio size={16}/> : <MapPin size={15}/>} {zones[id]}</span>
          </div>
        );
      })}
    </div>
  );
}

export default function Welcome() {
  const [asset, setAsset] = useState(journeys[0]);
  const [step, setStep] = useState(0);
  const Icon = asset.icon;
  const [StepIcon, title, description] = lessons[step];
  return (
    <div className="welcome" id="welcome">
      <div className="tour-hero">
        <JourneyMap asset={asset}/>
        <header className="tour-bar">
          <a className="brand" href="#welcome"><span className="brand-icon"><Box/></span>campustrack.</a>
          <div>
            <a href="#rfid">How RFID works</a>
            <a href="#uses">Use cases</a>
          </div>
          <a href="#overview">Dashboard <ArrowUpRight size={17}/></a>
        </header>
        <div className="tour-copy">
          <span className="tour-kicker"><Radio size={18}/> Campus asset tracking</span>
          <h1>Campus assets,<br/><em>in sight.</em></h1>
          <p>Find equipment, follow handoffs and catch unusual movement with RFID checkpoints across campus.</p>
          <div className="tour-actions">
            <a className="tour-cta" href="#overview">Open dashboard <ArrowRight size={19}/></a>
            <a href="#rfid">How it works <ArrowDown size={16}/></a>
          </div>
        </div>
        <div className="tour-dock">
          <div className="tour-switch" role="group" aria-label="Choose an example journey">
            {journeys.map((item) => (
              <button key={item.name} aria-pressed={item === asset} onClick={() => setAsset(item)}>
                <item.icon size={17}/> {item.label}
              </button>
            ))}
          </div>
          <div className="tour-route" aria-live="polite">
            <small>Example journey · {asset.name}</small>
            <strong>{zones[asset.from]} <ArrowRight size={16}/> {zones[asset.to]}</strong>
          </div>
        </div>
      </div>
      <section id="rfid" className="tour-section">
        <div>
          <span className="tour-kicker">How RFID works</span>
          <h2>From tag to <em>map.</em></h2>
          <div className="tour-steps">
            {lessons.map(([Symbol, label], i) => (
              <button key={label} aria-pressed={step === i} aria-label={label} title={label} onClick={() => setStep(i)}>
                <Symbol size={22}/>
              </button>
            ))}
          </div>
          <div aria-live="polite"><h3>{title}</h3><p>{description}</p></div>
          {step < lessons.length - 1 ?
            <button className="tour-next" onClick={() => setStep(step + 1)}>Next · {lessons[step + 1][1]} <ChevronRight size={17}/></button> :
            <a className="tour-next" href="#rfid-simulator">Try the simulator <ArrowRight size={17}/></a>}
        </div>
        <div className="tour-stage">
          <div className="tour-ticket" key={asset.name + step}>
            <div><Icon size={32}/><span>Demo asset</span></div>
            <strong>{asset.name}</strong>
            <code>{asset.tag}</code>
            <div className="tour-code"/>
            <div><StepIcon size={21}/>{["Tag registered", "Signal received", zones[asset.to], "Approved zone"][step]}</div>
          </div>
        </div>
      </section>
      <section id="uses" className="tour-section">
        <div><span className="tour-kicker">Campus use cases</span><h2>One campus,<br/><em>many roles.</em></h2></div>
        <div>{cases.map(([name, copy, action, target], index) => (
          <details key={name} open={index === 0} name="use-case">
            <summary>{name}<ChevronRight size={21}/></summary>
            <p>{copy}</p>
            <a className="tour-next" href={"#" + target}>{action} <ArrowUpRight size={16}/></a>
          </details>
        ))}</div>
      </section>
      <footer><a href="#welcome">campustrack.</a><a href="#overview" className="tour-cta">Open dashboard <ArrowRight size={18}/></a></footer>
    </div>
  );
}
