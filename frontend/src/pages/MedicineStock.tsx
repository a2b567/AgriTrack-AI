import { useState, useEffect, useMemo } from "react"
import api from "@/services/api"
import {
  Pill,
  Plus,
  Search,
  Download,
  AlertTriangle,
  Clock,
  ShieldCheck,
  Package,
  Calendar,
  Warehouse,
  Edit2,
  Trash2,
  X,
  PlusCircle,
  MinusCircle,
  Loader2,
  Filter,
  Scale,
  Sparkles,
} from "lucide-react"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  parseDosageRule,
  stripDosageTag,
  buildNotesWithDosage,
} from "@/lib/dosageUtils"

export interface MedicineItem {
  id: number
  item_name: string
  category: string
  quantity: number
  unit: string
  min_stock: number
  cost_per_unit: number
  supplier: string
  batch_number: string
  expiry_date?: string | null
  location: string
  notes: string
  dosage_amount?: number
  dosage_weight?: number
  dosage_unit?: string
  created_at?: string
  updated_at?: string
}

export const MEDICINE_TYPE_OPTIONS = [
  { value: "Vaccines", label: "Vaccine (Bakuna)" },
  { value: "Dewormers (Purga)", label: "Dewormer (Purga)" },
  { value: "Vitamins & Supplements", label: "Vitamins & Supplements (Bitamina)" },
  { value: "Antibiotics", label: "Antibiotics (Antibyotiko)" },
  { value: "Anti-inflammatory & Pain", label: "Anti-inflammatory & Pain" },
  { value: "Wound Care & Antiseptics", label: "Wound Care & Antiseptics" },
  { value: "General Supplies", label: "General Supplies" },
  { value: "Others", label: "Others (Iba pa)" },
] as const

export const CATEGORIES = [
  "Vaccines",
  "Dewormers (Purga)",
  "Vitamins & Supplements",
  "Antibiotics",
  "Anti-inflammatory & Pain",
  "Wound Care & Antiseptics",
  "General Supplies",
  "Others",
]

const UNIT_OPTIONS = [
  "bottles",
  "vials (50ml)",
  "vials (100ml)",
  "bottles (500ml)",
  "liters (1L)",
  "gallons (1gal)",
  "doses (50ml)",
  "doses (100ml)",
  "tablets",
  "spray cans (400ml)",
  "boxes",
  "pcs",
  "rolls",
]

