# ElectroDesk — Your Intelligent Electronics Engineering Workspace

ElectroDesk is a full-stack, production-oriented SaaS platform for embedded systems engineers, hardware engineers, PCB designers, and R&D teams.

## Implemented Modules

1. **AI Datasheet Reader** (`/datasheets`, `/api/datasheets/*`)
   - PDF upload validation (magic header check, SHA-256, 25 MB limit).
   - Page-by-page extraction via `pypdf` + `pdfplumber`, with automatic scanned-PDF detection and Tesseract OCR support (`pypdfium2` + `pytesseract`).
   - Category detection & structured specification extraction (Microcontroller, Voltage Regulator, Sensor, MOSFET, General IC) with page citations.
   - Hybrid RAG Q&A (dense embeddings via OpenAI/Gemini when configured + deterministic TF-IDF/BM25 cosine vector search) that strictly cites `[Page X]` and refuses to invent missing specs.
   - Multi-datasheet side-by-side comparison.

2. **Electronics Calculator** (`/calculators`, `/api/calculators/run`)
   - **Basic Electronics (11 tools):** Ohm's Law, Voltage, Current, Resistance, Power, Series/Parallel Resistance, Series/Parallel Capacitance, Series Inductance, LED Current Limiting Resistor.
   - **Resistor Tools:** Interactive SVG 3/4/5/6-band color-code decoder, value-to-color encoder, and E6/E12/E24/E96 preferred value lookup.
   - **Battery Calculations (9+ tools):** Backup time (explicitly separating Theoretical vs. Practical runtime with chemistry DoD, cutoff voltage, and efficiency), Required Capacity, Energy (Wh/J), Series/Parallel Packs, Discharge Current & C-Rate, Duty-Cycled IoT Load, Charge Time Estimation (Li-ion, LiPo, LiFePO4, Lead-Acid).
   - **Power Supply (8 tools):** Linear regulator dissipation, LDO junction thermal check, Buck converter, Boost converter, PSU current budget, Load regulation %, Heatsink sizing, Series/Parallel power.
   - **Common Embedded Circuits (12 tools):** Voltage divider (with load & Thevenin impedance), Pull-up (leakage + bus capacitance rise time), Pull-down, RC time constant, RC Low-Pass/High-Pass filters, MOSFET gate resistor, BJT base saturation resistor, Relay driver & flyback sizing, Transistor conduction/switching loss, ADC input scaling, PWM frequency & duty cycle.
   - **Unit Converter (12 quantities):** Voltage, Current, Resistance, Capacitance, Inductance, Power, Frequency, Time, Temperature, Energy, Length, PCB Dimensions.

3. **PCB Design Assistant** (`/pcb`, `/api/calculators/pcb/run`)
   - IPC-2221 Trace Width Calculator (external/internal layers, resistance, voltage drop, power loss, explicit limitations notice).
   - IPC-2141A Controlled Impedance Calculator (Microstrip, Stripline, Differential Microstrip/Stripline).
   - 11 additional PCB engineering tools: Differential pair width estimator, Via current, Via resistance/inductance, Copper weight converter, Layer stackup thickness, Track voltage drop, PCB thermal rise, Annular ring, IPC-2221 clearance, Through-hole drill/pad size, SMD IPC-7351 footprint dimensions.

4. **Component Finder & India Availability** (`/components`, `/api/components/*`)
   - Verified specification catalog for common components (`ESP32-WROOM-32`, `AMS1117-3.3`, `LM2596`, `IRLZ44N`, `STM32F103C8T6`, etc.).
   - India & Global distributor listings (`Mouser India`, `DigiKey India`, `element14 India`, `RS India`, `Robu.in`, `ElectronicsComp`).
   - Live API adapters for Mouser Search API and DigiKey Product Search v4 API; unconfigured or storefront-only distributors explicitly report `Unknown availability` with direct search links.

5. **AI IC Replacement Finder** (`/replacements`, `/api/components/replace`)
   - Pin-by-pin function comparison, package compatibility, electrical/thermal deltas, and 5-tier classification (`Exact pin-to-pin`, `Pin-compatible with electrical differences`, `Functionally equivalent`, `Requires PCB modifications`, `Requires circuit redesign`).

