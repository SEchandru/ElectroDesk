# ElectroDesk

**Your Intelligent Electronics Engineering Workspace**

ElectroDesk is an open-access, AI-powered full-stack engineering workspace built for embedded systems engineers, electronics hardware engineers, PCB designers, IoT developers, and R&D teams. It opens directly into the engineering workspace with **no login required**.

## Key Modules

1. **Dashboard** — Workspace telemetry, saved projects, recent calculations, uploaded datasheets, and BOM analyses.
2. **AI Datasheet Reader** — Upload PDF datasheets (text & scanned PDFs), extract category-specific specifications (MCUs, regulators, sensors, MOSFETs), run hybrid RAG page-cited Q&A, and compare parts side-by-side.
3. **Electronics Calculator** — Deterministic formula engine covering Basic Electronics, Visual Resistor Color Code & E-Series lookup, Battery Runtime & C-rating, Power Supply / LDO thermal, Embedded Circuits (dividers, pull-up/down, RC filters, gate/base drivers), and SI Unit Converter.
4. **PCB Design Assistant** — IPC-2221 trace width & voltage drop, IPC-2141A microstrip/stripline/differential impedance, via current/resistance, stackup, annular ring, clearance, drill, and IPC-7351 footprint estimators.
5. **Component Finder & India Availability** — Search components with deterministic spec filtering, supplier pricing/availability adapters (Mouser, DigiKey, element14 India, RS India, Robu.in, ElectronicsComp), and side-by-side comparison.
6. **AI IC Replacement Finder** — Pin-to-pin, drop-in, near-equivalent, and functional IC alternative matching with electrical parameter diffing and voltage/interface safety alerts.
7. **MCU Pin Planner** — Interactive pin multiplexing and hardware conflict checker for ESP32, ESP32-S3, STM32F103, STM32F4, ATmega328P, and RP2040 (EXTI line, USB/CAN, ADC/strapping, timer channel constraints).
8. **BOM Health Analyzer** — Upload CSV/XLSX BOMs for background lifecycle risk auditing, India procurement status, RoHS verification, and CSV/XLSX/PDF report export.
9. **My Projects & Saved Components** — Organize components, calculations, datasheets, pin plans, and BOM runs by hardware project.
10. **Settings & BYOK AI Configuration** — Configure OpenAI, Gemini, or Anthropic keys, Mouser/DigiKey API keys, and preferred distributor defaults (stored encrypted with AES-256-GCM; optional if `.env` keys are configured).

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, Shadcn-style UI, Lucide Icons, Recharts, React Router
- **Backend:** Node.js 22, Express, TypeScript (`backend/src/`)
- **Database:** PostgreSQL (`pg`) in production or local SQLite (`sql.js`) fallback with automatic schema initialization
- **PDF & Document Processing:** `pdfjs-dist`, `csv-parse`, `exceljs`, `pdfkit`
- **Deployment:** Vercel (`api/index.js` + Vite static frontend), Docker (`docker-compose.yml`), or Render (`render.yaml`)

## Local Development

### Prerequisites
- Node.js 20+ (Node.js 22 recommended)
- npm

### 1. Backend (Node.js + TypeScript)

```powershell
cd backend
copy .env.example .env
npm install
npm run build
npm run dev
```

The backend runs on `http://localhost:8000` (health check: `GET /api/health`).

### 2. Frontend (React + Vite)

```powershell
cd frontend
npm install
npm run dev
```

The frontend runs on `http://localhost:5173` and proxies `/api/*` requests to `http://127.0.0.1:8000`.

### 3. Running Tests

```powershell
# Backend integration tests (Vitest + Supertest)
npm --prefix backend test

# Frontend unit tests (Vitest)
npm --prefix frontend test

# Production builds
npm --prefix backend run build
npm --prefix frontend run build
```

## Environment Variables (`backend/.env`)

- `PORT` — Backend HTTP port (default `8000`)
- `DATABASE_URL` — PostgreSQL connection string (leave empty to use local SQLite via `sql.js`)
- `SECRET_KEY` — Server secret for token signing / AES-256-GCM key derivation
- `CORS_ORIGINS` — Comma-separated allowed origins (default `http://localhost:5173,http://127.0.0.1:5173`)
- `OPENAI_API_KEY`, `GEMINI_API_KEY`, `ANTHROPIC_API_KEY` — Optional LLM keys for enhanced datasheet extraction/Q&A
- `MOUSER_API_KEY`, `DIGIKEY_CLIENT_ID`, `DIGIKEY_CLIENT_SECRET` — Optional live distributor API keys

## Deployment

- **Vercel:** Configured via `vercel.json`, building `frontend/dist` and routing `/api/*` to the compiled Node.js serverless function `api/index.js` (`backend/dist/app.js`). Ensure `SECRET_KEY` and `DATABASE_URL` are configured in Vercel Project Environment Variables.
- **Docker:** Run `docker compose up --build` from the repository root.
- **Render:** Blueprint provided in `render.yaml`.
