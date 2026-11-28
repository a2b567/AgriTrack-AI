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

## 🗄️ Database Architecture & Entity Relationship Diagram (ERD)

The database schema is managed via GORM Auto-Migration and hosted on **Supabase PostgreSQL** (with an automatic SQLite fallback for isolated local testing). The diagram below illustrates all 14 core database tables, primary/foreign key relationships, and cardinalities:

```mermaid
erDiagram
    ROLES ||--o{ ROLE_PERMISSIONS : "defines"
    PERMISSIONS ||--o{ ROLE_PERMISSIONS : "assigned"
    ROLES ||--o{ USERS : "assigned_to"

    USERS ||--o{ HEALTH_RECORDS : "veterinarian"
    USERS ||--o{ VACCINATIONS : "administered_by"

    LIVESTOCK ||--o{ RFID_TAGS : "identified_by"
    LIVESTOCK ||--o{ HEALTH_RECORDS : "diagnosed_in"
    LIVESTOCK ||--o{ VACCINATIONS : "vaccinated_in"
    LIVESTOCK ||--o{ WEIGHT_RECORDS : "tracked_in"
    LIVESTOCK ||--o{ RFID_ACTIVITIES : "scanned_in"
    LIVESTOCK ||--o{ BREEDING_RECORDS : "female_parent"
    LIVESTOCK |o--o{ BREEDING_RECORDS : "male_parent"

    ROLES {
        uint id PK
        string name UK
        string description
        datetime created_at
        datetime updated_at
    }

    PERMISSIONS {
        uint id PK
        string name UK
        string description
        datetime created_at
        datetime updated_at
    }

    ROLE_PERMISSIONS {
        uint role_id FK
        uint permission_id FK
    }

    USERS {
        uint id PK
        string first_name
        string last_name
        string email UK
        string password_hash
        uint role_id FK
        datetime created_at
        datetime updated_at
    }

    LIVESTOCK {
        uint id PK
        string animal_code UK
        string rfid_number UK
        string barcode_number UK
        string animal_name
        string species
        string breed
        string gender
        date birth_date
        float weight
        string color
        string health_status
        string breeding_status
        string vaccination_status
        string parent_information
        date registration_date
        text notes
        string image_url
        datetime created_at
        datetime updated_at
    }

    RFID_TAGS {
        uint id PK
        uint animal_id FK
        string rfid_number UK
        datetime assigned_at
        string status
        datetime created_at
        datetime updated_at
    }

    HEALTH_RECORDS {
        uint id PK
        uint animal_id FK
        string diagnosis
        string symptoms
        string treatment
        uint veterinarian_id FK
        date treatment_date
        text notes
        datetime created_at
        datetime updated_at
    }

    VACCINATIONS {
        uint id PK
        uint animal_id FK
        string vaccine_name
        string vaccine_type
        float cost
        date date_given
        date next_due_date
        uint veterinarian_id FK
        text notes
        datetime created_at
        datetime updated_at
    }

    BREEDING_RECORDS {
        uint id PK
        uint female_animal_id FK
        uint male_animal_id FK
        date breeding_date
        string pregnancy_status
        date expected_birth_date
        date actual_birth_date
        text notes
        datetime created_at
        datetime updated_at
    }

    WEIGHT_RECORDS {
        uint id PK
        uint animal_id FK
        float weight_kg
        date date
        datetime created_at
        datetime updated_at
    }

    RFID_ACTIVITIES {
        uint id PK
        uint animal_id FK
        string rfid_number
        string activity_type
        string location
        datetime timestamp
    }

    FEED_RECORDS {
        uint id PK
        string feed_type
        float quantity
        string supplier
        float cost
        int estimated_days
        date date_recorded
        text notes
        datetime created_at
        datetime updated_at
    }

    FINANCES {
        uint id PK
        string type
        string category
        float amount
        string description
        date date
        datetime created_at
        datetime updated_at
    }

    NOTIFICATIONS {
        uint id PK
        string title
        string message
        boolean is_read
        datetime created_at
    }
```

### Relational Schema Overview
1. **Security & RBAC:** `ROLES` and `PERMISSIONS` utilize a many-to-many junction table (`role_permissions`). Each `USER` is mapped to a specific `ROLE`.
2. **Livestock Core Hub:** `LIVESTOCK` acts as the primary operational entity:
   * **Hardware RFID Tracking:** `RFID_TAGS` (hardware wand mapping) and `RFID_ACTIVITIES` (time-stamped gate/barn scanning events).
   * **Health & Vaccinations:** `HEALTH_RECORDS` and `VACCINATIONS` with optional links to `USERS` (veterinarians).
   * **Breeding & Lineage:** `BREEDING_RECORDS` links dam (`female_animal_id`) and sire (`male_animal_id`) with expected calving/birthing dates.
   * **Biometrics:** Sequential `WEIGHT_RECORDS` for animal growth charts.
3. **Farm Operations & Ledger:**
   * `FEED_RECORDS`: Tracks feed stockpiles, consumption estimates, and purchase costs.
   * `FINANCES`: Double-entry style financial logs (categorized farm income and expenditures).
   * `NOTIFICATIONS`: System reminders, health alerts, and task broadcasts.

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
