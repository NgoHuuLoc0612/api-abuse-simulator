# API Abuse Simulator

A platform for simulating API abuse patterns and testing defensive controls in real time.

> **For authorized security testing only.** Only test APIs you own or have explicit written permission to test. **Unauthorized use against third-party systems is strictly discouraged.**

---

## Architecture

```
api-abuse-simulator/
├── server/       Node.js + Express + TypeScript backend
├── client/       React + Vite + Tailwind frontend
├── cli/          Commander.js + Ink terminal UI
└── shared/       Shared TypeScript types (npm workspace)
```

---

## Requirements

- Node.js 18+
- npm 9+

---

## Installation

```bash
npm install
```

---

## Running

### Server + Client (development)

```bash
# From project root — starts both server and client dev servers
npm run dev
```

Server runs on `http://localhost:3001`  
Client (Vite) runs on `http://localhost:5173`

### Server only

```bash
cd server
npm run dev
```

The server also serves the built React app from `../client/dist` if it exists.

### Windows — fix emoji encoding in terminal

```cmd
chcp 65001
```

Run this before `npm run dev` to display UTF-8 characters correctly.

---

## CLI

```bash
# Quick attack — create + start + watch in one command
npx tsx cli/src/index.ts attack \
  --url https://httpbin.org \
  --type rate_limit_exhaustion \
  --workers 10 \
  --rate 20 \
  --duration 60 \
  --watch

# Live TUI monitor
npx tsx cli/src/index.ts monitor

# Status overview
npx tsx cli/src/index.ts status

# Scenario commands
npx tsx cli/src/index.ts scenario list
npx tsx cli/src/index.ts scenario start <id> --watch
npx tsx cli/src/index.ts scenario tail <id> --follow
npx tsx cli/src/index.ts scenario metrics <id>
```

---

## Attack Types

| Type | Description | Severity |
|------|-------------|----------|
| `rate_limit_exhaustion` | Flood endpoint to exhaust rate limits | High |
| `credential_stuffing` | Try known username/password combos | Critical |
| `sql_injection` | Inject SQL payloads into parameters | Critical |
| `path_traversal` | Directory traversal attacks | High |
| `header_injection` | Inject malicious HTTP headers | High |
| `payload_fuzzing` | Send malformed/unexpected payloads | Medium |
| `jwt_manipulation` | Test JWT validation weaknesses | Critical |
| `xml_bomb` | Entity expansion (billion laughs) | High |
| `slowloris` | Keep connections open with slow sends | High |
| `distributed_flood` | Spoof multiple source IPs | High |
| `replay_attack` | Replay captured requests | Medium |
| `parameter_pollution` | Duplicate/conflicting parameters | Medium |
| `business_logic_abuse` | Exploit application logic flaws | Critical |
| `scraping` | Simulate bot scraping activity | Medium |
| `bot_simulation` | Simulate automated bot traffic | Low |

---

## API Reference

### Scenarios

```
GET    /api/scenarios                   List (supports ?search=, ?page=, ?pageSize=)
POST   /api/scenarios                   Create
GET    /api/scenarios/:id               Get
PUT    /api/scenarios/:id               Update
DELETE /api/scenarios/:id               Delete
POST   /api/scenarios/:id/start         Start
POST   /api/scenarios/:id/pause         Pause
POST   /api/scenarios/:id/resume        Resume
POST   /api/scenarios/:id/stop          Stop
GET    /api/scenarios/:id/state         Live run state + metrics
GET    /api/scenarios/:id/requests      Request log (paginated)
GET    /api/scenarios/:id/metrics       Time-series metrics
POST   /api/scenarios/:id/duplicate     Duplicate
```

### Campaigns

```
GET    /api/campaigns                   List
POST   /api/campaigns                   Create
GET    /api/campaigns/:id               Get
PUT    /api/campaigns/:id               Update
DELETE /api/campaigns/:id               Delete
POST   /api/campaigns/:id/start         Start all scenarios
POST   /api/campaigns/:id/stop          Stop all scenarios
```

### Alerts

```
GET    /api/alert-rules                 List rules
POST   /api/alert-rules                 Create rule
PUT    /api/alert-rules/:id             Update rule
DELETE /api/alert-rules/:id             Delete rule
GET    /api/alerts                      List alerts (?active=true for unresolved only)
POST   /api/alerts/:id/acknowledge      Acknowledge
POST   /api/alerts/:id/resolve          Resolve
```

### Dashboard & SSE

```
GET    /api/dashboard/stats             Global statistics
GET    /api/dashboard/live              All active run states
GET    /api/dashboard/recent-alerts     Last 10 alerts
GET    /api/sse/events                  Server-Sent Events stream
                                        ?scenarioId=<id>
                                        ?campaignId=<id>
```

### Other

```
GET    /api/wordlists                   List wordlists
POST   /api/wordlists                   Create wordlist
GET    /api/payload-templates           List templates (?attackType=)
POST   /api/payload-templates           Create template
DELETE /api/payload-templates/:id       Delete template
GET    /health                          Health check
```

---

## Database

Uses `sql.js` (SQLite compiled to WASM) with file persistence at `server/data/simulator.db`.

The DB is saved to disk immediately after every write operation. An auto-save also runs every 30 seconds as a fallback.

### Tables

| Table | Description |
|-------|-------------|
| `scenarios` | Attack scenario configurations |
| `campaigns` | Multi-scenario orchestration |
| `request_records` | Raw HTTP request/response log |
| `aggregated_metrics` | 5-second time-series buckets |
| `alert_rules` | Threshold-based alerting rules |
| `alerts` | Fired alert instances |
| `wordlists` | Payload wordlist registry |
| `payload_templates` | Reusable payload templates |
| `http_profiles` | Saved target configurations |
| `schema_migrations` | Schema version tracking |

---

## Tech Stack

| Layer | Technology |
|-------|------------|
| Backend | Node.js, TypeScript, Express |
| Database | sql.js (SQLite WASM) |
| HTTP client | undici |
| Events/SSE | eventemitter3 |
| Scheduling | node-cron |
| Logging | pino + pino-pretty |
| Frontend | React 18, Vite, Tailwind CSS |
| UI components | Radix UI |
| State | Zustand, TanStack Query |
| Charts | Apache ECharts |
| CLI | Commander.js, Ink |

---

## Known Behavior

- Campaigns with no scenarios complete immediately with `status: "completed"`.
- On server restart, scenarios/campaigns left in `running` or `paused` state are reset to `idle` automatically.
- Alerts that are still open after 1 hour from a previous session are auto-resolved on startup.
