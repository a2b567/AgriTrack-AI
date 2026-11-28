# 🌾 AgriTrack AI — Next-Generation Livestock Monitoring & Farm Analytics

[![Vercel Deployment](https://img.shields.io/badge/Deployed-Vercel-black?style=for-the-badge&logo=vercel)](https://agritrack-ai.vercel.app)
[![Go Version](https://img.shields.io/badge/Go-1.24%2B-00ADD8?style=for-the-badge&logo=go)](https://golang.org)
[![React Version](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.0%2B-3178C6?style=for-the-badge&logo=typescript)](https://www.typescriptlang.org)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.4-38B2AC?style=for-the-badge&logo=tailwind-css)](https://tailwindcss.com)
[![Supabase](https://img.shields.io/badge/Database-Supabase_PostgreSQL-3ECF8E?style=for-the-badge&logo=supabase)](https://supabase.com)

**AgriTrack AI** is an intelligent, full-stack farm management and livestock analytics platform designed for modern agricultural operations. It integrates real-time RFID wand and camera-based QR scanning, comprehensive animal health and breeding records, expense tracking, and a context-aware conversational AI assistant powered by Groq.

🌐 **Live Application:** [https://agritrack-ai.vercel.app](https://agritrack-ai.vercel.app)

---

## 🚀 Key Features

* **📊 Real-Time Analytics Dashboard:**
  * High-level metrics: Total Livestock, Health Records, Active Pregnancies, Total Feed Cost, and Net Expenses.
  * Interactive Recharts visualizations for herd distribution and status breakdown.
  * One-click PDF report generation (`html2canvas` + `jspdf`).

* **🐄 Livestock Profiles & Records:**
  * Complete lifecycle tracking: animal codes, RFID tags, species, breed, health condition, and birthdates.
  * Dynamic weight monitoring with historical growth charts.
  * Printable QR tag generation with high-resolution image export (`qrcode.react`).
  * One-click CSV database export for spreadsheets.

* **📡 Smart RFID & Barcode Scanner:**
  * **Camera-Based Scanner:** In-browser scanning for printed QR codes and barcodes (`html5-qrcode`).
  * **Physical RFID Wand Integration:** Dedicated high-speed input for Bluetooth/USB RFID hardware readers.
  * Automatic action logging: log Feeding, Vaccination, Health Checkups, Barn Entry, or Barn Exit upon scan.

* **💉 Medical, Health & Vaccinations:**
  * Track vaccinations, medications, and treatments with automatic expense synchronization into the farm financials.

* **🧬 Breeding & Gestation Tracking:**
  * Record breeding dates, sire and dam associations, pregnancy confirmation statuses, and estimated delivery dates.

* **🌾 Feed Inventory & Consumption:**
  * Monitor feed supplies, usage rates, inventory depletion forecasts, and supplier costs.

* **💰 Farm Financial Management:**
  * Income and expenditure tracking, operational cost classification, and profit-and-loss overview.

* **🤖 Context-Aware AgriTrack AI Assistant:**
  * Built-in conversational AI assistant powered by Groq (`openai/gpt-oss-120b`).
  * Ingests real-time farm statistics (animal counts, expenses, sick animals) to answer farmer queries accurately.

* **🌓 Responsive Dark & Light Mode:**
  * Smooth theme switcher with persistent browser preference.

* **🔐 Role-Based Access Control (RBAC):**
  * Secure JWT authentication (`bcrypt` password hashing, token expiration handling, and show/hide password toggle).

---

## 🛠️ Technology Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS, Lucide React, Recharts, Axios, React Hook Form, Zod |
| **Backend** | Go (1.24+), Gin Web Framework, GORM |
| **Database** | PostgreSQL (Supabase Cloud Pooler) with seamless SQLite fallback for offline local testing |
| **AI Engine** | Groq API (`openai/gpt-oss-120b`) |
| **Cloud Hosting** | Vercel (Go Serverless Functions + Vite SPA Static Deployment) |

---

## 📁 Project Structure

```text
livestock-management/
├── api/                     # Vercel Serverless Go entrypoint
│   └── index.go             # Serverless HTTP handler bridge
├── backend/                 # Full Go backend application
│   ├── cmd/
│   │   └── main.go          # Local Go server entrypoint
│   ├── configs/
│   │   ├── database.go      # PostgreSQL / SQLite connection & auto-migrations
│   │   └── router.go        # Shared Gin API routes & middleware
│   ├── internal/
│   │   ├── domain/          # GORM models (User, Livestock, Health, Feed, Finance, etc.)
│   │   ├── handler/         # HTTP controllers & request handlers
│   │   ├── middleware/      # JWT authentication middleware
│   │   ├── repository/      # Database queries & CRUD operations
│   │   └── service/         # Business logic layer
│   ├── pkg/utils/           # JWT utilities & bcrypt helpers
│   ├── .env                 # Local backend environment variables
│   └── server.exe           # Compiled backend binary
├── frontend/                # React 19 + TypeScript + Vite frontend
│   ├── public/              # Static assets (farm_bg.png, favicon.svg)
│   ├── src/
│   │   ├── components/      # UI components & AIChatWidget
│   │   ├── layouts/         # DashboardLayout (sidebar, header, mobile navigation)
│   │   ├── pages/           # Dashboard, Livestock, Scanner, Vaccinations, etc.
│   │   ├── services/        # Axios API client
│   │   ├── App.tsx          # Client-side routing
│   │   └── main.tsx         # Root application mounting
│   └── package.json         # Frontend dependencies & scripts
├── vercel.json              # Vercel serverless routing & build configuration
├── .gitignore               # Ignored files (node_modules, credentials, binaries)
└── README.md                # Project documentation
```

---

## ⚙️ Getting Started Locally

### Prerequisites
* [Node.js](https://nodejs.org/) (v20+ recommended)
* [Go](https://go.dev/) (v1.24+ recommended)
* [Git](https://git-scm.com/)

### 1. Clone the Repository
```bash
git clone https://github.com/<YOUR_USERNAME>/agritrack-ai.git
cd livestock-management
```

### 2. Backend Setup
1. Navigate to the backend directory:
   ```bash
   cd backend
   ```
2. Create or verify your `.env` file:
   ```env
   PORT=8080
   JWT_SECRET=supersecretdevkey
   DATABASE_URL=postgresql://<user>:<password>@<host>:5432/<dbname>?sslmode=require
   GROQ_API_KEY=<your-groq-api-key>
   GROQ_MODEL=openai/gpt-oss-120b
   ```
   *(Note: If no PostgreSQL `DATABASE_URL` is configured or reachable, the backend will automatically initialize a local SQLite database `agritrack.db` for testing.)*

3. Run the Go server:
   ```bash
   go run ./cmd
   ```
   *The backend API will start on `http://localhost:8080`.*

### 3. Frontend Setup
1. In another terminal, navigate to the frontend folder:
   ```bash
   cd frontend
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the Vite development server:
   ```bash
   npm run dev
   ```
   *The web application will open on `http://localhost:5173`.*

---

## 🔑 Demo Account Credentials

Use these pre-seeded credentials to log into the platform (both locally and on production):

* **Email:** `farmer@agritrack.ai`
* **Password:** `Password123`
* **Role:** FarmWorker

---

## 📡 API Reference Summary

| Method | Endpoint | Description | Protected |
| :--- | :--- | :--- | :---: |
| `GET` | `/api/v1/health` | Health check probe | No |
| `POST` | `/api/v1/auth/login` | Authenticate user & return JWT token | No |
| `POST` | `/api/v1/auth/register` | Register a new user | No |
| `GET` | `/api/v1/analytics/dashboard` | Fetch aggregated farm stats | Yes |
| `GET` | `/api/v1/livestock` | List all animals with RFID details | Yes |
| `POST` | `/api/v1/livestock` | Register a new animal record | Yes |
| `GET` | `/api/v1/livestock/:id` | Get detailed animal profile | Yes |
| `POST` | `/api/v1/livestock/:id/weight`| Record animal weight log | Yes |
| `POST` | `/api/v1/activities` | Log RFID activity scan | Yes |
| `POST` | `/api/v1/ai/chat` | Query AgriTrack AI assistant | Yes |

---

## 👨‍💻 Developer & Credits

* **Lead Developer:** Rey Tristan Salvador
* **Design & Architecture:** AgriTrack AI Engineering Team
* **License:** Proprietary / MIT (Customize as needed)
