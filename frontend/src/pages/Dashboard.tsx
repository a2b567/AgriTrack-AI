import { useEffect, useState, useRef } from "react"
import { useNavigate } from "react-router-dom"
import api from "@/services/api"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Tractor, Syringe, Heart, Wheat, TrendingUp, Download, AlertTriangle, Pill, X, ChevronRight, Bell, Sparkles } from "lucide-react"
import { PieChart, Pie, Cell, Tooltip as RechartsTooltip, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid } from 'recharts'
import { Button } from "@/components/ui/button"
import html2canvas from "html2canvas"
import jsPDF from "jspdf"

export default function Dashboard() {
  const navigate = useNavigate()
  const [stats, setStats] = useState<any>(() => {
    try {
      const cached = sessionStorage.getItem("agritrack_dashboard_stats")
      return cached ? JSON.parse(cached) : null
    } catch {
      return null
    }
  })
  const [alerts, setAlerts] = useState<any[]>(() => {
    try {
      const cached = sessionStorage.getItem("agritrack_dashboard_alerts")
      return cached ? JSON.parse(cached) : []
    } catch {
      return []
    }
  })
  const [loading, setLoading] = useState<boolean>(() => {
    try {
      return !sessionStorage.getItem("agritrack_dashboard_stats")
    } catch {
      return true
    }
  })
  const [isExporting, setIsExporting] = useState(false)
  const dashboardRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let isMounted = true

    // Fetch stats and alerts independently so slow alerts never block dashboard rendering
    const fetchStats = async () => {
      try {
        const res = await api.get("/analytics/dashboard")
        if (isMounted && res.data) {
          setStats(res.data)
          try {
            sessionStorage.setItem("agritrack_dashboard_stats", JSON.stringify(res.data))
          } catch {
            // ignore session storage quota errors
          }
        }
      } catch (error) {
        console.error("Failed to fetch dashboard stats", error)
      } finally {
        if (isMounted) {
          setLoading(false)
        }
      }
    }

    const fetchAlerts = async () => {
      try {
        const res = await api.get("/notifications/")
        if (isMounted && Array.isArray(res.data)) {
          setAlerts(res.data)
          try {
            sessionStorage.setItem("agritrack_dashboard_alerts", JSON.stringify(res.data))
          } catch {
            // ignore
          }
        }
      } catch (error) {
        console.error("Failed to fetch notifications", error)
      }
    }

    fetchStats()
    fetchAlerts()

    return () => {
      isMounted = false
    }
  }, [])

  const dismissAlert = async (id: number) => {
    try {
      await api.put(`/notifications/${id}/read`)
      setAlerts((prev) => prev.filter((a) => a.id !== id))
    } catch {
      console.error("Failed to dismiss alert")
    }
  }

  const navigateAlertTarget = (title: string) => {
    const t = (title || "").toLowerCase()
    if (t.includes("gamot") || t.includes("stock") || t.includes("expire") || t.includes("medicine")) {
      navigate("/medicine-stock")
    } else if (t.includes("manganak") || t.includes("panganganak") || t.includes("breed") || t.includes("pregnancy") || t.includes("buntis")) {
      navigate("/breeding")
    } else if (t.includes("bakuna") || t.includes("vaccine")) {
      navigate("/vaccinations")
    } else if (t.includes("pakain") || t.includes("feed")) {
      navigate("/feed")
    } else {
      navigate("/livestock")
    }
  }

  const getAlertCardTheme = (title: string) => {
    const t = (title || "").toLowerCase()
    if (t.includes("out of stock") || t.includes("expired") || t.includes("overdue")) {
      return {
        cardBorder: "border-rose-500/40 bg-rose-50/50 dark:bg-rose-950/20",
        iconBg: "bg-rose-500/15 text-rose-500",
        icon: AlertTriangle,
        tag: "URGENT",
        btnClass: "bg-rose-600 hover:bg-rose-500 text-white",
      }
    }
    if (t.includes("paubos") || t.includes("malapit nang ma-expire")) {
      return {
        cardBorder: "border-amber-500/40 bg-amber-50/50 dark:bg-amber-950/20",
        iconBg: "bg-amber-500/15 text-amber-500",
        icon: Pill,
        tag: "GAMOT",
        btnClass: "bg-amber-600 hover:bg-amber-500 text-white",
      }
    }
    if (t.includes("manganganak") || t.includes("calving") || t.includes("buntis")) {
      return {
        cardBorder: "border-pink-500/40 bg-pink-50/50 dark:bg-pink-950/20",
        iconBg: "bg-pink-500/15 text-pink-500",
        icon: Heart,
        tag: "PANGANGANAK",
        btnClass: "bg-pink-600 hover:bg-pink-500 text-white",
      }
    }
    if (t.includes("ready for breeding") || t.includes("breeding")) {
      return {
        cardBorder: "border-purple-500/40 bg-purple-50/50 dark:bg-purple-950/20",
        iconBg: "bg-purple-500/15 text-purple-400",
        icon: Sparkles,
        tag: "PAGPAPALAHI",
        btnClass: "bg-purple-600 hover:bg-purple-500 text-white",
      }
    }
    return {
      cardBorder: "border-blue-500/40 bg-blue-50/50 dark:bg-blue-950/20",
      iconBg: "bg-blue-500/15 text-blue-400",
      icon: Syringe,
      tag: "BAKUNA",
      btnClass: "bg-blue-600 hover:bg-blue-500 text-white",
    }
  }

  const exportPDF = async () => {
    if (!dashboardRef.current) return
    setIsExporting(true)
    
    try {
      const canvas = await html2canvas(dashboardRef.current, { scale: 2 })
      const imgData = canvas.toDataURL('image/png')
      const pdf = new jsPDF('p', 'mm', 'a4')
      const pdfWidth = pdf.internal.pageSize.getWidth()
      const pdfHeight = (canvas.height * pdfWidth) / canvas.width
      
      pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight)
      pdf.save('agritrack_dashboard_report.pdf')
    } catch (err) {
      console.error("Failed to export PDF", err)
      alert("Error exporting PDF. Please try again.")
    } finally {
      setIsExporting(false)
    }
  }

  if (loading && !stats) return <div className="p-8 text-center text-slate-500">Loading dashboard data...</div>
  if (!stats) return <div className="p-8 text-center text-slate-500">Failed to load dashboard.</div>

  const getStatusColor = (statusName: string, index: number) => {
    const s = (statusName || "").toLowerCase()
    if (s.includes("pregnant") || s.includes("buntis")) return "#a855f7" // Purple for pregnant
    if (s.includes("healthy") || s.includes("malusog")) return "#10b981" // Emerald
    if (s.includes("barako")) return "#f59e0b" // Amber
    if (s.includes("for breeding") || s.includes("palahian")) return "#3b82f6" // Blue
    if (s.includes("nagpapasuso") || s.includes("lactating")) return "#ec4899" // Pink
    if (s.includes("bisiro")) return "#06b6d4" // Cyan
    if (s.includes("pambenta")) return "#eab308" // Yellow
    if (s.includes("sick") || s.includes("sakit")) return "#f43f5e" // Rose
    if (s.includes("treatment") || s.includes("ginagamot")) return "#f97316" // Orange
    if (s.includes("sold")) return "#6366f1" // Indigo
    if (s.includes("deceased") || s.includes("dead")) return "#64748b" // Slate
    const fallbackColors = ['#10b981', '#a855f7', '#f59e0b', '#3b82f6', '#f43f5e', '#ec4899', '#06b6d4']
    return fallbackColors[index % fallbackColors.length]
  }

  return (
    <div className="space-y-6 relative min-w-0">
      <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <div className="min-w-0">
          <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-100">Farm Overview</h2>
          <p className="text-slate-500 dark:text-slate-400">At-a-glance analytics and key performance indicators.</p>
        </div>
        <Button
          onClick={exportPDF}
          disabled={isExporting}
          className="w-full sm:w-auto bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-950/30"
        >
          <Download className="mr-2 h-4 w-4" />
          {isExporting ? "Exporting..." : "Export PDF"}
        </Button>
      </div>

      {/* Live Farm Alerts & Notifications Section */}
      {alerts.length > 0 && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/60 p-4 backdrop-blur-md shadow-lg space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="relative flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3 w-3 bg-rose-500"></span>
              </span>
              <h3 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white flex items-center gap-1.5">
                <Bell className="h-4 w-4 text-rose-500" />
                Mga Alerto sa Sakahan ({alerts.length})
              </h3>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Kailangang bigyang pansin
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {alerts.slice(0, 6).map((alert) => {
              const theme = getAlertCardTheme(alert.title)
              const Icon = theme.icon
              return (
                <div
                  key={alert.id}
                  className={`relative flex flex-col justify-between p-3.5 rounded-xl border transition-all ${theme.cardBorder}`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="px-2 py-0.5 rounded text-[9px] font-bold tracking-wider uppercase bg-white/70 dark:bg-slate-900/70 shadow-sm border border-slate-200/50 dark:border-slate-700/50">
                        {theme.tag}
                      </span>
                      <button
                        onClick={() => dismissAlert(alert.id)}
                        className="p-1 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        title="Dismiss"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="flex items-start gap-2.5">
                      <div className={`mt-0.5 p-2 rounded-lg shrink-0 ${theme.iconBg}`}>
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white line-clamp-1">
                          {alert.title}
                        </h4>
                        <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-400 mt-1 line-clamp-2 leading-relaxed">
                          {alert.message}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 pt-2.5 border-t border-slate-200/60 dark:border-slate-800 flex items-center justify-between">
                    <button
                      onClick={() => navigateAlertTarget(alert.title)}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold shadow-sm flex items-center gap-1 transition-all ${theme.btnClass}`}
                    >
                      Aksyunan <ChevronRight className="h-3 w-3 inline" />
                    </button>
                    <button
                      onClick={() => dismissAlert(alert.id)}
                      className="text-[11px] text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 font-medium"
                    >
                      I-dismiss
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      <div ref={dashboardRef} className="min-w-0 space-y-6 overflow-hidden rounded-2xl border border-slate-200 bg-white/80 p-2 sm:p-3 shadow-[0_20px_50px_rgba(15,23,42,0.08)] dark:border-slate-700/80 dark:bg-slate-900/90 dark:shadow-[0_20px_50px_rgba(2,6,23,0.45)]">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <Card
            onClick={() => navigate("/livestock")}
            className="border border-slate-200 bg-white shadow-[0_12px_30px_rgba(15,23,42,0.08)] dark:border-slate-700 dark:bg-slate-900 dark:shadow-[0_12px_30px_rgba(2,6,23,0.32)] cursor-pointer hover:border-emerald-500/50 hover:shadow-lg hover:-translate-y-0.5 transition-all group"
            title="I-click para pumunta sa Livestock Management"
          >
            <CardContent className="p-4 sm:p-5">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-medium text-slate-500 dark:text-slate-300 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">Total Livestock</p>
                  <h3 className="mt-2 text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">{stats.total_livestock}</h3>
                  <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium">Tingnan lahat →</span>
                </div>
                <div className="flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600 group-hover:bg-emerald-600 group-hover:text-white dark:bg-emerald-500/15 dark:text-emerald-300 transition-all">
                  <Tractor className="h-5 w-5 sm:h-6 sm:w-6" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card
            onClick={() => navigate("/vaccinations")}
            className="border border-slate-200 bg-white shadow-[0_12px_30px_rgba(15,23,42,0.08)] dark:border-slate-700 dark:bg-slate-900 dark:shadow-[0_12px_30px_rgba(2,6,23,0.32)] cursor-pointer hover:border-blue-500/50 hover:shadow-lg hover:-translate-y-0.5 transition-all group"
            title="I-click para sa Medical & Health Records"
          >
            <CardContent className="p-4 sm:p-5">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-medium text-slate-500 dark:text-slate-300 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">Total Health Records</p>
                  <h3 className="mt-2 text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">{stats.total_vaccinations}</h3>
                  <span className="text-[10px] text-blue-600 dark:text-blue-400 font-medium">Gamot & Bakuna →</span>
                </div>
                <div className="flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-xl bg-blue-100 text-blue-600 group-hover:bg-blue-600 group-hover:text-white dark:bg-blue-500/15 dark:text-blue-300 transition-all">
                  <Syringe className="h-5 w-5 sm:h-6 sm:w-6" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card
            onClick={() => navigate("/breeding")}
            className="min-w-0 overflow-hidden border border-pink-200/80 bg-white shadow-[0_12px_30px_rgba(15,23,42,0.08)] dark:border-pink-500/30 dark:bg-slate-800/80 dark:shadow-[0_12px_30px_rgba(2,6,23,0.28)] cursor-pointer hover:border-pink-500 hover:shadow-xl hover:-translate-y-0.5 transition-all group"
            title="I-click para sa Breeding & Pregnancy Management"
          >
            <CardContent className="p-4 sm:p-5">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-medium text-pink-600 dark:text-pink-400 flex items-center gap-1 font-semibold">
                    Active Pregnancies
                    {stats.active_pregnancies > 0 && (
                      <span className="relative flex h-2 w-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-pink-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-pink-500"></span>
                      </span>
                    )}
                  </p>
                  <h3 className="mt-2 text-2xl sm:text-3xl font-extrabold text-pink-600 dark:text-pink-300">{stats.active_pregnancies}</h3>
                  <span className="text-[10px] text-pink-600 dark:text-pink-400 font-semibold group-hover:underline">
                    {stats.active_pregnancies > 0 ? "Buntis: Tingnan sa Breeding →" : "Tingnan sa Breeding →"}
                  </span>
                </div>
                <div className="flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-xl bg-pink-100 text-pink-600 group-hover:bg-pink-600 group-hover:text-white dark:bg-pink-500/20 dark:text-pink-300 transition-all">
                  <Heart className="h-5 w-5 sm:h-6 sm:w-6 fill-pink-500/30 group-hover:fill-white" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card
            onClick={() => navigate("/feed")}
            className="border border-slate-200 bg-white shadow-[0_12px_30px_rgba(15,23,42,0.08)] dark:border-slate-700/80 dark:bg-slate-800/80 dark:shadow-[0_12px_30px_rgba(2,6,23,0.28)] cursor-pointer hover:border-amber-500/50 hover:shadow-lg hover:-translate-y-0.5 transition-all group"
            title="I-click para sa Feed Management"
          >
            <CardContent className="p-4 sm:p-5">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-medium text-slate-500 dark:text-slate-300 group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors">Total Feed Cost</p>
                  <h3 className="mt-2 text-xl sm:text-3xl font-bold text-slate-900 dark:text-white">₱{stats.total_feed_cost?.toFixed(2) || "0.00"}</h3>
                  <span className="text-[10px] text-amber-600 dark:text-amber-400 font-medium">Feed inventory →</span>
                </div>
                <div className="flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-xl bg-amber-100 text-amber-600 group-hover:bg-amber-600 group-hover:text-white dark:bg-amber-500/15 dark:text-amber-300 transition-all">
                  <Wheat className="h-5 w-5 sm:h-6 sm:w-6" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card
            onClick={() => navigate("/finance")}
            className="border border-slate-200 bg-white shadow-[0_12px_30px_rgba(15,23,42,0.08)] dark:border-slate-700/80 dark:bg-slate-800/80 dark:shadow-[0_12px_30px_rgba(2,6,23,0.28)] cursor-pointer hover:border-rose-500/50 hover:shadow-lg hover:-translate-y-0.5 transition-all group"
            title="I-click para sa Farm Finance"
          >
            <CardContent className="p-4 sm:p-5">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-medium text-slate-500 dark:text-slate-300 group-hover:text-rose-600 dark:group-hover:text-rose-400 transition-colors">All Costs (Expenses)</p>
                  <h3 className="mt-2 text-xl sm:text-3xl font-bold text-slate-900 dark:text-white">₱{stats.total_expenses?.toFixed(2) || "0.00"}</h3>
                  <span className="text-[10px] text-rose-600 dark:text-rose-400 font-medium">Gastusin & Kita →</span>
                </div>
                <div className="flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-xl bg-rose-100 text-rose-600 group-hover:bg-rose-600 group-hover:text-white dark:bg-rose-500/15 dark:text-rose-300 transition-all">
                  <TrendingUp className="h-5 w-5 sm:h-6 sm:w-6" />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="min-w-0 overflow-hidden border border-slate-200 bg-white shadow-[0_12px_30px_rgba(15,23,42,0.08)] dark:border-slate-700/80 dark:bg-slate-800/80 dark:shadow-[0_12px_30px_rgba(2,6,23,0.28)]">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-lg font-semibold text-slate-900 dark:text-slate-100">
                <TrendingUp className="h-5 w-5 text-indigo-500 dark:text-indigo-400" />
                Health Status Distribution
              </CardTitle>
            </CardHeader>
            <CardContent className="px-2 sm:px-6">
              {stats.health_status_data?.length > 0 ? (
                <div>
                  <div className="h-[220px] sm:h-[240px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={stats.health_status_data}
                          cx="50%"
                          cy="50%"
                          labelLine={false}
                          outerRadius={90}
                          innerRadius={45}
                          paddingAngle={3}
                          dataKey="value"
                        >
                          {stats.health_status_data.map((entry: any, index: number) => (
                            <Cell key={`cell-${index}`} fill={getStatusColor(entry.name, index)} />
                          ))}
                        </Pie>
                        <RechartsTooltip
                          formatter={(value: any, name: any) => [`${value} hayop`, name]}
                          contentStyle={{
                            backgroundColor: '#0f172a',
                            border: '1px solid rgba(148, 163, 184, 0.4)',
                            borderRadius: '12px',
                            color: '#f8fafc',
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>

                  {/* Visual Status Legend */}
                  <div className="mt-2 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-2 justify-center">
                    {stats.health_status_data.map((entry: any, index: number) => {
                      const color = getStatusColor(entry.name, index)
                      return (
                        <div
                          key={entry.name || index}
                          className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                        >
                          <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
                          <span className="text-slate-700 dark:text-slate-300">{entry.name || "Unknown"}:</span>
                          <span className="text-slate-900 dark:text-white font-bold">{entry.value}</span>
                        </div>
                      )
                    })}
                  </div>
                </div>
              ) : (
                <p className="text-slate-400 dark:text-slate-400 py-12 text-center">No health data available.</p>
              )}
            </CardContent>
          </Card>

          <Card className="min-w-0 overflow-hidden border border-slate-200 bg-white shadow-[0_12px_30px_rgba(15,23,42,0.08)] dark:border-slate-700/80 dark:bg-slate-800/80 dark:shadow-[0_12px_30px_rgba(2,6,23,0.28)]">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg font-semibold text-slate-900 dark:text-slate-100">
                <Tractor className="h-5 w-5 text-emerald-500 dark:text-emerald-400" />
                Livestock by Species
              </CardTitle>
            </CardHeader>
            <CardContent className="h-[260px] px-2 sm:h-[300px] sm:px-6">
              {stats.species_data?.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={stats.species_data}
                    margin={{ top: 20, right: 30, left: 0, bottom: 5 }}
                  >
                    <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="name" tick={{ fill: '#e2e8f0', fontSize: 12 }} axisLine={{ stroke: '#475569' }} tickLine={{ stroke: '#475569' }} />
                    <YAxis allowDecimals={false} tick={{ fill: '#e2e8f0', fontSize: 12 }} axisLine={{ stroke: '#475569' }} tickLine={{ stroke: '#475569' }} />
                    <RechartsTooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        border: '1px solid rgba(148, 163, 184, 0.4)',
                        borderRadius: '12px',
                        color: '#f8fafc',
                      }}
                    />
                    <Bar dataKey="value" fill="#10b981" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <p className="flex h-full items-center justify-center text-slate-400 dark:text-slate-400">No species data available.</p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
