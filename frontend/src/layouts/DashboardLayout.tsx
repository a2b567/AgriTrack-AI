import { useState, useEffect } from "react"
import { Link, useLocation, useNavigate, Outlet } from "react-router-dom"
import { 
  Tractor, LayoutDashboard, QrCode, Settings, LogOut, Syringe, Heart, Wheat, 
  Sun, Moon, DollarSign, Bell, Menu, X, Pill, AlertTriangle, CheckCheck, Sparkles, ChevronRight, PanelLeftClose, PanelLeft 
} from "lucide-react"
import AIChatWidget from "@/components/AIChatWidget"
import api from "@/services/api"
import { SYSTEM_VERSION } from "@/config/version"

export default function DashboardLayout() {
  const location = useLocation()
  const navigate = useNavigate()
  const [isDarkMode, setIsDarkMode] = useState(() => {
    if (typeof window === "undefined") return false
    return localStorage.theme === 'dark' || (!('theme' in localStorage) && window.matchMedia('(prefers-color-scheme: dark)').matches)
  })
  const [notifications, setNotifications] = useState<any[]>([])
  const [showNotifications, setShowNotifications] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [isCollapsed, setIsCollapsed] = useState(false)

  const fetchNotifications = async () => {
    try {
      const res = await api.get("/notifications/")
      setNotifications(Array.isArray(res.data) ? res.data : [])
    } catch {
      console.error("Failed to fetch notifications")
    }
  }

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark')
    } else {
      document.documentElement.classList.remove('dark')
    }
    
    fetchNotifications()
    const interval = setInterval(fetchNotifications, 30000)
    return () => clearInterval(interval)
  }, [isDarkMode])

  // Close sidebar when route changes (mobile nav)
  useEffect(() => {
    setSidebarOpen(false)
  }, [location.pathname])

  const markAllAsRead = async () => {
    try {
      await api.put("/notifications/read-all")
      fetchNotifications()
    } catch {
      console.error("Failed to mark all as read")
    }
  }

  const handleNotificationClick = async (n: any) => {
    try {
      await api.put(`/notifications/${n.id}/read`)
      fetchNotifications()
      setShowNotifications(false)

      const title = (n.title || "").toLowerCase()
      if (title.includes("gamot") || title.includes("stock") || title.includes("expire") || title.includes("medicine")) {
        navigate("/medicine-stock")
      } else if (title.includes("manganak") || title.includes("panganganak") || title.includes("breed") || title.includes("pregnancy") || title.includes("buntis")) {
        navigate("/breeding")
      } else if (title.includes("bakuna") || title.includes("vaccine")) {
        navigate("/vaccinations")
      } else if (title.includes("pakain") || title.includes("feed")) {
        navigate("/feed")
      } else {
        navigate("/livestock")
      }
    } catch {
      console.error("Failed to handle notification click")
    }
  }

  const getNotificationMeta = (title: string) => {
    const t = (title || "").toLowerCase()
    if (t.includes("out of stock") || t.includes("expired") || t.includes("overdue")) {
      return {
        badgeClass: "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30",
        icon: AlertTriangle,
        tag: "URGENT",
        iconBg: "bg-rose-500/10 text-rose-500",
      }
    }
    if (t.includes("paubos") || t.includes("malapit nang ma-expire")) {
      return {
        badgeClass: "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30",
        icon: Pill,
        tag: "GAMOT",
        iconBg: "bg-amber-500/10 text-amber-500",
      }
    }
    if (t.includes("manganganak") || t.includes("calving") || t.includes("buntis")) {
      return {
        badgeClass: "bg-pink-500/15 text-pink-600 dark:text-pink-400 border-pink-500/30",
        icon: Heart,
        tag: "PANGANGANAK",
        iconBg: "bg-pink-500/10 text-pink-500",
      }
    }
    if (t.includes("ready for breeding") || t.includes("breeding") || t.includes("pregnancy check")) {
      return {
        badgeClass: "bg-purple-500/15 text-purple-600 dark:text-purple-400 border-purple-500/30",
        icon: Sparkles,
        tag: "PAGPAPALAHI",
        iconBg: "bg-purple-500/10 text-purple-400",
      }
    }
    if (t.includes("bakuna") || t.includes("vaccine")) {
      return {
        badgeClass: "bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30",
        icon: Syringe,
        tag: "BAKUNA",
        iconBg: "bg-blue-500/10 text-blue-400",
      }
    }
    return {
      badgeClass: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30",
      icon: Bell,
      tag: "ALERTO",
      iconBg: "bg-emerald-500/10 text-emerald-400",
    }
  }

  const toggleDarkMode = () => {
    if (isDarkMode) {
      document.documentElement.classList.remove('dark')
      localStorage.theme = 'light'
      setIsDarkMode(false)
    } else {
      document.documentElement.classList.add('dark')
      localStorage.theme = 'dark'
      setIsDarkMode(true)
    }
  }

  const handleSignOut = () => {
    localStorage.removeItem("token")
    localStorage.removeItem("user")
    navigate("/login")
  }

  const menuItems = [
    { label: "Dashboard", path: "/dashboard", icon: LayoutDashboard },
    { label: "Livestock", path: "/livestock", icon: Tractor },
    { label: "Medicine Stock", path: "/medicines", icon: Pill },
    { label: "Medical & Health", path: "/vaccinations", icon: Syringe },
    { label: "Breeding", path: "/breeding", icon: Heart },
    { label: "Feed Management", path: "/feed", icon: Wheat },
    { label: "Finance", path: "/finance", icon: DollarSign },
  ]

  const secondaryMenuItems = [
    { label: "Scanner", path: "/scanner", icon: QrCode },
    { label: "Settings", path: "/settings", icon: Settings },
  ]

  return (
    <div className={`flex h-screen overflow-hidden transition-colors duration-300 ${isDarkMode ? "bg-slate-950 text-slate-50" : "bg-[radial-gradient(circle_at_top,_#f0fdf4,_#f8fafc_35%,_#edf6f0_100%)] text-slate-900"}`}>
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/60 z-30 md:hidden backdrop-blur-sm"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside className={`
        fixed md:relative inset-y-0 left-0 z-40
        ${isCollapsed ? "md:w-20" : "md:w-64"} w-64 flex flex-col border-r border-emerald-800/20 text-emerald-50
        transform transition-all duration-300 ease-in-out shrink-0
        ${isDarkMode ? "bg-[linear-gradient(180deg,#062f2e_0%,#021a1d_100%)] shadow-[0_0_40px_rgba(16,185,129,0.18)]" : "bg-[linear-gradient(180deg,#0d4b46_0%,#0a3637_100%)] shadow-[0_0_35px_rgba(7,89,133,0.12)]"}
        ${sidebarOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"}
      `}>
        <div className="p-4 sm:p-5 flex items-center justify-between gap-2 border-b border-emerald-100/10">
          <div className="flex items-center gap-3 min-w-0">
            <div className="bg-emerald-500 p-2 rounded-lg shadow-lg shadow-emerald-600/30 shrink-0">
              <Tractor className="h-6 w-6 text-white" />
            </div>
            {!isCollapsed && <h1 className="text-xl font-bold tracking-tight truncate">AgriTrack AI</h1>}
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="md:hidden text-emerald-200 hover:text-white p-1 rounded-lg hover:bg-white/10"
            aria-label="Close menu"
          >
            <X className="h-5 w-5" />
          </button>
          <button
            onClick={() => setIsCollapsed(!isCollapsed)}
            className="hidden md:flex text-emerald-200 hover:text-white p-1.5 rounded-lg hover:bg-white/10 transition-colors"
            title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {isCollapsed ? <PanelLeft className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
        </div>

        <nav className="flex-1 px-3 space-y-1.5 mt-3 overflow-y-auto">
          {menuItems.map((item) => (
            <Link
              key={item.path}
              to={item.path}
              title={isCollapsed ? item.label : undefined}
              className={`flex items-center ${isCollapsed ? "justify-center px-2" : "px-3.5"} py-2.5 rounded-xl transition-all duration-200 ${
                location.pathname === item.path
                  ? "bg-emerald-400/15 text-emerald-200 font-medium border border-emerald-300/25 shadow-inner shadow-emerald-950/30"
                  : "text-emerald-100/80 hover:bg-white/5 hover:text-white"
              }`}
            >
              <item.icon className="h-5 w-5 shrink-0" />
              {!isCollapsed && <span className="ml-3 truncate">{item.label}</span>}
            </Link>
          ))}

          <div className="pt-3 mt-2 border-t border-emerald-100/10">
            {!isCollapsed && (
              <div className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-200/60">
                Operations
              </div>
            )}
            {secondaryMenuItems.map((item) => (
              <Link
                key={item.path}
                to={item.path}
                title={isCollapsed ? item.label : undefined}
                className={`flex items-center ${isCollapsed ? "justify-center px-2" : "px-3.5"} py-2.5 rounded-xl transition-all duration-200 ${
                  location.pathname === item.path
                    ? "bg-emerald-400/15 text-emerald-200 font-medium border border-emerald-300/25 shadow-inner shadow-emerald-950/30"
                    : "text-emerald-100/80 hover:bg-white/5 hover:text-white"
                }`}
              >
                <item.icon className="h-5 w-5 shrink-0" />
                {!isCollapsed && <span className="ml-3 truncate">{item.label}</span>}
              </Link>
            ))}
          </div>
        </nav>

        <div className="p-3 border-t border-emerald-100/10 flex flex-col gap-1.5">
          <button
            onClick={toggleDarkMode}
            title={isCollapsed ? (isDarkMode ? "Light Mode" : "Dark Mode") : undefined}
            className={`flex items-center ${isCollapsed ? "justify-center px-2" : "px-3.5"} py-2.5 w-full rounded-xl text-emerald-100/80 hover:bg-white/5 hover:text-white transition-colors`}
          >
            {isDarkMode ? <Sun className="h-5 w-5 shrink-0" /> : <Moon className="h-5 w-5 shrink-0" />}
            {!isCollapsed && <span className="ml-3 truncate">{isDarkMode ? "Light Mode" : "Dark Mode"}</span>}
          </button>

          <button
            onClick={handleSignOut}
            title={isCollapsed ? "Sign Out" : undefined}
            className={`flex items-center ${isCollapsed ? "justify-center px-2" : "px-3.5"} py-2.5 w-full rounded-xl text-emerald-100/80 hover:bg-white/5 hover:text-white transition-colors`}
          >
            <LogOut className="h-5 w-5 shrink-0" />
            {!isCollapsed && <span className="ml-3 truncate">Sign Out</span>}
          </button>

          {!isCollapsed ? (
            <div className="pt-2 mt-1 border-t border-emerald-100/10 flex flex-col items-center gap-1.5">
              <p className="text-[8px] uppercase tracking-[0.2em] text-emerald-100/70 text-center">
                DEV: {SYSTEM_VERSION.developer}
              </p>
              <Link
                to="/settings?tab=system"
                title="Tingnan ang System Version at Release History"
                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-emerald-400/15 text-emerald-200 border border-emerald-300/25 hover:bg-emerald-400/25 hover:text-white transition-colors"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                <span>System {SYSTEM_VERSION.tag}</span>
              </Link>
            </div>
          ) : (
            <div className="pt-2 mt-1 border-t border-emerald-100/10 flex justify-center">
              <Link
                to="/settings?tab=system"
                title={`AgriTrack AI ${SYSTEM_VERSION.tag} — Release History`}
                className="px-1.5 py-0.5 rounded-md text-[9px] font-mono font-bold bg-emerald-400/15 text-emerald-200 border border-emerald-300/25 hover:bg-emerald-400/25 hover:text-white transition-colors"
              >
                {SYSTEM_VERSION.tag}
              </Link>
            </div>
          )}
        </div>
      </aside>

      <main className="flex-1 flex flex-col h-screen overflow-hidden relative min-w-0">
        <header className={`h-16 md:h-20 border-b px-4 md:px-8 flex items-center justify-between z-10 shrink-0 backdrop-blur-sm transition-colors ${isDarkMode ? "bg-slate-950/90 border-slate-700/90" : "bg-white/80 border-slate-200 shadow-sm"}`}>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className={`md:hidden p-2 rounded-lg transition-colors ${isDarkMode ? "text-slate-300 hover:bg-slate-700" : "text-slate-500 hover:bg-slate-100"}`}
              aria-label="Open menu"
            >
              <Menu className="h-6 w-6" />
            </button>
            <h1 className={`text-lg md:text-2xl font-semibold truncate ${isDarkMode ? "text-white" : "text-slate-800"}`}>
              {menuItems.find(item => item.path === location.pathname)?.label || 
               secondaryMenuItems.find(item => item.path === location.pathname)?.label || 
               (location.pathname.startsWith("/livestock/") ? "Animal Profile" : "Platform")}
            </h1>
          </div>

          <div className="flex items-center gap-3 md:gap-6">
            <div className="relative">
              <button
                onClick={() => setShowNotifications(!showNotifications)}
                className={`relative p-2 rounded-xl transition-all focus:outline-none ${
                  showNotifications
                    ? "bg-emerald-500/10 text-emerald-500"
                    : isDarkMode
                    ? "text-slate-300 hover:text-white hover:bg-slate-800"
                    : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                }`}
                aria-label="Notifications"
                title="Notifications"
              >
                <Bell className="h-6 w-6" />
                {notifications.length > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white shadow-md animate-pulse">
                    {notifications.length > 9 ? "9+" : notifications.length}
                  </span>
                )}
              </button>

              {showNotifications && (
                <div className={`absolute right-0 mt-2 w-[min(24rem,calc(100vw-2rem))] rounded-2xl shadow-2xl border overflow-hidden z-50 animate-in slide-in-from-top-2 duration-150 ${
                  isDarkMode ? "bg-slate-900 border-slate-700/80" : "bg-white border-slate-200"
                }`}>
                  <div className={`p-4 border-b flex items-center justify-between ${
                    isDarkMode ? "bg-slate-950 border-slate-800" : "bg-slate-50 border-slate-200"
                  }`}>
                    <div className="flex items-center gap-2">
                      <h3 className={`font-bold text-sm sm:text-base ${isDarkMode ? "text-white" : "text-slate-900"}`}>
                        Mga Alerto at Paalala
                      </h3>
                      {notifications.length > 0 && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-500/15 text-rose-500 border border-rose-500/30">
                          {notifications.length} bago
                        </span>
                      )}
                    </div>
                    {notifications.length > 0 && (
                      <button
                        onClick={markAllAsRead}
                        className="flex items-center gap-1 text-xs font-semibold text-emerald-500 hover:text-emerald-400 transition-colors"
                        title="Mark all as read"
                      >
                        <CheckCheck className="h-3.5 w-3.5" />
                        Basahin Lahat
                      </button>
                    )}
                  </div>

                  <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                    {notifications.length === 0 ? (
                      <div className="p-8 text-center">
                        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-500">
                          <CheckCheck className="h-6 w-6" />
                        </div>
                        <p className={`text-sm font-semibold ${isDarkMode ? "text-slate-300" : "text-slate-700"}`}>
                          Walang bagong alerto
                        </p>
                        <p className={`text-xs mt-1 ${isDarkMode ? "text-slate-500" : "text-slate-400"}`}>
                          Ligtas at updated ang stock ng gamot, breeding cycles, at kalusugan ng hayop.
                        </p>
                      </div>
                    ) : (
                      notifications.map((n) => {
                        const meta = getNotificationMeta(n.title)
                        const Icon = meta.icon
                        return (
                          <div
                            key={n.id}
                            className={`p-3.5 transition-all cursor-pointer group flex items-start gap-3 ${
                              isDarkMode
                                ? "hover:bg-slate-800/70 active:bg-slate-800"
                                : "hover:bg-slate-50 active:bg-slate-100"
                            }`}
                            onClick={() => handleNotificationClick(n)}
                          >
                            <div className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${meta.iconBg}`}>
                              <Icon className="h-4 w-4" />
                            </div>

                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-1 mb-1">
                                <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold tracking-wider uppercase border ${meta.badgeClass}`}>
                                  {meta.tag}
                                </span>
                                <span className="text-[10px] text-slate-400">
                                  I-click para buksan
                                </span>
                              </div>
                              <p className={`text-xs sm:text-sm font-semibold line-clamp-1 group-hover:text-emerald-500 transition-colors ${
                                isDarkMode ? "text-slate-100" : "text-slate-900"
                              }`}>
                                {n.title}
                              </p>
                              <p className={`text-[11px] sm:text-xs mt-1 line-clamp-2 leading-relaxed ${
                                isDarkMode ? "text-slate-400" : "text-slate-600"
                              }`}>
                                {n.message}
                              </p>
                              <div className="mt-2 flex items-center justify-between text-[10px]">
                                <span className="text-emerald-500 font-medium flex items-center gap-1">
                                  Tingnan ang detalye <ChevronRight className="h-3 w-3 inline" />
                                </span>
                              </div>
                            </div>
                          </div>
                        )
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            {(() => {
              let userInitial = "U"
              let userPic = ""
              let userTitle = "Account"
              try {
                const raw = localStorage.getItem("user")
                if (raw) {
                  const u = JSON.parse(raw)
                  const name = `${u.first_name || ""} ${u.last_name || ""}`.trim()
                  if (name) userInitial = name[0].toUpperCase()
                  else if (u.email) userInitial = u.email[0].toUpperCase()
                  if (u.picture) userPic = u.picture
                  userTitle = name ? `${name} (${u.email || ""})` : u.email || "Account"
                }
              } catch {}
              return userPic ? (
                <img
                  src={userPic}
                  alt={userTitle}
                  title={userTitle}
                  referrerPolicy="no-referrer"
                  className="h-9 w-9 md:h-10 md:w-10 rounded-full object-cover border-2 border-emerald-400 shadow-sm"
                />
              ) : (
                <div
                  title={userTitle}
                  className={`h-9 w-9 md:h-10 md:w-10 rounded-full flex items-center justify-center font-bold border-2 text-sm ${isDarkMode ? "bg-emerald-500/20 text-emerald-300 border-emerald-400" : "bg-emerald-100 text-emerald-800 border-emerald-500"}`}
                >
                  {userInitial}
                </div>
              )
            })()}
          </div>
        </header>

        <div className={`flex-1 min-w-0 overflow-auto p-3 sm:p-4 md:p-8 ${isDarkMode ? "bg-slate-950/80" : "bg-slate-50/70"}`}>
          <Outlet />
        </div>

        <AIChatWidget />
      </main>
    </div>
  )
}
