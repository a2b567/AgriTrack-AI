import { useState, useEffect, useMemo } from "react"
import api from "@/services/api"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Wheat, Plus, X, Calendar, Package, DollarSign } from "lucide-react"

export default function Feed() {
  const [records, setRecords] = useState<any[]>(() => {
    try {
      const cached = sessionStorage.getItem("agritrack_feed_records")
      return cached ? JSON.parse(cached) : []
    } catch {
      return []
    }
  })
  const [showAddModal, setShowAddModal] = useState(false)
  const [formData, setFormData] = useState({
    feed_type: "",
    quantity: "",
    supplier: "",
    cost: "",
    estimated_days: "",
    date_recorded: new Date().toISOString().split("T")[0],
  })

  useEffect(() => {
    fetchRecords()
  }, [])

  const fetchRecords = async () => {
    try {
      const res = await api.get("/feed/")
      if (Array.isArray(res.data)) {
        setRecords(res.data)
        try {
          sessionStorage.setItem("agritrack_feed_records", JSON.stringify(res.data))
        } catch {}
      }
    } catch (error) {
      console.error("Failed to fetch feed records", error)
    }
  }

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, [e.target.id]: e.target.value })
  }

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      const payload = {
        ...formData,
        quantity: parseFloat(formData.quantity),
        cost: parseFloat(formData.cost),
        estimated_days: parseInt(formData.estimated_days) || 0,
        date_recorded: new Date(formData.date_recorded).toISOString(),
      }
      await api.post("/feed/", payload)
      setShowAddModal(false)
      fetchRecords()
      setFormData({ ...formData, feed_type: "", quantity: "", supplier: "", cost: "", estimated_days: "" })
    } catch (error) {
      console.error("Failed to add feed record", error)
      alert("Error saving record.")
    }
  }

  const summary = useMemo(() => {
    const totalKg = records.reduce((sum, r) => sum + (Number(r.quantity) || 0), 0)
    const totalCost = records.reduce((sum, r) => sum + (Number(r.cost) || 0), 0)
    return { count: records.length, totalKg, totalCost }
  }, [records])

  return (
    <div className="space-y-6 w-full min-w-0 pb-12 relative">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-slate-100 flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/20">
              <Wheat className="h-6 w-6" />
            </span>
            Feed Management
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Track daily feed consumption, stock depletion, and supplier costs.
          </p>
        </div>
        <Button onClick={() => setShowAddModal(true)} className="bg-emerald-600 hover:bg-emerald-500 text-white shadow-md">
          <Plus className="mr-2 h-4 w-4" /> Log Feed
        </Button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Total Feed Logs</p>
              <h3 className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">{summary.count}</h3>
            </div>
            <div className="h-11 w-11 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Wheat className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Total Feed Quantity</p>
              <h3 className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">
                {summary.totalKg.toLocaleString()} kg
              </h3>
            </div>
            <div className="h-11 w-11 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <Package className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Total Feed Cost</p>
              <h3 className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
                ₱{summary.totalCost.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </h3>
            </div>
            <div className="h-11 w-11 rounded-xl bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <DollarSign className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="border border-slate-200 bg-white/90 shadow-sm dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
        <CardContent className="p-0 w-full min-w-0">
          {records.length === 0 ? (
            <div className="flex flex-col items-center justify-center min-h-[320px] text-center px-4">
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-amber-50 dark:bg-amber-500/10">
                <Wheat className="h-8 w-8 text-amber-500" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">No feed logs found</h3>
              <p className="mt-2 max-w-sm text-sm text-slate-600 dark:text-slate-400">
                Monitor your feed usage and supplier costs to optimize farm expenses.
              </p>
            </div>
          ) : (
            <>
              {/* Mobile Card View */}
              <div className="divide-y divide-slate-200 dark:divide-slate-800 md:hidden">
                {records.map((rec) => {
                  const estDate = new Date(rec.date_recorded)
                  estDate.setDate(estDate.getDate() + (rec.estimated_days || 0))
                  return (
                    <div key={rec.id} className="p-4 space-y-2 hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h4 className="font-bold text-slate-900 dark:text-white">{rec.feed_type}</h4>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            Supplier: {rec.supplier || "N/A"}
                          </p>
                        </div>
                        <span className="font-extrabold text-amber-600 dark:text-amber-400">
                          ₱{(Number(rec.cost) || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300 pt-1 border-t border-slate-100 dark:border-slate-800">
                        <span>Qty: <strong>{rec.quantity} kg</strong></span>
                        <span>Date: {new Date(rec.date_recorded).toLocaleDateString()}</span>
                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                          Depletion: {rec.estimated_days > 0 ? estDate.toLocaleDateString() : "N/A"}
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>

              {/* Desktop Full Table */}
              <div className="hidden md:block w-full overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-600 dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-300">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Date</th>
                      <th className="px-4 py-3 font-semibold">Feed Type</th>
                      <th className="px-4 py-3 font-semibold">Quantity (kg)</th>
                      <th className="px-4 py-3 font-semibold">Cost (₱)</th>
                      <th className="px-4 py-3 font-semibold">Est. Depletion</th>
                      <th className="px-4 py-3 font-semibold">Supplier</th>
                    </tr>
                  </thead>
                  <tbody className="bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
                    {records.map((rec) => {
                      const estDate = new Date(rec.date_recorded)
                      estDate.setDate(estDate.getDate() + (rec.estimated_days || 0))
                      return (
                        <tr key={rec.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors">
                          <td className="px-4 py-3.5 whitespace-nowrap text-slate-700 dark:text-slate-200">
                            <span className="inline-flex items-center gap-1.5">
                              <Calendar className="h-3.5 w-3.5 text-slate-400" />
                              {new Date(rec.date_recorded).toLocaleDateString()}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 font-bold text-slate-900 dark:text-slate-100">{rec.feed_type}</td>
                          <td className="px-4 py-3.5 whitespace-nowrap font-semibold text-slate-700 dark:text-slate-200">
                            {rec.quantity} kg
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap font-extrabold text-amber-600 dark:text-amber-400">
                            ₱{(Number(rec.cost) || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap font-semibold text-emerald-600 dark:text-emerald-400">
                            {rec.estimated_days > 0 ? estDate.toLocaleDateString() : "N/A"}
                          </td>
                          <td className="px-4 py-3.5 text-slate-600 dark:text-slate-300">{rec.supplier}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Add Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="relative w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl animate-in fade-in zoom-in duration-200 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <button
              onClick={() => setShowAddModal(false)}
              className="absolute right-4 top-4 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              title="Close"
              aria-label="Close modal"
            >
              <X size={20} />
            </button>
            <h3 className="mb-4 text-xl font-bold text-slate-800 dark:text-white">Log Feed</h3>

            <form onSubmit={handleAddSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="feed_type" className="text-slate-700 dark:text-slate-200">Feed Type</Label>
                  <Input id="feed_type" value={formData.feed_type} onChange={handleInputChange} required placeholder="e.g. Alfalfa" className="border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 dark:border-slate-600 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-400" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="quantity" className="text-slate-700 dark:text-slate-200">Quantity (kg)</Label>
                  <Input id="quantity" type="number" step="0.01" value={formData.quantity} onChange={handleInputChange} required className="border-slate-300 bg-white text-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-white" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="supplier" className="text-slate-700 dark:text-slate-200">Supplier</Label>
                  <Input id="supplier" value={formData.supplier} onChange={handleInputChange} required className="border-slate-300 bg-white text-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-white" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="cost" className="text-slate-700 dark:text-slate-200">Total Cost (₱)</Label>
                  <Input id="cost" type="number" step="0.01" value={formData.cost} onChange={handleInputChange} required className="border-slate-300 bg-white text-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-white" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="date_recorded" className="text-slate-700 dark:text-slate-200">Date Recorded</Label>
                  <Input id="date_recorded" type="date" value={formData.date_recorded} onChange={handleInputChange} required className="border-slate-300 bg-white text-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-white" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="estimated_days" className="text-slate-700 dark:text-slate-200">Est. Days to Last</Label>
                  <Input id="estimated_days" type="number" value={formData.estimated_days} onChange={handleInputChange} placeholder="e.g. 7" className="border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 dark:border-slate-600 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-400" />
                </div>
              </div>

              <div className="pt-4 flex justify-end gap-3">
                <Button type="button" variant="outline" onClick={() => setShowAddModal(false)} className="border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-700">Cancel</Button>
                <Button type="submit" className="bg-emerald-600 hover:bg-emerald-500 text-white">Save Record</Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
