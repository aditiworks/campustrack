# CampusTrack AI

CampusTrack AI is a MERN application for managing college equipment using simulated RFID observations and an automated monitoring agent. Campus administrators can find equipment such as laptops and projectors, review movement history, detect unexpected movement and manage asset loans.

## Features

- Register and edit assets, with unique asset codes and RFID tags.
- Simulate RFID scans at five campus checkpoints.
- Store each observation in MongoDB and display the asset’s last observed location.
- Explore the interactive campus reader schematic and filter assets by checkpoint.
- Detect unknown tags, restricted zones, unapproved exit-area observations, overdue loans and assets without a recent RFID observation.
- Acknowledge and resolve monitoring alerts.
- Check equipment out to a borrower and record its return.
- Ask the assistant questions about campus assets, alerts and overdue returns. An optional Ollama model explains retrieved records in natural language.

## Stack

React and Vite, Node.js and Express, MongoDB and Mongoose, Lucide icons, optional Ollama, Node test runner and Supertest.

## Architecture

```mermaid
flowchart LR
  A[React dashboard and RFID simulator] -->|HTTP JSON| B[Express API]
  B --> C[RFID ingestion service]
  C --> D[(MongoDB)]
  C --> E[Monitoring rules]
  E --> D
  B --> F[Read-only assistant]
  F --> D
  F -. Optional .-> G[Ollama local model]
```

The browser sends RFID events to `POST /api/scans`. Express validates each event and derives its zone from the registered reader. The ingestion service persists the observation, updates the asset's last-known location when the timestamp is newer, and evaluates the relevant monitoring rules. Unique event IDs protect against repeat submissions. Alerts are stored separately from the events and can be resolved by a user.

The assistant queries the asset, alert and scan collections. When Ollama is configured, the model receives this bounded context and produces a natural-language answer. Otherwise the local records assistant handles common location, inventory, alert and loan questions. The monitoring agent is deterministic and runs on scan ingestion and periodically for overdue checkouts and stale inventory observations (seven days).

## Project structure

```text
client/src/App.jsx        Dashboard and user workflows
client/src/components/   Asset dialogs and interactive campus reader schematic
client/src/api.js         Shared HTTP API client
server/src/app.js         Express endpoints and error handling
server/src/models.js      Mongoose schemas
server/src/scans.js       RFID event processing
server/src/monitoring.js  Monitoring rules and alert persistence
server/src/assistant.js   Data retrieval and optional local LLM
server/src/seed.js        Demo inventory and reader configuration
server/tests/             Monitoring and API integration tests
```

## Setup

Requirements: Node.js 20+, npm, MongoDB Community Server 6+ or a MongoDB connection URL, and optionally Ollama.

1. Clone this repository and open its root directory.
2. Install dependencies.

   ```sh
   npm install
   ```

3. Start MongoDB locally or configure a remote MongoDB connection.
4. Copy `server/.env.example` to `server/.env`, then update your connection string and settings. Leave `OLLAMA_MODEL` empty for local records mode.
5. Seed repeatable demo data and start the development servers.

   ```sh
   npm run seed
   npm run dev
   ```

6. Open `http://localhost:5173`. The backend listens on port 5000 by default.

To enable the optional language model, start Ollama and run `ollama pull qwen2.5:1.5b`, then set `OLLAMA_MODEL=qwen2.5:1.5b` in `server/.env`. The application can run while this model is unavailable.

To serve the production build locally, run `npm run build` followed by `npm start` and open `http://localhost:5000`.

## Demo walkthrough

1. Visit **Assets** to see the five seeded pieces of equipment and their RFID tags.
2. Open **RFID simulator**, select `LT-102`, select Library and send a scan.
3. On Assets or Overview, verify its updated last observed zone.
4. Send a second scan for `LT-102` at Main Gate. The system will generate a high-severity unapproved exit-area detection.
5. Open **Alerts** to read the reason and recommendation.
6. Open **AI assistant** and ask “Where is LT-102?” or “Show open alerts.”
7. Return to the asset details and inspect its movement timeline. Resolve the alert if the observation has been reviewed.

## Screenshots

![Dashboard displaying campus inventory and an agent alert](docs/images/dashboard.png)

| RFID simulator | Asset movement history |
|---|---|
| ![RFID scan generating an alert](docs/images/rfid-simulator.png) | ![Asset details and movement history](docs/images/asset-history.png) |

![AI assistant answering a question using the local language model](docs/images/ai-assistant.png)

## API summary

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/assets` | List inventory |
| POST | `/api/assets` | Register equipment |
| PATCH | `/api/assets/:id` | Edit equipment metadata |
| GET | `/api/assets/:id/history` | Retrieve movement history |
| POST | `/api/assets/:id/checkout` | Start an asset loan |
| POST | `/api/assets/:id/return` | Record return |
| GET | `/api/readers` | List checkpoint readers |
| POST | `/api/scans` | Ingest a reader event |
| GET | `/api/scans` | List recent observations |
| GET | `/api/alerts` | Review monitoring alerts |
| PATCH | `/api/alerts/:id/resolve` | Resolve an alert |
| POST | `/api/assistant` | Ask about campus records |

Example scan payload:

```json
{
  "eventId": "reader-event-001",
  "tagId": "E20000102",
  "readerId": "R-02",
  "source": "simulator"
}
```

## Testing

Ensure the local MongoDB instance is running and execute `npm test`. The integration suite uses an isolated temporary database. Tests cover approved and restricted zones, exit-area detection, unknown tags, overdue loans, asset registration, duplicate IDs, invalid requests, repeat scan handling, movement history, alert resolution and checkout/return.

Verification results for this implementation:

- Eight automated tests passed against MongoDB, including delayed RFID observations and stale inventory detection.
- React production build completed successfully.
- A browser smoke test simulated a library scan followed by a gate scan for LT-102, checked the generated alert and movement timeline, and verified that the configured Qwen2.5 local model correctly reported Main Gate as the last observed location.

## Code0 development experience

Code0 was installed in VS Code for the assessment. Complete the following activity log after using the extension and independently verifying its suggestions. These are proposed review activities awaiting completion.

| Activity | Code0's contribution | Independent verification | Final outcome |
|---|---|---|---|
| Understand RFID scan processing in `server/src/scans.js` | Pending | Trace an event from the API to its stored observation and alert | Pending |
| Review monitoring rules in `server/src/monitoring.js` | Pending | Run the policy tests and inspect scenario results | Pending |
| Review API validation in `server/src/app.js` | Pending | Confirm relevant status codes and error handling | Pending |
| Review edge cases in `server/tests/api.test.js` | Pending | Run the integration suite and check duplicate and delayed event behavior | Pending |

## Limitations

- RFID readers are simulated in the MVP. Physical reader integration requires a hardware adapter to post scan events to the same API.
- A scan represents a checkpoint observation. It does not establish exact coordinates or prove an asset left campus.
- The current demo assumes a trusted local operator. Production campus deployment would require authentication, authorization, device credentials and audit controls.
- The assistant provides read-only information. The local records fallback supports a limited set of questions, while the optional language model can be slower and may produce incorrect interpretations.
- Campus reader configuration is seeded. A management UI for reader registration is outside the MVP scope.
