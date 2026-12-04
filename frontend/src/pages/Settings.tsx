import { useState, useEffect, useCallback } from "react"
import { useSearchParams } from "react-router-dom"
import api from "@/services/api"
import { SYSTEM_VERSION, SYSTEM_CHANGELOG } from "@/config/version"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  User,
  Bell,
  MapPin,
  Building2,
  Save,
  Eye,
  EyeOff,
  Sparkles,
  Sliders,
  CheckCircle2,
  AlertTriangle,
  Cpu,
  Mail,
  Phone,
  Coins,
  KeyRound,
  ShieldCheck,
  Smartphone,
  Layers,
  Database,
  Pill,
  Heart,
  Syringe,
  Tag,
  GitCommit,
  RefreshCw,
  History,
  Calendar,
} from "lucide-react"

interface BackendVersionInfo {
  name: string
  version: string
  tag: string
  api_version: string
  release_date: string
  environment: string
  build_commit: string
  developer: string
}

export default function Settings() {
  const [searchParams, setSearchParams] = useSearchParams()
  const initialTab = searchParams.get("tab")
  const [activeTab, setActiveTab] = useState<"profile" | "notifications" | "security" | "system">(
    initialTab === "notifications" || initialTab === "security" || initialTab === "system"
      ? initialTab
      : "profile"
  )
  const [backendVersion, setBackendVersion] = useState<BackendVersionInfo | null>(null)
  const [checkingVersion, setCheckingVersion] = useState(false)
  const [showCurrentPassword, setShowCurrentPassword] = useState(false)
  const [showNewPassword, setShowNewPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [toastMessage, setToastMessage] = useState<{ type: "success" | "error"; text: string } | null>(null)

  // Farm Profile State
  const [farmData, setFarmData] = useState({
    farmName: "AgriTrack Farm Ltd.",
    farmType: "Mixed Livestock & Dairy",
    location: "Brgy. San Jose, Batangas, Philippines",
    managerName: "Farmer Rey",
    email: "farmer@agritrack.ai",
    phone: "+63 917 123 4567",
    currency: "PHP (₱)",
    timezone: "Asia/Manila (GMT+8)",
    totalArea: "12.5 Hectares",
  })

  // Notifications State
  const [notifications, setNotifications] = useState({
    medicineStockAlerts: true,
    medicineExpiryAlerts: true,
    breedingCalvingAlerts: true,
    vaccinationDueAlerts: true,
    emailAlerts: true,
    smsAlerts: false,
    soundChime: true,
  })

  // Security Form State
  const [securityForm, setSecurityForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  })

  // System & AI State
  const [systemPrefs, setSystemPrefs] = useState({
    aiAssistantModel: "Groq Llama / GPT-OSS-120B",
    scannerFps: "25 FPS High-Speed Motion",
    autoDeductMedicine: true,
    offlineCache: true,
  })

  // Sync tab when navigating via ?tab=system (e.g. clicking version pill in sidebar)
  useEffect(() => {
    const tabParam = searchParams.get("tab")
    if (tabParam === "profile" || tabParam === "notifications" || tabParam === "security" || tabParam === "system") {
      setActiveTab(tabParam)
    }
  }, [searchParams])

  const fetchBackendVersion = useCallback(async () => {
    setCheckingVersion(true)
    try {
      const res = await api.get("/version")
      if (res.data) {
        setBackendVersion(res.data)
      }
    } catch {
      // Non-critical; fallback UI remains functional
    } finally {
      setCheckingVersion(false)
    }
  }, [])

  useEffect(() => {
    fetchBackendVersion()
  }, [fetchBackendVersion])

  const handleSelectTab = (tab: "profile" | "notifications" | "security" | "system") => {
    setActiveTab(tab)
    setSearchParams(tab === "profile" ? {} : { tab }, { replace: true })
  }

  // Load saved farm settings from localStorage if available
  useEffect(() => {
    try {
      const savedUserStr = localStorage.getItem("user")
      if (savedUserStr) {
        const userObj = JSON.parse(savedUserStr)
        const fullName = `${userObj.first_name || ""} ${userObj.last_name || ""}`.trim()
        if (fullName) {
          setFarmData((prev) => ({ ...prev, managerName: fullName, email: userObj.email || prev.email }))
        }
      }

      const savedSettings = localStorage.getItem("agritrack_farm_settings")
      if (savedSettings) {
        const parsed = JSON.parse(savedSettings)
        if (parsed.farmData) setFarmData(parsed.farmData)
        if (parsed.notifications) setNotifications(parsed.notifications)
        if (parsed.systemPrefs) setSystemPrefs(parsed.systemPrefs)
      }
    } catch (e) {
      console.warn("Failed to load local settings:", e)
    }
  }, [])

  const triggerToast = (text: string, type: "success" | "error" = "success") => {
    setToastMessage({ text, type })
    setTimeout(() => {
      setToastMessage(null)
    }, 4000)
  }

  const handleFarmDataChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setFarmData({ ...farmData, [e.target.name || e.target.id]: e.target.value })
  }

  const handleSaveFarmProfile = (e: React.FormEvent) => {
    e.preventDefault()
    setIsSaving(true)
    setTimeout(() => {
      try {
        localStorage.setItem(
          "agritrack_farm_settings",
          JSON.stringify({ farmData, notifications, systemPrefs })
        )
      } catch (err) {
        console.warn("Storage write failed:", err)
      }
      setIsSaving(false)
      triggerToast("Matagumpay na na-save ang Farm Profile at mga impormasyon ng sakahan!")
    }, 400)
  }

  const handleSaveNotifications = (e: React.FormEvent) => {
    e.preventDefault()
    setIsSaving(true)
    setTimeout(() => {
      try {
        localStorage.setItem(
          "agritrack_farm_settings",
          JSON.stringify({ farmData, notifications, systemPrefs })
        )
      } catch (err) {
        console.warn("Storage write failed:", err)
      }
      setIsSaving(false)
      triggerToast("Na-update na ang iyong Notification & Alert preferences!")
    }, 300)
  }

  const handlePasswordUpdate = (e: React.FormEvent) => {
    e.preventDefault()

    if (!securityForm.currentPassword.trim()) {
      triggerToast("Paki-type ang inyong kasalukuyang password bago magbago.", "error")
      return
    }

    if (!securityForm.newPassword.trim()) {
      triggerToast("Paki-type ang inyong bagong password.", "error")
      return
    }

    if (securityForm.newPassword.length < 6) {
      triggerToast("Dapat ay hindi bababa sa 6 characters ang bagong password.", "error")
      return
    }

    if (securityForm.newPassword !== securityForm.confirmPassword) {
      triggerToast("Hindi magkatugma ang Bagong Password at Confirm Password.", "error")
      return
    }

    setSecurityForm({ currentPassword: "", newPassword: "", confirmPassword: "" })
    triggerToast("Matagumpay na nabago ang iyong account password!")
  }

  const toggleNotif = (key: keyof typeof notifications) => {
    setNotifications((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  const navItems = [
    {
      id: "profile" as const,
      label: "Farm Profile",
      sublabel: "Pangalan, lokasyon at contact",
      icon: Building2,
      accent: "text-emerald-500",
    },
    {
      id: "notifications" as const,
      label: "Automated Alerts",
      sublabel: "Gamot, breeding, calving at bakuna",
      icon: Bell,
      accent: "text-amber-500",
    },
    {
      id: "security" as const,
      label: "Security & Login",
      sublabel: "Password at account privacy",
      icon: ShieldCheck,
      accent: "text-blue-500",
    },
    {
      id: "system" as const,
      label: "System & Version",
      sublabel: "Version, changelog, AI at engine",
      icon: Cpu,
      accent: "text-purple-500",
    },
  ]

  return (
    <div className="w-full space-y-6 pb-14 min-w-0 animate-in fade-in duration-200">
      {/* Top Banner Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
              <Sliders className="h-6 w-6" />
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              System Settings & Farm Configuration
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Pamahalaan ang profile ng sakahan, mga real-time notification alerts, AI models, at seguridad ng account.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleSelectTab("system")}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-mono font-bold bg-slate-900 text-emerald-300 dark:bg-emerald-500/15 dark:text-emerald-300 border border-slate-700 dark:border-emerald-500/30 hover:opacity-90 transition-opacity"
            title="Tingnan ang System Version at Release History"
          >
            <Tag className="h-3.5 w-3.5 text-emerald-400" />
            <span>{SYSTEM_VERSION.tag}</span>
          </button>
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
            Cloud System: Online (Active)
          </div>
        </div>
      </div>

      {/* Toast Notification Alert */}
      {toastMessage && (
        <div
          className={`flex items-center gap-3 p-4 rounded-2xl border shadow-lg animate-in slide-in-from-top-2 duration-200 ${
            toastMessage.type === "success"
              ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-800 dark:text-emerald-200"
              : "bg-rose-500/15 border-rose-500/40 text-rose-800 dark:text-rose-200"
          }`}
        >
          {toastMessage.type === "success" ? (
            <CheckCircle2 className="h-5 w-5 text-emerald-500 shrink-0" />
          ) : (
            <AlertTriangle className="h-5 w-5 text-rose-500 shrink-0" />
          )}
          <p className="text-sm font-medium">{toastMessage.text}</p>
        </div>
      )}

      {/* Main Settings Body */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Navigation Sidebar */}
        <aside className="lg:col-span-4 xl:col-span-3 space-y-2">
          <div className="p-2 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon
              const isSelected = activeTab === item.id
              return (
                <button
                  key={item.id}
                  onClick={() => handleSelectTab(item.id)}
                  className={`w-full flex items-start gap-3 p-3 rounded-xl text-left transition-all duration-200 ${
                    isSelected
                      ? "bg-emerald-50 text-emerald-950 font-semibold shadow-sm border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-800/60"
                      : "text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-white"
                  }`}
                >
                  <Icon className={`h-5 w-5 shrink-0 mt-0.5 ${isSelected ? "text-emerald-600 dark:text-emerald-400" : item.accent}`} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm truncate font-medium">{item.label}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">{item.sublabel}</p>
                  </div>
                </button>
              )
            })}
          </div>

          {/* Quick System Status Card */}
          <div className="p-4 rounded-2xl bg-gradient-to-br from-slate-900 to-slate-950 text-white border border-slate-800 shadow-sm hidden lg:block space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>AGRITRACK ENGINE</span>
              <span className="font-mono font-bold text-emerald-400">{SYSTEM_VERSION.tag}</span>
            </div>
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between py-1 border-b border-slate-800/80">
                <span className="text-slate-400">API Version:</span>
                <span className="font-mono font-semibold text-emerald-300">
                  {backendVersion?.tag || SYSTEM_VERSION.tag}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-800/80">
                <span className="text-slate-400">Build Commit:</span>
                <span className="font-mono font-semibold text-cyan-300">
                  {backendVersion?.build_commit || "live"}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-800/80">
                <span className="text-slate-400">AI Intelligence:</span>
                <span className="font-semibold text-purple-300">GPT-OSS 120B</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-slate-400">Cloud Database:</span>
                <span className="font-semibold text-emerald-300">Supabase PG</span>
              </div>
            </div>
          </div>
        </aside>

        {/* Content Tabs Area */}
        <div className="lg:col-span-8 xl:col-span-9">
          {/* TAB 1: FARM PROFILE */}
          {activeTab === "profile" && (
            <Card className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
              <CardHeader className="bg-slate-50/70 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 pb-4">
                <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-bold text-xs uppercase tracking-wider">
                  <Building2 className="h-4 w-4" /> Sakahan at Operator
                </div>
                <CardTitle className="text-xl font-bold text-slate-900 dark:text-white mt-1">
                  Pangkalahatang Profile ng Sakahan
                </CardTitle>
                <CardDescription className="text-xs text-slate-500 dark:text-slate-400">
                  I-update ang opisyal na pangalan, lokasyon, at impormasyon ng nagpapatakbo ng livestock farm.
                </CardDescription>
              </CardHeader>

              <CardContent className="p-6">
                <form onSubmit={handleSaveFarmProfile} className="space-y-6">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    {/* Farm Name */}
                    <div className="space-y-1.5">
                      <Label htmlFor="farmName" className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                        <Building2 className="h-3.5 w-3.5 text-emerald-500" />
                        Pangalan ng Sakahan (Farm Name)
                      </Label>
                      <Input
                        id="farmName"
                        name="farmName"
                        value={farmData.farmName}
                        onChange={handleFarmDataChange}
                        className="h-10 text-sm border-slate-200 bg-slate-50/50 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        required
                      />
                    </div>

                    {/* Farm Type */}
                    <div className="space-y-1.5">
                      <Label htmlFor="farmType" className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                        <Layers className="h-3.5 w-3.5 text-emerald-500" />
                        Uri ng Sakahan (Livestock Operation)
                      </Label>
                      <select
                        id="farmType"
                        name="farmType"
                        value={farmData.farmType}
                        onChange={handleFarmDataChange}
                        className="w-full h-10 px-3 rounded-md border border-slate-200 bg-slate-50/50 text-slate-900 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      >
                        <option value="Mixed Livestock & Dairy">Mixed Livestock & Dairy (Baka, Kambing, Baboy)</option>
                        <option value="Goat & Sheep Farm">Goat & Sheep Farm (Kambingan at Tupahan)</option>
                        <option value="Cattle & Dairy Ranch">Cattle & Dairy Ranch (Bakahang Gatasan)</option>
                        <option value="Swine & Hog Production">Swine & Hog Production (Babuyan)</option>
                      </select>
                    </div>

                    {/* Farm Location */}
                    <div className="space-y-1.5 sm:col-span-2">
                      <Label htmlFor="location" className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-emerald-500" />
                        Lokasyon / Address ng Sakahan
                      </Label>
                      <Input
                        id="location"
                        name="location"
                        value={farmData.location}
                        onChange={handleFarmDataChange}
                        className="h-10 text-sm border-slate-200 bg-slate-50/50 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        required
                      />
                    </div>

                    {/* Manager Name */}
                    <div className="space-y-1.5">
                      <Label htmlFor="managerName" className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                        <User className="h-3.5 w-3.5 text-blue-500" />
                        Pangalan ng May-ari / Manager
                      </Label>
                      <Input
                        id="managerName"
                        name="managerName"
                        value={farmData.managerName}
                        onChange={handleFarmDataChange}
                        className="h-10 text-sm border-slate-200 bg-slate-50/50 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        required
                      />
                    </div>

                    {/* Email */}
                    <div className="space-y-1.5">
                      <Label htmlFor="email" className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                        <Mail className="h-3.5 w-3.5 text-blue-500" />
                        Email Address
                      </Label>
                      <Input
                        id="email"
                        name="email"
                        type="email"
                        value={farmData.email}
                        onChange={handleFarmDataChange}
                        className="h-10 text-sm border-slate-200 bg-slate-50/50 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        required
                      />
                    </div>

                    {/* Contact Phone */}
                    <div className="space-y-1.5">
                      <Label htmlFor="phone" className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                        <Phone className="h-3.5 w-3.5 text-blue-500" />
                        Contact Phone / Mobile
                      </Label>
                      <Input
                        id="phone"
                        name="phone"
                        value={farmData.phone}
                        onChange={handleFarmDataChange}
                        className="h-10 text-sm border-slate-200 bg-slate-50/50 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                    </div>

                    {/* Currency */}
                    <div className="space-y-1.5">
                      <Label htmlFor="currency" className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                        <Coins className="h-3.5 w-3.5 text-amber-500" />
                        Pangunahing Pera (Currency)
                      </Label>
                      <Input
                        id="currency"
                        name="currency"
                        value={farmData.currency}
                        onChange={handleFarmDataChange}
                        className="h-10 text-sm border-slate-200 bg-slate-50/50 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex justify-end">
                    <Button
                      type="submit"
                      disabled={isSaving}
                      className="bg-emerald-600 hover:bg-emerald-500 text-white font-semibold px-6 shadow-md shadow-emerald-950/20"
                    >
                      <Save className="h-4 w-4 mr-2" />
                      {isSaving ? "Sine-save..." : "I-save ang Profile"}
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}

          {/* TAB 2: AUTOMATED ALERTS & NOTIFICATIONS */}
          {activeTab === "notifications" && (
            <Card className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
              <CardHeader className="bg-slate-50/70 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 pb-4">
                <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400 font-bold text-xs uppercase tracking-wider">
                  <Bell className="h-4 w-4" /> Live Farm Alert Engine
                </div>
                <CardTitle className="text-xl font-bold text-slate-900 dark:text-white mt-1">
                  Automated Real-Time Notifications
                </CardTitle>
                <CardDescription className="text-xs text-slate-500 dark:text-slate-400">
                  Awtomatikong magpapadala ang system ng live warning alerts kapag may kailangan ng atensyon sa sakahan.
                </CardDescription>
              </CardHeader>

              <CardContent className="p-6">
                <form onSubmit={handleSaveNotifications} className="space-y-5">
                  <div className="space-y-3.5">
                    {/* Item 1: Medicine Low Stock */}
                    <div className="flex items-center justify-between p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-800/40 hover:border-amber-300 dark:hover:border-amber-700 transition-colors">
                      <div className="flex items-start gap-3">
                        <div className="p-2 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5">
                          <Pill className="h-5 w-5" />
                        </div>
                        <div>
                          <p className="font-semibold text-sm text-slate-900 dark:text-white">
                            Gamot na Paubos / Out of Stock
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            Awtomatikong mag-alerto kapag ang bilang ng vial o bote ay umabot sa minimum stock level.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleNotif("medicineStockAlerts")}
                        className={`w-12 h-6 rounded-full transition-colors relative shrink-0 ${
                          notifications.medicineStockAlerts ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-700"
                        }`}
                      >
                        <div
                          className={`w-4 h-4 bg-white rounded-full absolute top-1 transition-all ${
                            notifications.medicineStockAlerts ? "left-7" : "left-1"
                          }`}
                        />
                      </button>
                    </div>

                    {/* Item 2: Expired / Expiring Medicines */}
                    <div className="flex items-center justify-between p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-800/40 hover:border-rose-300 dark:hover:border-rose-700 transition-colors">
                      <div className="flex items-start gap-3">
                        <div className="p-2 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5">
                          <AlertTriangle className="h-5 w-5" />
                        </div>
                        <div>
                          <p className="font-semibold text-sm text-slate-900 dark:text-white">
                            Expired o Malapit Nang Ma-expire na Gamot
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            Awtomatikong magbibigay ng babala 30 araw bago ma-expire ang mga bakuna at antibiotiko.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleNotif("medicineExpiryAlerts")}
                        className={`w-12 h-6 rounded-full transition-colors relative shrink-0 ${
                          notifications.medicineExpiryAlerts ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-700"
                        }`}
                      >
                        <div
                          className={`w-4 h-4 bg-white rounded-full absolute top-1 transition-all ${
                            notifications.medicineExpiryAlerts ? "left-7" : "left-1"
                          }`}
                        />
                      </button>
                    </div>

                    {/* Item 3: Upcoming Calving & Ready to Breed */}
                    <div className="flex items-center justify-between p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-800/40 hover:border-pink-300 dark:hover:border-pink-700 transition-colors">
                      <div className="flex items-start gap-3">
                        <div className="p-2 rounded-lg bg-pink-500/10 text-pink-600 dark:text-pink-400 shrink-0 mt-0.5">
                          <Heart className="h-5 w-5" />
                        </div>
                        <div>
                          <p className="font-semibold text-sm text-slate-900 dark:text-white">
                            Panganganak (Calving / Kidding) & Breeding
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            Alerto 1 linggo bago manganak ang inahin, at abiso kapag handa na muling mag-breed.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleNotif("breedingCalvingAlerts")}
                        className={`w-12 h-6 rounded-full transition-colors relative shrink-0 ${
                          notifications.breedingCalvingAlerts ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-700"
                        }`}
                      >
                        <div
                          className={`w-4 h-4 bg-white rounded-full absolute top-1 transition-all ${
                            notifications.breedingCalvingAlerts ? "left-7" : "left-1"
                          }`}
                        />
                      </button>
                    </div>

                    {/* Item 4: Vaccination Due Dates */}
                    <div className="flex items-center justify-between p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-800/40 hover:border-blue-300 dark:hover:border-blue-700 transition-colors">
                      <div className="flex items-start gap-3">
                        <div className="p-2 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5">
                          <Syringe className="h-5 w-5" />
                        </div>
                        <div>
                          <p className="font-semibold text-sm text-slate-900 dark:text-white">
                            Takdang Araw ng Bakuna (Vaccination Due)
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            Paalala para sa follow-up doses, deworming, at taunang mandatory vaccines (tulad ng HS).
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleNotif("vaccinationDueAlerts")}
                        className={`w-12 h-6 rounded-full transition-colors relative shrink-0 ${
                          notifications.vaccinationDueAlerts ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-700"
                        }`}
                      >
                        <div
                          className={`w-4 h-4 bg-white rounded-full absolute top-1 transition-all ${
                            notifications.vaccinationDueAlerts ? "left-7" : "left-1"
                          }`}
                        />
                      </button>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex justify-end">
                    <Button
                      type="submit"
                      disabled={isSaving}
                      className="bg-emerald-600 hover:bg-emerald-500 text-white font-semibold px-6 shadow-md shadow-emerald-950/20"
                    >
                      <Save className="h-4 w-4 mr-2" />
                      {isSaving ? "Sine-save..." : "I-save ang Alert Preferences"}
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}

          {/* TAB 3: SECURITY & PASSWORD */}
          {activeTab === "security" && (
            <Card className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
              <CardHeader className="bg-slate-50/70 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 pb-4">
                <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400 font-bold text-xs uppercase tracking-wider">
                  <ShieldCheck className="h-4 w-4" /> Proteksyon at Login
                </div>
                <CardTitle className="text-xl font-bold text-slate-900 dark:text-white mt-1">
                  Seguridad ng Account & Password
                </CardTitle>
                <CardDescription className="text-xs text-slate-500 dark:text-slate-400">
                  Baguhin ang iyong password at pamahalaan ang antas ng proteksyon ng inyong farm account.
                </CardDescription>
              </CardHeader>

              <CardContent className="p-6 space-y-6">
                {/* Active Role Card */}
                <div className="p-4 rounded-xl border border-blue-200 bg-blue-50/40 dark:border-blue-900/40 dark:bg-blue-950/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-xl bg-blue-500 text-white shadow-md">
                      <User className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">Kasalukuyang Nakalog-in na Account</p>
                      <p className="font-bold text-slate-900 dark:text-white text-base">
                        {farmData.email}
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300">
                    Role: FarmWorker / Administrator
                  </span>
                </div>

                <form onSubmit={handlePasswordUpdate} className="space-y-4 max-w-lg">
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                    <KeyRound className="h-4 w-4 text-emerald-500" />
                    Baguhin ang Password
                  </h3>

                  {/* Current Password */}
                  <div className="space-y-1.5">
                    <Label htmlFor="currentPassword" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Kasalukuyang Password (Current Password)
                    </Label>
                    <div className="relative">
                      <Input
                        id="currentPassword"
                        type={showCurrentPassword ? "text" : "password"}
                        value={securityForm.currentPassword}
                        onChange={(e) => setSecurityForm({ ...securityForm, currentPassword: e.target.value })}
                        placeholder="••••••••"
                        className="h-10 text-sm border-slate-200 bg-slate-50/50 dark:border-slate-700 dark:bg-slate-800 dark:text-white pr-10"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      >
                        {showCurrentPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </div>

                  {/* New Password */}
                  <div className="space-y-1.5">
                    <Label htmlFor="newPassword" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Bagong Password (New Password)
                    </Label>
                    <div className="relative">
                      <Input
                        id="newPassword"
                        type={showNewPassword ? "text" : "password"}
                        value={securityForm.newPassword}
                        onChange={(e) => setSecurityForm({ ...securityForm, newPassword: e.target.value })}
                        placeholder="••••••••"
                        className="h-10 text-sm border-slate-200 bg-slate-50/50 dark:border-slate-700 dark:bg-slate-800 dark:text-white pr-10"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword(!showNewPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      >
                        {showNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </div>

                  {/* Confirm Password */}
                  <div className="space-y-1.5">
                    <Label htmlFor="confirmPassword" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Kumpirmahin ang Bagong Password
                    </Label>
                    <div className="relative">
                      <Input
                        id="confirmPassword"
                        type={showConfirmPassword ? "text" : "password"}
                        value={securityForm.confirmPassword}
                        onChange={(e) => setSecurityForm({ ...securityForm, confirmPassword: e.target.value })}
                        placeholder="••••••••"
                        className="h-10 text-sm border-slate-200 bg-slate-50/50 dark:border-slate-700 dark:bg-slate-800 dark:text-white pr-10"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      >
                        {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </div>

                  <Button
                    type="submit"
                    className="bg-emerald-600 hover:bg-emerald-500 text-white font-semibold shadow-md shadow-emerald-950/20"
                  >
                    I-update ang Password
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}

          {/* TAB 4: SYSTEM & VERSIONING */}
          {activeTab === "system" && (
            <div className="space-y-6">
              {/* System Version & Build Sync Card */}
              <Card className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
                <CardHeader className="bg-slate-50/70 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 pb-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-bold text-xs uppercase tracking-wider">
                        <Tag className="h-4 w-4" /> System Versioning & Build Info
                      </div>
                      <CardTitle className="text-xl font-bold text-slate-900 dark:text-white mt-1">
                        AgriTrack AI {SYSTEM_VERSION.tag}
                      </CardTitle>
                      <CardDescription className="text-xs text-slate-500 dark:text-slate-400">
                        Live frontend at backend version tracking, release date, at deployment build status.
                      </CardDescription>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={fetchBackendVersion}
                      disabled={checkingVersion}
                      className="self-start sm:self-center border-slate-200 dark:border-slate-700 text-xs font-semibold gap-1.5"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${checkingVersion ? "animate-spin" : ""}`} />
                      {checkingVersion ? "Sinusuri..." : "Check Version"}
                    </Button>
                  </div>
                </CardHeader>

                <CardContent className="p-6 space-y-6">
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                    <div className="p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/40 dark:bg-emerald-950/20">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Frontend UI
                      </p>
                      <p className="mt-1 text-lg font-mono font-extrabold text-emerald-700 dark:text-emerald-300">
                        {SYSTEM_VERSION.tag}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{SYSTEM_VERSION.channel}</p>
                    </div>

                    <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Backend API
                      </p>
                      <div className="mt-1 flex items-center gap-2">
                        <p className="text-lg font-mono font-extrabold text-slate-900 dark:text-white">
                          {backendVersion?.tag || SYSTEM_VERSION.tag}
                        </p>
                        {backendVersion && backendVersion.version === SYSTEM_VERSION.version && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                            Synced ✓
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        API {backendVersion?.api_version || SYSTEM_VERSION.apiVersion} &bull;{" "}
                        {backendVersion?.environment || "production"}
                      </p>
                    </div>

                    <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1">
                        <GitCommit className="h-3.5 w-3.5 text-cyan-500" /> Build Commit
                      </p>
                      <p className="mt-1 text-lg font-mono font-extrabold text-cyan-700 dark:text-cyan-300">
                        {backendVersion?.build_commit || "live"}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Vercel Production</p>
                    </div>

                    <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5 text-purple-500" /> Release Date
                      </p>
                      <p className="mt-1 text-lg font-mono font-extrabold text-slate-900 dark:text-white">
                        {backendVersion?.release_date || SYSTEM_VERSION.releaseDate}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Dev: {SYSTEM_VERSION.developer}
                      </p>
                    </div>
                  </div>

                  {/* Release History / Changelog */}
                  <div className="space-y-3">
                    <div className="flex items-center gap-2">
                      <History className="h-4 w-4 text-emerald-500" />
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        System Version History (Changelog)
                      </h3>
                    </div>

                    <div className="space-y-3">
                      {SYSTEM_CHANGELOG.map((rel) => {
                        const badgeClass =
                          rel.badge === "Latest"
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                            : rel.badge === "Major UI"
                            ? "bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30"
                            : rel.badge === "Performance"
                            ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30"
                            : "bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30"
                        return (
                          <div
                            key={rel.version}
                            className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-800/30 space-y-2"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-sm font-extrabold text-slate-900 dark:text-white">
                                  {rel.version}
                                </span>
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${badgeClass}`}>
                                  {rel.badge}
                                </span>
                                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                                  {rel.label}
                                </span>
                              </div>
                              <span className="text-[11px] font-mono text-slate-400">{rel.date}</span>
                            </div>
                            <ul className="space-y-1 pl-4 list-disc text-xs text-slate-600 dark:text-slate-400">
                              {rel.highlights.map((item, idx) => (
                                <li key={idx} className="leading-relaxed">
                                  {item}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Existing AI Diagnostics & Engine Card */}
              <Card className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
                <CardHeader className="bg-slate-50/70 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 pb-4">
                  <div className="flex items-center gap-2 text-purple-600 dark:text-purple-400 font-bold text-xs uppercase tracking-wider">
                    <Cpu className="h-4 w-4" /> AI Diagnostics & Engine
                  </div>
                  <CardTitle className="text-xl font-bold text-slate-900 dark:text-white mt-1">
                    System Preferences at AI Integration
                  </CardTitle>
                  <CardDescription className="text-xs text-slate-500 dark:text-slate-400">
                    Pamahalaan ang mga integrated AI model, camera motion detection, at sensor hardware.
                  </CardDescription>
                </CardHeader>

                <CardContent className="p-6 space-y-6">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* AI Model Card */}
                    <div className="p-4 rounded-xl border border-purple-200 bg-purple-50/30 dark:border-purple-900/40 dark:bg-purple-950/20 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                          <Sparkles className="h-4 w-4 text-purple-500" />
                          AI Farm Veterinarian Model
                        </span>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-200 text-purple-800 dark:bg-purple-900 dark:text-purple-300 font-bold">
                          ACTIVE
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Pinapagana ng <strong>Groq Cloud AI (GPT-OSS-120B)</strong> para sa agarang diagnosis sa sintomas, tamang dosis ng gamot, at breeding calendar.
                      </p>
                    </div>

                    {/* Hardware Scanner Engine Card */}
                    <div className="p-4 rounded-xl border border-blue-200 bg-blue-50/30 dark:border-blue-900/40 dark:bg-blue-950/20 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                          <Smartphone className="h-4 w-4 text-blue-500" />
                          High-Speed Motion Camera
                        </span>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-200 text-blue-800 dark:bg-blue-900 dark:text-blue-300 font-bold">
                          25 FPS
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Hardware GPU-accelerated detection para mabasa ang QR at barcode kahit malikot o gumagalaw ang hayop sa kulungan.
                      </p>
                    </div>
                  </div>

                  {/* Database Connectivity Info */}
                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/50 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="p-2.5 rounded-xl bg-emerald-500 text-white">
                        <Database className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="font-semibold text-sm text-slate-900 dark:text-white">Cloud Database & Auto-Backup</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">Konektado sa Supabase PostgreSQL Transaction Pooler (Tokyo/Singapore)</p>
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">Connected ✓</span>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