export default function MedicineStock() {
  const [medicines, setMedicines] = useState<MedicineItem[]>(() => {
    try {
      const cached = sessionStorage.getItem("agritrack_medicines_cache")
      return cached ? JSON.parse(cached) : []
    } catch {
      return []
    }
  })
  const [loading, setLoading] = useState<boolean>(() => {
    try {
      return !sessionStorage.getItem("agritrack_medicines_cache")
    } catch {
      return true
    }
  })
  const [searchQuery, setSearchQuery] = useState("")
  const [selectedCategory, setSelectedCategory] = useState("ALL")
  const [onlyLowStock, setOnlyLowStock] = useState(false)

  // Modal State
  const [showModal, setShowModal] = useState(false)
  const [editingItem, setEditingItem] = useState<MedicineItem | null>(null)
  const [submitting, setSubmitting] = useState(false)

  // Form State
  const [formData, setFormData] = useState({
    item_name: "",
    category: "Vaccines",
    custom_category: "",
    quantity: "10",
    unit: "vials (100ml)",
    min_stock: "5",
    cost_per_unit: "0",
    supplier: "",
    batch_number: "",
    expiry_date: "",
    location: "Medicine Cabinet A",
    notes: "",
  })

  // Dosage Rule State (hal. kada 10kg, 0.5ml)
  const [dosageConfig, setDosageConfig] = useState({
    amount: "",
    unit: "ml",
    weight: "",
  })

  const fetchMedicines = async () => {
    try {
      const res = await api.get("/medicines/")
      if (Array.isArray(res.data)) {
        setMedicines(res.data)
        try {
          sessionStorage.setItem("agritrack_medicines_cache", JSON.stringify(res.data))
        } catch {}
      }
    } catch (err) {
      console.error("Failed to fetch medicines:", err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchMedicines()
  }, [])

  const handleOpenAddModal = () => {
    setEditingItem(null)
    setFormData({
      item_name: "",
      category: "Vaccines",
      custom_category: "",
      quantity: "10",
      unit: "vials (100ml)",
      min_stock: "5",
      cost_per_unit: "0",
      supplier: "",
      batch_number: "",
      expiry_date: "",
      location: "Medicine Cabinet A",
      notes: "",
    })
    setDosageConfig({
      amount: "",
      unit: "ml",
      weight: "",
    })
    setShowModal(true)
  }

  const handleOpenEditModal = (item: MedicineItem) => {
    setEditingItem(item)
    const rule = parseDosageRule(item.notes, item.dosage_amount, item.dosage_weight, item.dosage_unit)
    setDosageConfig({
      amount: rule ? rule.amount.toString() : "",
      unit: rule ? rule.unit : "ml",
      weight: rule ? rule.weight.toString() : "",
    })
    const isStandardType = CATEGORIES.includes(item.category || "")
    setFormData({
      item_name: item.item_name || "",
      category: isStandardType ? item.category : "Others",
      custom_category: isStandardType ? "" : (item.category || ""),
      quantity: item.quantity?.toString() || "0",
      unit: item.unit || "vials (100ml)",
      min_stock: item.min_stock?.toString() || "5",
      cost_per_unit: item.cost_per_unit?.toString() || "0",
      supplier: item.supplier || "",
      batch_number: item.batch_number || "",
      expiry_date: item.expiry_date ? item.expiry_date.split("T")[0] : "",
      location: item.location || "Medicine Cabinet A",
      notes: stripDosageTag(item.notes),
    })
    setShowModal(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formData.item_name.trim()) {
      alert("Please enter a medicine or item name.")
      return
    }

    try {
      setSubmitting(true)
      const parsedAmount = dosageConfig.amount ? parseFloat(dosageConfig.amount) : 0
      const parsedWeight = dosageConfig.weight ? parseFloat(dosageConfig.weight) : 0
      const notesWithDosage = buildNotesWithDosage(
        parsedAmount > 0 ? parsedAmount : null,
        dosageConfig.unit,
        parsedWeight > 0 ? parsedWeight : null,
        formData.notes
      )

      const resolvedCategory =
        formData.category === "Others" && formData.custom_category.trim()
          ? formData.custom_category.trim()
          : formData.category

      const payload: any = {
        item_name: formData.item_name.trim(),
        category: resolvedCategory,
        quantity: parseFloat(formData.quantity) || 0,
        unit: formData.unit,
        min_stock: parseFloat(formData.min_stock) || 5,
        cost_per_unit: parseFloat(formData.cost_per_unit) || 0,
        supplier: formData.supplier.trim(),
        batch_number: formData.batch_number.trim(),
        location: formData.location.trim(),
        notes: notesWithDosage.trim(),
        dosage_amount: parsedAmount > 0 ? parsedAmount : 0,
        dosage_weight: parsedWeight > 0 ? parsedWeight : 0,
        dosage_unit: dosageConfig.unit || "ml",
      }

      if (formData.expiry_date) {
        payload.expiry_date = new Date(formData.expiry_date).toISOString()
      }

      if (editingItem) {
        await api.put(`/medicines/${editingItem.id}`, payload)
      } else {
        await api.post("/medicines/", payload)
      }

      setShowModal(false)
      fetchMedicines()
    } catch (err: any) {
      console.error("Failed to save medicine:", err)
      const msg = err.response?.data?.details || err.response?.data?.error || "Error saving medicine stock"
      alert(msg)
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async (id: number, name: string) => {
    if (!window.confirm(`Are you sure you want to delete '${name}' from inventory?`)) return
    try {
      await api.delete(`/medicines/${id}`)
      setMedicines((prev) => prev.filter((m) => m.id !== id))
    } catch (err) {
      console.error("Failed to delete medicine:", err)
      alert("Failed to delete item.")
    }
  }

  const handleQuickAdjust = async (item: MedicineItem, delta: number) => {
    const newQty = Math.max(0, item.quantity + delta)
    // Optimistic UI update
    setMedicines((prev) =>
      prev.map((m) => (m.id === item.id ? { ...m, quantity: newQty } : m))
    )

    try {
      await api.post(`/medicines/${item.id}/adjust`, { delta })
    } catch (err) {
      console.error("Failed to adjust stock:", err)
      fetchMedicines() // rollback on error
    }
  }

  // Dynamic list of all medicine types (standard + any custom types added via Others)
  const allCategoryFilters = useMemo(() => {
    const customTypes = new Set<string>()
    medicines.forEach((m) => {
      if (m.category && !CATEGORIES.includes(m.category)) {
        customTypes.add(m.category)
      }
    })
    return [...CATEGORIES, ...Array.from(customTypes)]
  }, [medicines])

  // KPIs
  const stats = useMemo(() => {
    let totalItems = medicines.length
    let lowStockCount = 0
    let expiringSoonCount = 0
    let wellStockedCount = 0

    const now = new Date()
    const sixtyDaysLater = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000)

    medicines.forEach((m) => {
      if (m.quantity <= m.min_stock) {
        lowStockCount++
      } else {
        wellStockedCount++
      }
      if (m.expiry_date) {
        const exp = new Date(m.expiry_date)
        if (exp <= sixtyDaysLater) {
          expiringSoonCount++
        }
      }
    })

    return { totalItems, lowStockCount, expiringSoonCount, wellStockedCount }
  }, [medicines])

  // Filtered List
  const filteredMedicines = useMemo(() => {
    return medicines.filter((m) => {
      const q = searchQuery.toLowerCase().trim()
      const matchesSearch =
        !q ||
        m.item_name?.toLowerCase().includes(q) ||
        m.category?.toLowerCase().includes(q) ||
        m.supplier?.toLowerCase().includes(q) ||
        m.batch_number?.toLowerCase().includes(q) ||
        m.location?.toLowerCase().includes(q)

      const matchesCategory =
        selectedCategory === "ALL" || m.category === selectedCategory

      const matchesLowStock = !onlyLowStock || m.quantity <= m.min_stock

      return matchesSearch && matchesCategory && matchesLowStock
    })
  }, [medicines, searchQuery, selectedCategory, onlyLowStock])

  const exportToCSV = () => {
    const headers = [
      "ID",
      "Item Name",
      "Medicine Type",
      "Stock Level",
      "Unit",
      "Min Stock Threshold",
      "Supplier",
      "Batch Number",
      "Expiry Date",
      "Location",
      "Notes",
    ]

    const rows = filteredMedicines.map((m) => [
      m.id,
      `"${m.item_name || ""}"`,
      `"${m.category || ""}"`,
      m.quantity || 0,
      `"${m.unit || ""}"`,
      m.min_stock || 0,
      `"${m.supplier || ""}"`,
      `"${m.batch_number || ""}"`,
      m.expiry_date ? new Date(m.expiry_date).toLocaleDateString() : "N/A",
      `"${m.location || ""}"`,
      `"${(m.notes || "").replace(/"/g, '""')}"`,
    ])

    const csvContent = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n")
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" })
    const link = document.createElement("a")
    link.href = URL.createObjectURL(blob)
    link.download = `medicine_stock_inventory_${new Date().toISOString().split("T")[0]}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  const getCategoryColor = (cat: string) => {
    switch (cat) {
      case "Antibiotics":
        return "bg-rose-100 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/40"
      case "Vaccines":
        return "bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800/40"
      case "Vitamins & Supplements":
        return "bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/40"
      case "Dewormers (Purga)":
        return "bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/40"
      case "Anti-inflammatory & Pain":
        return "bg-purple-100 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800/40"
      case "Wound Care & Antiseptics":
        return "bg-teal-100 text-teal-700 border-teal-200 dark:bg-teal-950/40 dark:text-teal-300 dark:border-teal-800/40"
      default:
        return "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"
    }
  }

  const formatExpiry = (expiry?: string | null) => {
    if (!expiry) return { text: "No expiry", status: "none" }
    const expDate = new Date(expiry)
    const now = new Date()
    const diffTime = expDate.getTime() - now.getTime()
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24))

    const dateStr = expDate.toLocaleDateString("en-US", {
      month: "short",
      year: "numeric",
    })

    if (diffDays < 0) {
      return { text: `Expired (${dateStr})`, status: "expired" }
    } else if (diffDays <= 60) {
      return { text: `Expiring soon: ${diffDays}d (${dateStr})`, status: "soon" }
    }
    return { text: dateStr, status: "ok" }
  }

  return (
    <div className="space-y-6 w-full min-w-0 pb-12">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white flex items-center gap-3">
            <span className="p-2 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
              <Pill className="h-6 w-6" />
            </span>
            Medicine Stock by Category
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Track farm medical inventory, categorized veterinary drugs, expiry alerts, and stock reordering.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            onClick={exportToCSV}
            variant="outline"
            className="border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Download className="mr-2 h-4 w-4" /> Export CSV
          </Button>
          <Button
            onClick={handleOpenAddModal}
            className="bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-950/20"
          >
            <Plus className="mr-2 h-4 w-4" /> Add Medicine
          </Button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Total Medicine Items
              </p>
              <h3 className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
                {stats.totalItems}
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">Across {CATEGORIES.length} categories</p>
            </div>
            <div className="h-12 w-12 rounded-xl bg-emerald-100 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400 flex items-center justify-center">
              <Package className="h-6 w-6" />
            </div>
          </CardContent>
        </Card>

        <Card className={`border shadow-sm ${stats.lowStockCount > 0 ? "border-amber-300 bg-amber-50/40 dark:border-amber-800/60 dark:bg-amber-950/20" : "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"}`}>
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-amber-700 dark:text-amber-400 uppercase tracking-wider">
                Low Stock Alerts
              </p>
              <h3 className="text-2xl font-bold text-amber-600 dark:text-amber-300 mt-1">
                {stats.lowStockCount}
              </h3>
              <p className="text-xs text-amber-600/80 dark:text-amber-400/80 mt-0.5">
                {stats.lowStockCount > 0 ? "Needs reordering soon" : "All items well-stocked"}
              </p>
            </div>
            <div className="h-12 w-12 rounded-xl bg-amber-100 text-amber-600 dark:bg-amber-900/40 dark:text-amber-300 flex items-center justify-center">
              <AlertTriangle className="h-6 w-6" />
            </div>
          </CardContent>
        </Card>

        <Card className={`border shadow-sm ${stats.expiringSoonCount > 0 ? "border-rose-300 bg-rose-50/40 dark:border-rose-800/60 dark:bg-rose-950/20" : "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"}`}>
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-rose-700 dark:text-rose-400 uppercase tracking-wider">
                Expiring &lt; 60 Days
              </p>
              <h3 className="text-2xl font-bold text-rose-600 dark:text-rose-300 mt-1">
                {stats.expiringSoonCount}
              </h3>
              <p className="text-xs text-rose-600/80 dark:text-rose-400/80 mt-0.5">
                Check medicine cabinets
              </p>
            </div>
            <div className="h-12 w-12 rounded-xl bg-rose-100 text-rose-600 dark:bg-rose-900/40 dark:text-rose-300 flex items-center justify-center">
              <Clock className="h-6 w-6" />
            </div>
          </CardContent>
        </Card>

        <Card className="border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Well-Stocked Items
              </p>
              <h3 className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
                {stats.wellStockedCount}
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">Ready for treatment</p>
            </div>
            <div className="h-12 w-12 rounded-xl bg-blue-100 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400 flex items-center justify-center">
              <ShieldCheck className="h-6 w-6" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Category Pills Filter */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
        <button
          onClick={() => setSelectedCategory("ALL")}
          className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
            selectedCategory === "ALL"
              ? "bg-emerald-600 text-white shadow-md shadow-emerald-900/20"
              : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"
          }`}
        >
          All Medicines ({medicines.length})
        </button>

        {allCategoryFilters.map((cat) => {
          const count = medicines.filter((m) => m.category === cat).length
          return (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                selectedCategory === cat
                  ? "bg-emerald-600 text-white shadow-md shadow-emerald-900/20"
                  : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"
              }`}
            >
              {cat} ({count})
            </button>
          )
        })}
      </div>

      {/* Main Inventory Card */}
      <Card className="border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
        <CardHeader className="px-4 sm:px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
            {/* Search Input */}
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                id="searchMedicineInput"
                name="searchMedicineInput"
                autoComplete="off"
                placeholder="Search medicine name, batch, supplier, location..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 border-slate-300 bg-slate-50 text-slate-900 placeholder:text-slate-400 focus-visible:ring-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                aria-label="Search medicine inventory"
              />
            </div>

            {/* Quick Filters */}
            <div className="flex items-center gap-3">
              <label
                htmlFor="lowStockCheckbox"
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                  onlyLowStock
                    ? "bg-amber-100 border-amber-300 text-amber-800 dark:bg-amber-950/40 dark:border-amber-700 dark:text-amber-300"
                    : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                }`}
              >
                <input
                  type="checkbox"
                  id="lowStockCheckbox"
                  name="lowStockCheckbox"
                  checked={onlyLowStock}
                  onChange={(e) => setOnlyLowStock(e.target.checked)}
                  className="rounded text-amber-600 focus:ring-amber-500 h-3.5 w-3.5"
                />
                <Filter className="h-3.5 w-3.5 text-amber-600" />
                Low Stock Only ({stats.lowStockCount})
              </label>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0 w-full min-w-0">
          {loading ? (
            <div className="text-center py-16 text-slate-400">
              <Loader2 className="h-8 w-8 animate-spin mx-auto text-emerald-500 mb-2" />
              <p>Loading medicine stock...</p>
            </div>
          ) : filteredMedicines.length === 0 ? (
            <div className="text-center py-16 px-4">
              <div className="h-16 w-16 mx-auto rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mb-3">
                <Pill className="h-8 w-8" />
              </div>
              <h3 className="text-lg font-bold text-slate-800 dark:text-white">
                {medicines.length === 0 ? "No medicines registered yet" : "No matching items found"}
              </h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">
                {medicines.length === 0
                  ? "Start building your pharmacy stock by adding your first medicine."
                  : "Try clearing your search query or choosing another category filter."}
              </p>
              {medicines.length === 0 && (
                <Button onClick={handleOpenAddModal} className="mt-4 bg-emerald-600 hover:bg-emerald-500 text-white">
                  <Plus className="mr-2 h-4 w-4" /> Add First Medicine
                </Button>
              )}
            </div>
          ) : (
            <>
              {/* Mobile / Small Tablet Card List (100% visible without horizontal scrolling) */}
              <div className="divide-y divide-slate-200 dark:divide-slate-800 md:hidden">
                {filteredMedicines.map((item) => {
                  const isLow = item.quantity <= item.min_stock
                  const isZero = item.quantity <= 0
                  const expInfo = formatExpiry(item.expiry_date)
                  const rule = parseDosageRule(item.notes, item.dosage_amount, item.dosage_weight, item.dosage_unit)

                  return (
                    <div key={item.id} className="p-4 space-y-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <div className="mt-0.5 p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 border border-emerald-200/50 dark:border-emerald-800/30 shrink-0">
                            <Pill className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <h4 className="font-bold text-slate-900 dark:text-white leading-snug break-words">
                              {item.item_name}
                            </h4>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                              {item.batch_number && <span className="font-mono">Lot: {item.batch_number}</span>}
                              {item.supplier && <span>• {item.supplier}</span>}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleOpenEditModal(item)}
                            className="h-8 w-8 p-0 text-indigo-600 dark:text-indigo-400"
                            title="Edit item"
                          >
                            <Edit2 className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleDelete(item.id, item.item_name)}
                            className="h-8 w-8 p-0 text-rose-500"
                            title="Delete item"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${getCategoryColor(item.category)}`}>
                          {item.category}
                        </span>
                        {rule && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/40">
                            <Scale className="h-3 w-3 text-indigo-500" />
                            {rule.amount} {rule.unit} / {rule.weight} kg
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                        <div>
                          <div className="flex items-baseline gap-1.5">
                            <span className={`text-lg font-extrabold ${isZero ? "text-rose-600 dark:text-rose-400" : isLow ? "text-amber-600 dark:text-amber-400" : "text-slate-900 dark:text-white"}`}>
                              {item.quantity}
                            </span>
                            <span className="text-xs text-slate-500 dark:text-slate-400">{item.unit}</span>
                            {isZero ? (
                              <span className="text-[11px] text-rose-600 font-bold">(Out of stock)</span>
                            ) : isLow ? (
                              <span className="text-[11px] text-amber-600 font-bold">(Low)</span>
                            ) : null}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="h-3 w-3" /> {expInfo.text}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Warehouse className="h-3 w-3" /> {item.location || "Clinic Storage"}
                            </span>
                          </div>
                        </div>

                        <div className="inline-flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg border border-slate-200 dark:border-slate-700 shrink-0">
                          <button
                            onClick={() => handleQuickAdjust(item, -1)}
                            disabled={item.quantity <= 0}
                            className="p-1 rounded text-slate-600 hover:text-rose-600 disabled:opacity-40"
                            title="Deduct 1"
                          >
                            <MinusCircle className="h-4 w-4" />
                          </button>
                          <span className="text-xs font-mono font-bold px-1.5 text-slate-700 dark:text-slate-200">
                            {item.quantity}
                          </span>
                          <button
                            onClick={() => handleQuickAdjust(item, 1)}
                            className="p-1 rounded text-slate-600 hover:text-emerald-600"
                            title="Add 1"
                          >
                            <PlusCircle className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>

              {/* Desktop Spacious Table (6 clean columns — fits 100% without clipping or scrolling) */}
              <div className="hidden md:block w-full overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs uppercase border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Medicine / Supply</th>
                      <th className="px-3 py-3 font-semibold">Type &amp; Dosage</th>
                      <th className="px-3 py-3 font-semibold">Stock Level</th>
                      <th className="px-3 py-3 font-semibold">Expiry &amp; Location</th>
                      <th className="px-3 py-3 font-semibold text-center">Quick Adjust</th>
                      <th className="px-4 py-3 text-right font-semibold">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredMedicines.map((item) => {
                      const isLow = item.quantity <= item.min_stock
                      const isZero = item.quantity <= 0
                      const expInfo = formatExpiry(item.expiry_date)
                      const rule = parseDosageRule(item.notes, item.dosage_amount, item.dosage_weight, item.dosage_unit)

                      return (
                        <tr
                          key={item.id}
                          className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors"
                        >
                          {/* Col 1: Medicine Name, Lot, Supplier & Notes */}
                          <td className="px-4 py-3.5 min-w-[240px]">
                            <div className="flex items-start gap-3">
                              <div className="mt-0.5 p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 border border-emerald-200/50 dark:border-emerald-800/30 shrink-0">
                                <Pill className="h-4 w-4" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <span className="font-bold text-slate-900 dark:text-white block leading-snug break-words">
                                  {item.item_name}
                                </span>
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                  {item.batch_number && (
                                    <span className="font-mono">Lot: {item.batch_number}</span>
                                  )}
                                  {item.supplier && <span>• {item.supplier}</span>}
                                </div>
                                {item.notes && stripDosageTag(item.notes) && (
                                  <p className="text-[11px] text-slate-400 italic line-clamp-2 mt-0.5">
                                    {stripDosageTag(item.notes)}
                                  </p>
                                )}
                              </div>
                            </div>
                          </td>

                          {/* Col 2: Type of Medicine & Dosage Rule stacked cleanly */}
                          <td className="px-3 py-3.5 align-middle">
                            <div className="flex flex-col items-start gap-1.5">
                              <span
                                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border whitespace-nowrap ${getCategoryColor(
                                  item.category
                                )}`}
                              >
                                {item.category}
                              </span>
                              {rule ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/40 whitespace-nowrap">
                                  <Scale className="h-3 w-3 text-indigo-500 shrink-0" />
                                  {rule.amount} {rule.unit} / {rule.weight} kg
                                </span>
                              ) : (
                                <span className="text-[11px] text-slate-400 italic pl-1">No dosage rule</span>
                              )}
                            </div>
                          </td>

                          {/* Col 3: Stock Level */}
                          <td className="px-3 py-3.5 whitespace-nowrap align-middle">
                            <div className="flex items-baseline gap-1.5">
                              <span
                                className={`text-base font-extrabold ${
                                  isZero
                                    ? "text-rose-600 dark:text-rose-400"
                                    : isLow
                                    ? "text-amber-600 dark:text-amber-400"
                                    : "text-slate-900 dark:text-white"
                                }`}
                              >
                                {item.quantity}
                              </span>
                              <span className="text-xs text-slate-500 dark:text-slate-400">
                                {item.unit}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-400 mt-0.5">
                              Min: {item.min_stock}
                              {isZero ? (
                                <span className="ml-1.5 px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-500 font-bold text-[10px]">
                                  Out of stock
                                </span>
                              ) : isLow ? (
                                <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-500 font-bold text-[10px]">
                                  Low
                                </span>
                              ) : null}
                            </div>
                          </td>

                          {/* Col 4: Expiry & Location stacked cleanly */}
                          <td className="px-3 py-3.5 align-middle">
                            <div className="flex flex-col gap-1 text-xs">
                              <span
                                className={`inline-flex items-center gap-1.5 font-medium whitespace-nowrap ${
                                  expInfo.status === "expired"
                                    ? "text-rose-600 dark:text-rose-400 font-bold"
                                    : expInfo.status === "soon"
                                    ? "text-amber-600 dark:text-amber-400 font-bold"
                                    : "text-slate-600 dark:text-slate-300"
                                }`}
                              >
                                <Calendar className="h-3.5 w-3.5 shrink-0" />
                                {expInfo.text}
                              </span>
                              <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                                <Warehouse className="h-3 w-3 shrink-0 text-slate-400" />
                                {item.location || "Clinic Storage"}
                              </span>
                            </div>
                          </td>

                          {/* Col 5: Quick Adjust Stepper */}
                          <td className="px-3 py-3.5 whitespace-nowrap text-center align-middle">
                            <div className="inline-flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg border border-slate-200 dark:border-slate-700">
                              <button
                                onClick={() => handleQuickAdjust(item, -1)}
                                disabled={item.quantity <= 0}
                                className="p-1 rounded text-slate-600 hover:text-rose-600 hover:bg-white dark:text-slate-300 dark:hover:text-rose-400 dark:hover:bg-slate-700 disabled:opacity-40 transition-colors"
                                title="Deduct 1"
                                aria-label={`Deduct 1 ${item.unit} of ${item.item_name}`}
                              >
                                <MinusCircle className="h-4 w-4" />
                              </button>
                              <span className="text-xs font-mono font-bold px-1.5 min-w-[24px] text-center text-slate-700 dark:text-slate-200">
                                {item.quantity}
                              </span>
                              <button
                                onClick={() => handleQuickAdjust(item, 1)}
                                className="p-1 rounded text-slate-600 hover:text-emerald-600 hover:bg-white dark:text-slate-300 dark:hover:text-emerald-400 dark:hover:bg-slate-700 transition-colors"
                                title="Add 1"
                                aria-label={`Add 1 ${item.unit} of ${item.item_name}`}
                              >
                                <PlusCircle className="h-4 w-4" />
                              </button>
                            </div>
                          </td>

                          {/* Col 6: Actions */}
                          <td className="px-4 py-3.5 whitespace-nowrap text-right align-middle">
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleOpenEditModal(item)}
                                className="h-8 w-8 p-0 text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:text-indigo-300 dark:hover:bg-indigo-950/40"
                                title="Edit item"
                                aria-label={`Edit ${item.item_name}`}
                              >
                                <Edit2 className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleDelete(item.id, item.item_name)}
                                className="h-8 w-8 p-0 text-rose-500 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                                title="Delete item"
                                aria-label={`Delete ${item.item_name}`}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </td>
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

      {/* Add / Edit Medicine Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto animate-in fade-in duration-200">
          <div className="relative w-full max-w-xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl my-8">
            <button
              onClick={() => setShowModal(false)}
              className="absolute top-4 right-4 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              aria-label="Close modal"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="flex items-center gap-3 mb-5">
              <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                <Pill className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                  {editingItem ? "Edit Medicine Record" : "Add Medicine / Supply"}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Fill in drug details, category, stock count, and location.
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Item Name */}
              <div className="space-y-1.5">
                <Label htmlFor="med_item_name" className="text-slate-700 dark:text-slate-300 font-semibold text-xs">
                  Medicine / Supply Name *
                </Label>
                <Input
                  id="med_item_name"
                  name="med_item_name"
                  autoComplete="off"
                  required
                  placeholder="e.g. Oxytetracycline 20% LA, Pen-Strep, Ivermectin"
                  value={formData.item_name}
                  onChange={(e) => setFormData({ ...formData, item_name: e.target.value })}
                  className="bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700"
                />
              </div>

              {/* Type of Medicine & Unit */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="med_category" className="text-slate-700 dark:text-slate-300 font-semibold text-xs">
                    Type of Medicine (Uri ng Gamot) *
                  </Label>
                  <select
                    id="med_category"
                    name="med_category"
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    className="flex h-9 w-full rounded-md border border-slate-300 bg-white px-3 py-1 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    {MEDICINE_TYPE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="med_unit" className="text-slate-700 dark:text-slate-300 font-semibold text-xs">
                    Stock Packaging / Unit *
                  </Label>
                  <select
                    id="med_unit"
                    name="med_unit"
                    value={formData.unit}
                    onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
                    className="flex h-9 w-full rounded-md border border-slate-300 bg-white px-3 py-1 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    {UNIT_OPTIONS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Custom Medicine Type input when "Others" is selected */}
              {formData.category === "Others" && (
                <div className="space-y-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800/50 bg-emerald-50/40 dark:bg-emerald-950/20 p-3">
                  <Label htmlFor="med_custom_category" className="text-emerald-800 dark:text-emerald-300 font-semibold text-xs">
                    Specify Medicine Type (Ilagay kung anong uri ng gamot)
                  </Label>
                  <Input
                    id="med_custom_category"
                    name="med_custom_category"
                    autoComplete="off"
                    placeholder="e.g. Electrolytes, Probiotics, Antihistamine, Topical Spray..."
                    value={formData.custom_category}
                    onChange={(e) => setFormData({ ...formData, custom_category: e.target.value })}
                    className="bg-white dark:bg-slate-900 border-emerald-300 dark:border-emerald-700"
                  />
                </div>
              )}

              {/* Quantity & Min Stock */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="med_quantity" className="text-slate-700 dark:text-slate-300 font-semibold text-xs">
                    Quantity *
                  </Label>
                  <Input
                    id="med_quantity"
                    name="med_quantity"
                    type="number"
                    step="0.1"
                    min="0"
                    required
                    value={formData.quantity}
                    onChange={(e) => setFormData({ ...formData, quantity: e.target.value })}
                    className="bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="med_min_stock" className="text-slate-700 dark:text-slate-300 font-semibold text-xs">
                    Min Alert Stock
                  </Label>
                  <Input
                    id="med_min_stock"
                    name="med_min_stock"
                    type="number"
                    step="0.1"
                    min="0"
                    placeholder="5"
                    value={formData.min_stock}
                    onChange={(e) => setFormData({ ...formData, min_stock: e.target.value })}
                    className="bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700"
                  />
                </div>
              </div>

              {/* Supplier & Batch */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="med_supplier" className="text-slate-700 dark:text-slate-300 font-semibold text-xs">
                    Supplier / Brand
                  </Label>
                  <Input
                    id="med_supplier"
                    name="med_supplier"
                    autoComplete="off"
                    placeholder="e.g. Zoetis, Univet, BAI, Belman"
                    value={formData.supplier}
                    onChange={(e) => setFormData({ ...formData, supplier: e.target.value })}
                    className="bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="med_batch" className="text-slate-700 dark:text-slate-300 font-semibold text-xs">
                    Batch / Lot Number
                  </Label>
                  <Input
                    id="med_batch"
                    name="med_batch"
                    autoComplete="off"
                    placeholder="e.g. LOT-2026-A1"
                    value={formData.batch_number}
                    onChange={(e) => setFormData({ ...formData, batch_number: e.target.value })}
                    className="bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700"
                  />
                </div>
              </div>

              {/* Expiry Date & Storage Location */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="med_expiry_date" className="text-slate-700 dark:text-slate-300 font-semibold text-xs">
                    Expiry Date
                  </Label>
                  <Input
                    id="med_expiry_date"
                    name="med_expiry_date"
                    type="date"
                    value={formData.expiry_date}
                    onChange={(e) => setFormData({ ...formData, expiry_date: e.target.value })}
                    className="bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="med_location" className="text-slate-700 dark:text-slate-300 font-semibold text-xs">
                    Storage Location
                  </Label>
                  <Input
                    id="med_location"
                    name="med_location"
                    autoComplete="off"
                    placeholder="e.g. Clinic Refrigerator, Cabinet A, Shelf 2"
                    value={formData.location}
                    onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                    className="bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700"
                  />
                </div>
              </div>

              {/* Weight-Based Dosage Rule (Kalkulasyon ng Dosis kada Timbang) */}
              <div className="rounded-xl border border-indigo-200 dark:border-indigo-900/50 bg-indigo-50/50 dark:bg-indigo-950/20 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-bold text-indigo-950 dark:text-indigo-300 uppercase tracking-wide flex items-center gap-1.5">
                    <Scale className="h-4 w-4 text-indigo-500" />
                    Patakaran sa Dosis ayon sa Timbang (Weight-Based Dosage Rule)
                  </Label>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Hal. Kada 10 kg, 0.5 ml
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                  <div className="space-y-1">
                    <Label htmlFor="dosage_amount" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Dosis (Amount)
                    </Label>
                    <Input
                      id="dosage_amount"
                      name="dosage_amount"
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="e.g. 0.5"
                      value={dosageConfig.amount}
                      onChange={(e) => setDosageConfig({ ...dosageConfig, amount: e.target.value })}
                      className="bg-white dark:bg-slate-900 h-10 rounded-xl font-bold"
                    />
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="dosage_unit" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Yunit
                    </Label>
                    <select
                      id="dosage_unit"
                      name="dosage_unit"
                      value={dosageConfig.unit}
                      onChange={(e) => setDosageConfig({ ...dosageConfig, unit: e.target.value })}
                      className="flex h-10 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    >
                      <option value="ml">ml (milliliter)</option>
                      <option value="dose">dose</option>
                      <option value="tablet">tablet</option>
                      <option value="vial">vial</option>
                      <option value="mg">mg</option>
                      <option value="g">g</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="dosage_weight" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Bawat Ilang Kilo (Body Weight)
                    </Label>
                    <div className="relative">
                      <Input
                        id="dosage_weight"
                        name="dosage_weight"
                        type="number"
                        step="1"
                        min="1"
                        placeholder="e.g. 10"
                        value={dosageConfig.weight}
                        onChange={(e) => setDosageConfig({ ...dosageConfig, weight: e.target.value })}
                        className="bg-white dark:bg-slate-900 h-10 rounded-xl font-bold pr-8"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">kg</span>
                    </div>
                  </div>
                </div>

                {dosageConfig.amount && dosageConfig.weight && parseFloat(dosageConfig.weight) > 0 ? (
                  <div className="p-2.5 rounded-lg bg-indigo-100/70 dark:bg-indigo-900/30 text-indigo-900 dark:text-indigo-200 text-xs flex items-center gap-2 border border-indigo-200 dark:border-indigo-800/40">
                    <Sparkles className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                    <span>
                      <strong>Aktibong Patakaran:</strong> Magbibigay ng <strong>{dosageConfig.amount} {dosageConfig.unit}</strong> kada <strong>{dosageConfig.weight} kg</strong> ng hayop. Halimbawa: ang <strong>50 kg</strong> na baka ay makakakuha ng <strong>{((50 / parseFloat(dosageConfig.weight)) * parseFloat(dosageConfig.amount)).toFixed(2)} {dosageConfig.unit}</strong>.
                    </span>
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    💡 <em>Opsiyonal: Kapag nilagyan mo ito, awtomatikong kakalkulahin at irerekomenda ng system ang tamang dosis batay sa timbang ng hayop kapag nag-administer sa Medical & Health.</em>
                  </p>
                )}
              </div>

              {/* Notes */}
              <div className="space-y-1.5">
                <Label htmlFor="med_notes" className="text-slate-700 dark:text-slate-300 font-semibold text-xs">
                  Indications / Dosage Notes
                </Label>
                <Input
                  id="med_notes"
                  name="med_notes"
                  autoComplete="off"
                  placeholder="e.g. 1ml per 10kg body weight IM, broad spectrum for pneumonia"
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  className="bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700"
                />
              </div>

              {/* Form Buttons */}
              <div className="pt-3 flex justify-end gap-3 border-t border-slate-200 dark:border-slate-800">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowModal(false)}
                  className="border-slate-300 text-slate-700 dark:border-slate-700 dark:text-slate-300"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={submitting}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white min-w-[120px]"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Saving...
                    </>
                  ) : editingItem ? (
                    "Update Stock"
                  ) : (
                    "Save Stock"
                  )}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
