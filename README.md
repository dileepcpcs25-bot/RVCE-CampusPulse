# RVCE CampusPulse — Issue Reporting, Google-Maps-Style Campus Map & Accessible Route Adviser

A unified repository combining **RVCE CampusPulse** (Campus Issue Reporting & Monitoring System) with **Accessible Route Adviser** (RVCE Interactive Campus Map & Step-Free Route Finder) and a persistent **Node.js JSON Backend**.

## Disclaimer

> DISCLAIMER: This is a simplified model of the RVCE campus using only main buildings and two campus gates. Building accessibility flags (entrance ramp, stairs to floors, lift to floors) are based on unverified student knowledge (`dataSource: STUDENT_KNOWLEDGE`) and have NOT been independently verified. Path connections, distances, and step-free statuses are DEMONSTRATION DATA and do not represent real-world measurements or accessibility surveys. No formal accessibility survey has been conducted. Do not rely on this data for actual accessibility decisions. RV University buildings (other than the shared Library) are out of scope.

## Repository Contents

- [server.js](server.js) — Zero-dependency Node.js HTTP + REST API backend persisting CampusPulse issues/users/settings and Route Adviser graph data (`data/campuspulse-db.json` and `data/campus-data.json` with atomic `.tmp` writes and `.bak` backups).
- [lib/route-engine.js](lib/route-engine.js) — Shared Route Adviser validator, Dijkstra router (`NONE`, `AVOID_KNOWN_NO`, `CONFIRMED_ONLY`), deterministic tie-breaking, and comparison advisory engine.
- [index.html](index.html) / [RVCE-CampusPulse.html](RVCE-CampusPulse.html) — Integrated web UI with:
  - **Google-Maps-Style Interactive Campus Map (Leaflet Street/Satellite + optional Google Maps API + Schematic Graph View)** centered on RVCE (`12.9236° N, 77.4996° E`) displaying all 24 locations, all 34+ pedestrian connections between buildings, closed paths, shortest vs. accessible routes, live issue heatmaps, and Admin drag-to-reposition building pins.
  - **Accessible Route Adviser**: 6 Quick Scenario pills, step-by-step directions, confidence badges, building notes, Building Accessibility Directory, Path Network Management, and About/Disclaimer.
  - **CampusPulse Issue Reporting & Monitoring**: Updated to the 23 real RVCE buildings/gates and 5 hostels (`Krishna Hostel`, `Cauvery Hostel`, `MV Hostel`, `Chamundi Hostel`, `DJ Hostel`), with walkway linking and automatic legacy `localStorage` migration.
- [data/campus-data.json](data/campus-data.json) & [data/campus-data.default.json](data/campus-data.default.json) — Canonical RVCE campus graph.
- [route-adviser/](route-adviser/) — Complete Java 21 / JavaFX Maven project from Accessible Route Adviser.
- [tests/server.test.js](tests/server.test.js) — Automated backend & Route Adviser integration tests.

## How to Run

### 1. Full Stack (Backend + Web App — Recommended)
Requires Node.js 18+:
```bash
node server.js
# or: npm start
```
Then open `http://127.0.0.1:3000` in your browser.

Run automated tests:
```bash
node tests/server.test.js
# or: npm test
```

### 2. Standalone Browser Mode (No Server)
Open `index.html` directly in any modern browser (uses `localStorage` fallback).

### 3. JavaFX Desktop Module (`route-adviser/`)
Requires JDK 21+:
```bash
cd route-adviser
./mvnw test
./mvnw javafx:run
```
