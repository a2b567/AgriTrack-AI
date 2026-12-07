export interface ReleaseNote {
  version: string
  date: string
  label: string
  badge: "Latest" | "Major UI" | "Performance" | "Feature"
  highlights: string[]
}

export const SYSTEM_VERSION = {
  name: "AgriTrack AI",
  version: "2.7.0",
  tag: "v2.7.0",
  apiVersion: "v1",
  releaseDate: "2026-12-07",
  channel: "Production",
  developer: "Rey Tristan Salvador",
} as const

export const SYSTEM_CHANGELOG: ReleaseNote[] = [
  {
    version: "v2.7.0",
    date: "2026-12-07",
    label: "Per-Animal Injection Profiles (Mga Naiturok sa Bawat Hayop / Kambing)",
    badge: "Latest",
    highlights: [
      "Added full 'Mga Naiturok at Naipainom na Gamot' history, summary stats, CSV export, and '+ Turukan' shortcut on every Animal Profile (/livestock/:id).",
      "Added 'Profile Bawat Hayop / Kambing' cards view with species filter in Medical & Health plus per-animal injection count badges in Livestock.",
    ],
  },
  {
    version: "v2.6.2",
    date: "2026-12-07",
    label: "QR & Barcode Only Workflow (Removed RFID Hardware UI)",
    badge: "Feature",
    highlights: [
      "Removed physical RFID wand scanner card and all RFID tag inputs/columns across Scanner, Livestock, Animal Profile, Medical & Health, and Breeding.",
      "Streamlined animal identification around Camera QR / Barcode scanning and Animal Codes.",
    ],
  },
  {
    version: "v2.6.1",
    date: "2026-12-06",
    label: "Registered-Only Google Sign-In & Forgot Password SMTP",
    badge: "Feature",
    highlights: [
      "Restricted Continue with Google so only pre-registered system emails are allowed to sign in (blocks unregistered Google accounts).",
      "Added Authorized Accounts manager & live password change in Settings -> Security & Login.",
      "Added Forgot Password email recovery via Gmail SMTP (agritrackai@gmail.com) with 15-minute 6-digit verification codes.",
    ],
  },
  {
    version: "v2.5.0",
    date: "2026-12-04",
    label: "Google Sign-In, reCAPTCHA v2 & System Versioning",
    badge: "Feature",
    highlights: [
      "Added Continue with Google using an isolated Firebase Auth project (agritrack-ai-2026).",
      "Separated Google Account chooser (Step 1) and Google reCAPTCHA v2 Security Verification popup (Step 2) with server-side verification.",
      "Added System Versioning across Login, Sidebar, Settings Release History, and live /api/v1/version API sync.",
    ],
  },
  {
    version: "v2.4.0",
    date: "2026-12-02",
    label: "Full-Width Responsive UI & Centralized Finance Hub",
    badge: "Major UI",
    highlights: [
      "Upgraded Medicine Stock, Livestock, Medical & Health, Breeding, Feed, and Finance to non-clipping full-width tables and mobile cards.",
      "Added Medicine Type categories (Vaccine, Dewormer, Vitamins, Antibiotics, Others) and full Medical & Health record editing.",
      "Centralized medicine costing, feeds breakdown, and sold livestock sales tracking inside the Finance page.",
    ],
  },
  {
    version: "v2.3.0",
    date: "2026-11-30",
    label: "10x Faster Notifications & Pregnancy Sync",
    badge: "Performance",
    highlights: [
      "Eliminated N+1 queries in notifications, expanded DB connection pooling, and added instant session cache hydration.",
      "Synchronized pregnant livestock counts across Dashboard, Breeding records, and automated calving alerts.",
    ],
  },
  {
    version: "v2.2.0",
    date: "2026-11-29",
    label: "Weight-Based Dosage Calculator & Scanner Reliability",
    badge: "Feature",
    highlights: [
      "Added real-time weight-based medicine dosage rules and automatic dosage calculator when administering treatment.",
      "Added mark-as-sold and deceased livestock lifecycle actions plus improved camera QR/barcode scanner fallback.",
    ],
  },
]