6. **MCU Pin Planner** (`/mcu-planner`, `/api/mcu/*`)
   - Verified pinout & mux databases for **ESP32**, **ESP32-S3**, **STM32F103**, **STM32F4**, **ATmega328P**, and **RP2040**.
   - Interactive dual-column pinout viewer with GREEN/YELLOW/RED indicators, conflict detection (duplicate pins, input-only output, SPI flash reserved, strapping pins, ESP32 ADC2 Wi-Fi conflict, STM32F103 USB+CAN conflict, 5V tolerance check, RP2040 PWM slice sharing), alternative pin suggestions, project saving, and **CSV / XLSX / PDF / JSON** exports.

7. **BOM Health Analyzer** (`/bom`, `/api/bom/*`)
   - `.csv` and `.xlsx` upload with preview & interactive column mapper.
   - Background processing with progress tracking.
   - 5-tier supply-chain risk classification (`GREEN`, `YELLOW`, `ORANGE`, `RED`, `GRAY`), Recharts risk distribution chart, suggested replacements, honest `Unknown` lead-time handling when distributor APIs are unconfigured, and **Excel (.xlsx) / CSV / PDF** risk report exports.

8. **Project Workspace, Saved Components & Global AI Assistant** (`/projects`, `/saved-components`, `/settings`, `/api/assistant/ask`)
   - Per-user authenticated workspace isolation (JWT + bcrypt).
   - Encrypted server-side API key storage in `UserSetting`.

---

## Local Development Setup

### 1. Backend (FastAPI + SQLAlchemy)
```powershell
cd E:\ElectroDesk\backend
copy .env.example .env
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

### 2. Frontend (React + TypeScript + Vite)
```powershell
cd E:\ElectroDesk\frontend
npm install
npm run dev
```
Open `http://localhost:5173`.

---

## Database Setup (PostgreSQL Production vs SQLite Dev)
- By default, `backend/.env.example` uses local SQLite (`sqlite:///E:/ElectroDesk/backend/electrodesk.db`) so you can run immediately without a local PostgreSQL server.
- For PostgreSQL (local or cloud), start Postgres (or run `docker compose up -d postgres`) and set:
  ```
  DATABASE_URL=postgresql+psycopg://electrodesk:electrodesk_dev_password@localhost:5432/electrodesk
  ```
- SQLAlchemy creates all 22 relational tables and seeds MCU models and reference components automatically on startup.

---

## Environment Variables (`backend/.env`)

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | Yes | SQLite or PostgreSQL (`postgresql+psycopg://...`) DSN |
| `SECRET_KEY` | Yes | Strong 32+ char secret for JWT signing and Fernet key encryption |
| `CORS_ORIGINS` | Yes | Comma-separated allowed frontend URLs |
| `LLM_PROVIDER` | Optional | `auto`, `openai`, `gemini`, `anthropic`, or `none` |
| `OPENAI_API_KEY` | Optional | Enables OpenAI chat + dense embeddings |
| `GEMINI_API_KEY` | Optional | Enables Gemini chat + embeddings |
| `ANTHROPIC_API_KEY` | Optional | Enables Claude chat |
| `MOUSER_API_KEY` | Optional | Enables live Mouser India stock/pricing/lifecycle lookup |
| `DIGIKEY_CLIENT_ID` / `DIGIKEY_CLIENT_SECRET` | Optional | Enables live DigiKey India OAuth2 v4 stock/pricing lookup |
| `TESSERACT_CMD` | Optional | Path to `tesseract.exe` for scanned PDF OCR |

---

## Deployment

- **Frontend:** Deploy `E:\ElectroDesk\frontend` to **Vercel** (`npm run build`, output `dist/`, update `vercel.json` backend rewrite URL).
- **Backend:** Deploy `E:\ElectroDesk\backend` via `backend/Dockerfile` to **Render / Railway / Cloud Run** with managed PostgreSQL and persistent volume for `UPLOAD_DIR`.
- **Docker Compose:** Run `docker compose up --build` from `E:\ElectroDesk`.
