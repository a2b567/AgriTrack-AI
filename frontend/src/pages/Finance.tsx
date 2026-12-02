import { useState, useEffect, useMemo } from "react"
import api from "@/services/api"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  DollarSign,
  Plus,
  X,
  ArrowUpRight,
  ArrowDownRight,
  TrendingUp,
  Pill,
  Wheat,
  Tag,
  Receipt,
  Search,
  Download,
  Edit2,
  Trash2,
  Check,
  Loader2,
  Tractor,
  CheckCircle2,
  Layers,
} from "lucide-react"

interface FinanceRecord {
  id: number
  type: "Income" | "Expense" | string
  category: string
  amount: number
  description: string
  date: string
  created_at?: string
}

interface MedicineItem {
  id: number
  item_name: string
  category: string
  quantity: number
  unit: string
  min_stock: number
  cost_per_unit: number
  supplier?: string
  batch_number?: string
  expiry_date?: string | null
  location?: string
  notes?: string
  dosage_amount?: number
  dosage_weight?: number
  dosage_unit?: string
}

interface FeedRecord {
  id: number
  feed_type: string
  quantity: number
  supplier: string
  cost: number
  estimated_days?: number
  date_recorded: string
}

interface LivestockItem {
  id: number
  animal_code: string
  rfid_number?: string
  animal_name?: string
  species: string
  breed: string
  gender: string
  weight: number
  health_status: string
  breeding_status?: string
  image_url?: string
}

type FinanceTab = "overview" | "medicine" | "feeds" | "sales"
type ModalMode = "medicine" | "feeds" | "sales" | "other"

function isMedicineExpense(rec: FinanceRecord): boolean {
  if (rec.type !== "Expense") return false
  const cat = (rec.category || "").toLowerCase()
  const desc = (rec.description || "").toLowerCase()
  return (
    cat.includes("med") ||
    cat.includes("gamot") ||
    cat.includes("vaccin") ||
    cat.includes("antibiotic") ||
    cat.includes("deworm") ||
    cat.includes("purga") ||
    cat.includes("vitamin") ||
    cat.includes("vet") ||
    cat.includes("drug") ||
    cat.includes("anti-inflammatory") ||
    cat.includes("wound") ||
    cat.includes("suppl") ||
    desc.includes("treatment")
  )
}

function isFeedExpense(rec: FinanceRecord): boolean {
  if (rec.type !== "Expense") return false
  const cat = (rec.category || "").toLowerCase()
  const desc = (rec.description || "").toLowerCase()
  return cat.includes("feed") || cat.includes("pakain") || desc.endsWith(" feed")
}

function isSalesIncome(rec: FinanceRecord): boolean {
  return rec.type === "Income"
}

function formatPHP(val?: number | null): string {
  const num = Number(val) || 0
  return `₱${num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

export default function Finance() {
  const [records, setRecords] = useState<FinanceRecord[]>(() => {
    try {
      const cached = sessionStorage.getItem("agritrack_finance_records")
      return cached ? JSON.parse(cached) : []
    } catch {
      return []
    }
  })
  const [medicines, setMedicines] = useState<MedicineItem[]>([])
  const [feedLogs, setFeedLogs] = useState<FeedRecord[]>([])
  const [animals, setAnimals] = useState<LivestockItem[]>([])
  const [loading, setLoading] = useState<boolean>(() => {
    try {
      return !sessionStorage.getItem("agritrack_finance_records")
    } catch {
      return true
    }
  })

  // Tabs & Filters
  const [activeTab, setActiveTab] = useState<FinanceTab>("overview")
  const [searchQuery, setSearchQuery] = useState("")
  const [typeFilter, setTypeFilter] = useState<"ALL" | "Income" | "Expense">("ALL")
  const [groupFilter, setGroupFilter] = useState<"ALL" | "medicine" | "feeds" | "sales" | "other">("ALL")

  // Inline medicine price editing
  const [editingMedPriceId, setEditingMedPriceId] = useState<number | null>(null)
  const [medPriceInput, setMedPriceInput] = useState<string>("")
  const [savingMedPrice, setSavingMedPrice] = useState(false)

  // Add / Edit Transaction Modal
  const [showModal, setShowModal] = useState(false)
  const [modalMode, setModalMode] = useState<ModalMode>("medicine")
  const [editingRecord, setEditingRecord] = useState<FinanceRecord | null>(null)
  const [submitting, setSubmitting] = useState(false)

  // Shared / Other form state
  const [formData, setFormData] = useState({
    type: "Expense",
    category: "Medicine",
    amount: "",
    description: "",
    date: new Date().toISOString().split("T")[0],
  })

  // Medicine costing helper state
  const [medForm, setMedForm] = useState({
    medicine_id: "",
    medicine_name: "",
    medicine_type: "Medicine",
    qty: "1",
    unit_price: "",
    update_stock_price: true,
    notes: "",
  })

  // Feeds costing helper state
  const [feedForm, setFeedForm] = useState({
    feed_type: "",
    qty: "1",
    unit_label: "sacks",
    unit_price: "",
    supplier: "",
  })

  // Sales (Nabenta) helper state
  const [saleForm, setSaleForm] = useState({
    animal_id: "",
    sale_item: "",
    buyer: "",
    weight_note: "",
    mark_as_sold: true,
  })

  const fetchAllData = async () => {
    try {
      const [finRes, medRes, feedRes, animRes] = await Promise.allSettled([
        api.get("/finance/"),
        api.get("/medicines/"),
        api.get("/feed/"),
        api.get("/livestock/"),
      ])

      if (finRes.status === "fulfilled" && Array.isArray(finRes.value.data)) {
        setRecords(finRes.value.data)
        try {
          sessionStorage.setItem("agritrack_finance_records", JSON.stringify(finRes.value.data))
        } catch {}
      }
      if (medRes.status === "fulfilled" && Array.isArray(medRes.value.data)) {
        setMedicines(medRes.value.data)
      }
      if (feedRes.status === "fulfilled" && Array.isArray(feedRes.value.data)) {
        setFeedLogs(feedRes.value.data)
      }
      if (animRes.status === "fulfilled" && Array.isArray(animRes.value.data)) {
        setAnimals(animRes.value.data)
      }
    } catch (error) {
      console.error("Failed to fetch finance data", error)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchAllData()
  }, [])

  // Categorized records
  const medicineRecords = useMemo(() => records.filter(isMedicineExpense), [records])
  const feedFinanceRecords = useMemo(() => records.filter(isFeedExpense), [records])
  const salesRecords = useMemo(() => records.filter(isSalesIncome), [records])
  const otherExpenseRecords = useMemo(
    () => records.filter((r) => r.type === "Expense" && !isMedicineExpense(r) && !isFeedExpense(r)),
    [records]
  )

  const soldAnimals = useMemo(
    () => animals.filter((a) => (a.health_status || "").toLowerCase() === "sold"),
    [animals]
  )

  // Totals
  const totals = useMemo(() => {
    const totalIncome = salesRecords.reduce((sum, r) => sum + (Number(r.amount) || 0), 0)
    const totalExpense = records
      .filter((r) => r.type === "Expense")
      .reduce((sum, r) => sum + (Number(r.amount) || 0), 0)
    const netProfit = totalIncome - totalExpense

    const medicineExpensesTotal = medicineRecords.reduce((sum, r) => sum + (Number(r.amount) || 0), 0)
    const medicineInventoryTotal = medicines.reduce(
      (sum, m) => sum + (Number(m.quantity) || 0) * (Number(m.cost_per_unit) || 0),
      0
    )

    const feedFinanceTotal = feedFinanceRecords.reduce((sum, r) => sum + (Number(r.amount) || 0), 0)
    const feedLogsTotal = feedLogs.reduce((sum, f) => sum + (Number(f.cost) || 0), 0)
    const feedTotalKg = feedLogs.reduce((sum, f) => sum + (Number(f.quantity) || 0), 0)
    const effectiveFeedTotal = Math.max(feedFinanceTotal, feedLogsTotal)

    const otherExpensesTotal = otherExpenseRecords.reduce((sum, r) => sum + (Number(r.amount) || 0), 0)

    return {
      totalIncome,
      totalExpense,
      netProfit,
      medicineExpensesTotal,
      medicineInventoryTotal,
      feedFinanceTotal,
      feedLogsTotal,
      effectiveFeedTotal,
      feedTotalKg,
      otherExpensesTotal,
    }
  }, [records, medicineRecords, medicines, feedFinanceRecords, feedLogs, salesRecords, otherExpenseRecords])

  // Filtered overview table
  const filteredOverviewRecords = useMemo(() => {
    const q = searchQuery.toLowerCase().trim()
    return records.filter((rec) => {
      const matchesType = typeFilter === "ALL" || rec.type === typeFilter
      const matchesGroup =
        groupFilter === "ALL" ||
        (groupFilter === "medicine" && isMedicineExpense(rec)) ||
        (groupFilter === "feeds" && isFeedExpense(rec)) ||
        (groupFilter === "sales" && isSalesIncome(rec)) ||
        (groupFilter === "other" && rec.type === "Expense" && !isMedicineExpense(rec) && !isFeedExpense(rec))
      const matchesSearch =
        !q ||
        (rec.category || "").toLowerCase().includes(q) ||
        (rec.description || "").toLowerCase().includes(q) ||
        (rec.type || "").toLowerCase().includes(q)
      return matchesType && matchesGroup && matchesSearch
    })
  }, [records, searchQuery, typeFilter, groupFilter])

  // Open modal in specific quick mode
  const openAddModal = (mode: ModalMode = "medicine", prefillAnimal?: LivestockItem) => {
    setEditingRecord(null)
    setModalMode(mode)
    const todayStr = new Date().toISOString().split("T")[0]

    setMedForm({
      medicine_id: "",
      medicine_name: "",
      medicine_type: "Medicine",
      qty: "1",
      unit_price: "",
      update_stock_price: true,
      notes: "",
    })
    setFeedForm({
      feed_type: "",
      qty: "1",
      unit_label: "sacks",
      unit_price: "",
      supplier: "",
    })
    setSaleForm({
      animal_id: prefillAnimal ? prefillAnimal.id.toString() : "",
      sale_item: prefillAnimal
        ? `Sold ${prefillAnimal.species} (Tag: ${prefillAnimal.animal_code}${prefillAnimal.breed ? ` • ${prefillAnimal.breed}` : ""})`
        : "",
      buyer: "",
      weight_note: prefillAnimal?.weight ? `${prefillAnimal.weight} kg` : "",
      mark_as_sold: prefillAnimal ? false : true,
    })

    if (mode === "medicine") {
      setFormData({ type: "Expense", category: "Medicine", amount: "", description: "", date: todayStr })
    } else if (mode === "feeds") {
      setFormData({ type: "Expense", category: "Feed", amount: "", description: "", date: todayStr })
    } else if (mode === "sales") {
      setFormData({ type: "Income", category: "Livestock Sale", amount: "", description: "", date: todayStr })
    } else {
      setFormData({ type: "Expense", category: "", amount: "", description: "", date: todayStr })
    }

    setShowModal(true)
  }

  const openEditModal = (rec: FinanceRecord) => {
    setEditingRecord(rec)
    setModalMode("other")
    setFormData({
      type: rec.type || "Expense",
      category: rec.category || "",
      amount: rec.amount?.toString() || "0",
      description: rec.description || "",
      date: rec.date ? rec.date.split("T")[0] : new Date().toISOString().split("T")[0],
    })
    setShowModal(true)
  }

  // Auto-calculate medicine total when qty or unit_price changes
  const handleMedPriceOrQtyChange = (nextQty: string, nextUnitPrice: string) => {
    setMedForm((prev) => ({ ...prev, qty: nextQty, unit_price: nextUnitPrice }))
    const q = parseFloat(nextQty)
    const p = parseFloat(nextUnitPrice)
    if (!isNaN(q) && !isNaN(p) && q > 0 && p >= 0) {
      setFormData((prev) => ({ ...prev, amount: (q * p).toFixed(2) }))
    }
  }

  // Auto-calculate feed total when qty or unit_price changes
  const handleFeedPriceOrQtyChange = (nextQty: string, nextUnitPrice: string) => {
    setFeedForm((prev) => ({ ...prev, qty: nextQty, unit_price: nextUnitPrice }))
    const q = parseFloat(nextQty)
    const p = parseFloat(nextUnitPrice)
    if (!isNaN(q) && !isNaN(p) && q > 0 && p >= 0) {
      setFormData((prev) => ({ ...prev, amount: (q * p).toFixed(2) }))
    }
  }

  // Handle Medicine picker in Finance modal
  const handlePickMedicineInModal = (medId: string) => {
    const med = medicines.find((m) => m.id.toString() === medId)
    if (!med) {
      setMedForm((prev) => ({ ...prev, medicine_id: "" }))
      return
    }
    const unitPriceStr = med.cost_per_unit > 0 ? med.cost_per_unit.toString() : medForm.unit_price
    setMedForm((prev) => ({
      ...prev,
      medicine_id: medId,
      medicine_name: med.item_name,
      medicine_type: med.category || "Medicine",
      unit_price: unitPriceStr,
    }))
    const q = parseFloat(medForm.qty) || 1
    const p = parseFloat(unitPriceStr)
    if (!isNaN(p) && p > 0) {
      setFormData((prev) => ({ ...prev, amount: (q * p).toFixed(2) }))
    }
  }

  // Handle Animal picker in Sales modal
  const handlePickAnimalInSaleModal = (animalId: string) => {
    const anim = animals.find((a) => a.id.toString() === animalId)
    if (!anim) {
      setSaleForm((prev) => ({ ...prev, animal_id: "" }))
      return
    }
    const isAlreadySold = (anim.health_status || "").toLowerCase() === "sold"
    setSaleForm((prev) => ({
      ...prev,
      animal_id: animalId,
      sale_item: `Sold ${anim.species} (Tag: ${anim.animal_code}${anim.breed ? ` • ${anim.breed}` : ""})`,
      weight_note: anim.weight ? `${anim.weight} kg` : "",
      mark_as_sold: !isAlreadySold,
    }))
  }

  // Save inline medicine price in Gamot Price List
  const handleSaveMedUnitPrice = async (med: MedicineItem) => {
    const parsedPrice = parseFloat(medPriceInput)
    if (isNaN(parsedPrice) || parsedPrice < 0) {
      alert("Pakilagay ng tamang presyo (₱).")
      return
    }
    try {
      setSavingMedPrice(true)
      await api.put(`/medicines/${med.id}`, {
        ...med,
        cost_per_unit: parsedPrice,
      })
      setMedicines((prev) =>
        prev.map((m) => (m.id === med.id ? { ...m, cost_per_unit: parsedPrice } : m))
      )
      setEditingMedPriceId(null)
    } catch (err) {
      console.error("Failed to update medicine unit price", err)
      alert("Hindi na-save ang presyo ng gamot.")
    } finally {
      setSavingMedPrice(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    const parsedAmount = parseFloat(formData.amount)
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      alert("Pakilagay ng tamang halaga (Amount in ₱).")
      return
    }

    try {
      setSubmitting(true)
      const isoDate = new Date(formData.date).toISOString()

      if (editingRecord) {
        await api.put(`/finance/${editingRecord.id}`, {
          type: formData.type,
          category: formData.category.trim() || "General",
          amount: parsedAmount,
          description: formData.description.trim(),
          date: isoDate,
        })
      } else if (modalMode === "medicine") {
        const medName = medForm.medicine_name.trim() || "Medicine Purchase"
        const qtyNum = parseFloat(medForm.qty) || 1
        const unitPriceNum = parseFloat(medForm.unit_price) || 0
        const breakdownStr =
          unitPriceNum > 0
            ? `${medName} (${qtyNum} × ₱${unitPriceNum.toFixed(2)})${medForm.notes.trim() ? ` — ${medForm.notes.trim()}` : ""}`
            : `${medName}${medForm.notes.trim() ? ` — ${medForm.notes.trim()}` : ""}`

        await api.post("/finance/", {
          type: "Expense",
          category: medForm.medicine_type ? `Medicine (${medForm.medicine_type})` : "Medicine",
          amount: parsedAmount,
          description: breakdownStr,
          date: isoDate,
        })

        // Also update the unit price on Medicine Stock if requested
        if (medForm.medicine_id && medForm.update_stock_price && unitPriceNum > 0) {
          const pickedMed = medicines.find((m) => m.id.toString() === medForm.medicine_id)
          if (pickedMed) {
            await api.put(`/medicines/${pickedMed.id}`, {
              ...pickedMed,
              cost_per_unit: unitPriceNum,
            }).catch(console.error)
          }
        }
      } else if (modalMode === "feeds") {
        const fType = feedForm.feed_type.trim() || "Feeds"
        const qtyNum = parseFloat(feedForm.qty) || 1
        const unitPriceNum = parseFloat(feedForm.unit_price) || 0
        const parts = [fType]
        if (unitPriceNum > 0) {
          parts.push(`(${qtyNum} ${feedForm.unit_label} × ₱${unitPriceNum.toFixed(2)})`)
        } else if (qtyNum > 0) {
          parts.push(`(${qtyNum} ${feedForm.unit_label})`)
        }
        if (feedForm.supplier.trim()) {
          parts.push(`• Supplier: ${feedForm.supplier.trim()}`)
        }

        await api.post("/finance/", {
          type: "Expense",
          category: "Feed",
          amount: parsedAmount,
          description: parts.join(" "),
          date: isoDate,
        })
      } else if (modalMode === "sales") {
        const pickedAnimal = animals.find((a) => a.id.toString() === saleForm.animal_id)
        const baseDesc =
          saleForm.sale_item.trim() ||
          (pickedAnimal ? `Sold ${pickedAnimal.species} (Tag: ${pickedAnimal.animal_code})` : "Livestock Sale")
        const details: string[] = [baseDesc]
        if (saleForm.weight_note.trim()) details.push(`Weight: ${saleForm.weight_note.trim()}`)
        if (saleForm.buyer.trim()) details.push(`Buyer: ${saleForm.buyer.trim()}`)

        await api.post("/finance/", {
          type: "Income",
          category: "Livestock Sale",
          amount: parsedAmount,
          description: details.join(" • "),
          date: isoDate,
        })

        // Automatically mark selected animal as Sold if checkbox is checked
        if (pickedAnimal && saleForm.mark_as_sold && (pickedAnimal.health_status || "").toLowerCase() !== "sold") {
          await api.put(`/livestock/${pickedAnimal.id}`, {
            ...pickedAnimal,
            health_status: "Sold",
          }).catch(console.error)
        }
      } else {
        await api.post("/finance/", {
          type: formData.type,
          category: formData.category.trim() || (formData.type === "Income" ? "Other Income" : "Other Expense"),
          amount: parsedAmount,
          description: formData.description.trim(),
          date: isoDate,
        })
      }

      setShowModal(false)
      setEditingRecord(null)
      await fetchAllData()
    } catch (error) {
      console.error("Failed to save finance record", error)
      alert("Hindi na-save ang financial record. Pakisubukang muli.")
    } finally {
      setSubmitting(false)
    }
  }

  const handleDeleteRecord = async (rec: FinanceRecord) => {
    if (!window.confirm(`Sigurado ka bang buburahin ang record na "${rec.description || rec.category}" (${formatPHP(rec.amount)})?`)) {
      return
    }
    try {
      await api.delete(`/finance/${rec.id}`)
      setRecords((prev) => {
        const next = prev.filter((r) => r.id !== rec.id)
        try {
          sessionStorage.setItem("agritrack_finance_records", JSON.stringify(next))
        } catch {}
        return next
      })
    } catch (err) {
      console.error("Failed to delete finance record", err)
      alert("Hindi nabura ang record.")
    }
  }

  const exportToCSV = () => {
    const headers = ["ID", "Date", "Type", "Category", "Description", "Amount (PHP)"]
    const rows = records.map((r) => [
      r.id,
      `"${new Date(r.date).toLocaleDateString()}"`,
      `"${r.type}"`,
      `"${r.category || ""}"`,
      `"${(r.description || "").replace(/"/g, '""')}"`,
      r.type === "Income" ? r.amount.toFixed(2) : (-r.amount).toFixed(2),
    ])
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n")
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" })
    const link = document.createElement("a")
    link.href = URL.createObjectURL(blob)
    link.download = `agritrack_finance_costing_sales_${new Date().toISOString().split("T")[0]}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  const getCategoryBadgeStyle = (rec: FinanceRecord) => {
    if (isSalesIncome(rec)) {
      return "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/40"
    }
    if (isMedicineExpense(rec)) {
      return "bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800/40"
    }
    if (isFeedExpense(rec)) {
      return "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/40"
    }
    return "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"
  }

  // Helper to check if a Sold animal already has a matching Sale record in Finance
  const hasLoggedSaleForAnimal = (animal: LivestockItem) => {
    const code = (animal.animal_code || "").toLowerCase().trim()
    if (!code) return false
    return salesRecords.some((r) => (r.description || "").toLowerCase().includes(code))
  }

  return (
    <div className="space-y-6 w-full pb-12 min-w-0">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white flex items-center gap-3">
            <span className="p-2 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
              <DollarSign className="h-6 w-6" />
            </span>
            Finance — Costing &amp; Sales Center
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Lahat ng presyo at breakdown ng gamot, feeds (pakain), gastos, at mga nabentang hayop (sales) sa isang lugar.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            onClick={exportToCSV}
            className="border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 text-xs sm:text-sm"
          >
            <Download className="mr-1.5 h-4 w-4" /> Export CSV
          </Button>
          <Button
            onClick={() => openAddModal("medicine")}
            className="bg-blue-600 hover:bg-blue-500 text-white text-xs sm:text-sm"
          >
            <Pill className="mr-1.5 h-4 w-4" /> + Gastos sa Gamot
          </Button>
          <Button
            onClick={() => openAddModal("feeds")}
            className="bg-amber-600 hover:bg-amber-500 text-white text-xs sm:text-sm"
          >
            <Wheat className="mr-1.5 h-4 w-4" /> + Gastos sa Feeds
          </Button>
          <Button
            onClick={() => openAddModal("sales")}
            className="bg-emerald-600 hover:bg-emerald-500 text-white shadow-md shadow-emerald-950/20 text-xs sm:text-sm"
          >
            <Tag className="mr-1.5 h-4 w-4" /> + Itala ang Benta (Sales)
          </Button>
        </div>
      </div>

      {/* Main Financial KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="border border-emerald-200/80 dark:border-emerald-900/50 bg-white dark:bg-slate-900 shadow-sm">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                Total Sales / Income (Kita at Nabenta)
              </p>
              <h3 className="text-2xl sm:text-3xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1.5">
                {formatPHP(totals.totalIncome)}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {salesRecords.length} naitalang benta / kita
              </p>
            </div>
            <div className="h-12 w-12 bg-emerald-100 dark:bg-emerald-950/60 rounded-2xl flex items-center justify-center shrink-0">
              <ArrowUpRight className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
            </div>
          </CardContent>
        </Card>

        <Card className="border border-rose-200/80 dark:border-rose-900/50 bg-white dark:bg-slate-900 shadow-sm">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                Total Expenses (Kabuuang Gastos)
              </p>
              <h3 className="text-2xl sm:text-3xl font-extrabold text-rose-600 dark:text-rose-400 mt-1.5">
                {formatPHP(totals.totalExpense)}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Gamot + Feeds + Ibang Gastos
              </p>
            </div>
            <div className="h-12 w-12 bg-rose-100 dark:bg-rose-950/60 rounded-2xl flex items-center justify-center shrink-0">
              <ArrowDownRight className="h-6 w-6 text-rose-600 dark:text-rose-400" />
            </div>
          </CardContent>
        </Card>

        <Card className="border border-indigo-200/80 dark:border-indigo-900/50 bg-white dark:bg-slate-900 shadow-sm">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                Net Profit (Netong Tubo / Balanse)
              </p>
              <h3
                className={`text-2xl sm:text-3xl font-extrabold mt-1.5 ${
                  totals.netProfit >= 0
                    ? "text-indigo-600 dark:text-indigo-400"
                    : "text-rose-600 dark:text-rose-400"
                }`}
              >
                {totals.netProfit < 0 ? "-" : ""}
                {formatPHP(Math.abs(totals.netProfit))}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Total Sales minus Total Expenses
              </p>
            </div>
            <div className="h-12 w-12 bg-indigo-100 dark:bg-indigo-950/60 rounded-2xl flex items-center justify-center shrink-0">
              <TrendingUp className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Category Breakdown Summary Cards (Clickable to jump to tab) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card
          onClick={() => setActiveTab("medicine")}
          className={`cursor-pointer transition-all hover:-translate-y-0.5 hover:shadow-md border ${
            activeTab === "medicine"
              ? "border-blue-500 ring-2 ring-blue-500/20 bg-blue-50/40 dark:bg-blue-950/20"
              : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
          }`}
        >
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                Gamot (Medicine Cost)
              </span>
              <Pill className="h-4 w-4 text-blue-500" />
            </div>
            <div className="mt-2 text-xl font-extrabold text-slate-900 dark:text-white">
              {formatPHP(totals.medicineExpensesTotal)}
            </div>
            <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>{medicineRecords.length} gastos sa gamot</span>
              <span className="text-blue-600 dark:text-blue-400 font-semibold">
                Stock Value: {formatPHP(totals.medicineInventoryTotal)}
              </span>
            </div>
          </CardContent>
        </Card>

        <Card
          onClick={() => setActiveTab("feeds")}
          className={`cursor-pointer transition-all hover:-translate-y-0.5 hover:shadow-md border ${
            activeTab === "feeds"
              ? "border-amber-500 ring-2 ring-amber-500/20 bg-amber-50/40 dark:bg-amber-950/20"
              : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
          }`}
        >
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                Feeds (Pakain Cost)
              </span>
              <Wheat className="h-4 w-4 text-amber-500" />
            </div>
            <div className="mt-2 text-xl font-extrabold text-slate-900 dark:text-white">
              {formatPHP(totals.effectiveFeedTotal)}
            </div>
            <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>{Math.max(feedFinanceRecords.length, feedLogs.length)} feed records</span>
              {totals.feedTotalKg > 0 && (
                <span className="text-amber-600 dark:text-amber-400 font-semibold">
                  {totals.feedTotalKg.toLocaleString()} kg total
                </span>
              )}
            </div>
          </CardContent>
        </Card>

        <Card
          onClick={() => setActiveTab("sales")}
          className={`cursor-pointer transition-all hover:-translate-y-0.5 hover:shadow-md border ${
            activeTab === "sales"
              ? "border-emerald-500 ring-2 ring-emerald-500/20 bg-emerald-50/40 dark:bg-emerald-950/20"
              : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
          }`}
        >
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                Nabenta (Livestock Sales)
              </span>
              <Tag className="h-4 w-4 text-emerald-500" />
            </div>
            <div className="mt-2 text-xl font-extrabold text-emerald-600 dark:text-emerald-400">
              {formatPHP(totals.totalIncome)}
            </div>
            <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>{salesRecords.length} sales logged</span>
              <span className="text-indigo-600 dark:text-indigo-400 font-semibold">
                {soldAnimals.length} hayop na Sold
              </span>
            </div>
          </CardContent>
        </Card>

        <Card
          onClick={() => {
            setActiveTab("overview")
            setGroupFilter("other")
            setTypeFilter("Expense")
          }}
          className="cursor-pointer transition-all hover:-translate-y-0.5 hover:shadow-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
        >
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Other Expenses (Ibang Gastos)
              </span>
              <Receipt className="h-4 w-4 text-slate-400" />
            </div>
            <div className="mt-2 text-xl font-extrabold text-slate-900 dark:text-white">
              {formatPHP(totals.otherExpensesTotal)}
            </div>
            <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>{otherExpenseRecords.length} other entries</span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  openAddModal("other")
                }}
                className="text-emerald-600 dark:text-emerald-400 font-semibold hover:underline"
              >
                + Add Other
              </button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 border-b border-slate-200 dark:border-slate-800">
        {(
          [
            { id: "overview", label: "Lahat ng Costing & Sales", icon: Layers, count: records.length },
            { id: "medicine", label: "Gamot (Price & Total)", icon: Pill, count: medicineRecords.length },
            { id: "feeds", label: "Feeds (Pakain)", icon: Wheat, count: Math.max(feedFinanceRecords.length, feedLogs.length) },
            { id: "sales", label: "Nabenta / Sales", icon: Tag, count: salesRecords.length + soldAnimals.length },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon
          const isActive = activeTab === tab.id
          return (
            <button
              key={tab.id}
              onClick={() => {
                setActiveTab(tab.id)
                if (tab.id === "overview") {
                  setGroupFilter("ALL")
                  setTypeFilter("ALL")
                }
              }}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-t-xl text-xs sm:text-sm font-bold whitespace-nowrap transition-all border-b-2 ${
                isActive
                  ? "border-emerald-500 text-emerald-700 dark:text-emerald-400 bg-emerald-50/60 dark:bg-emerald-950/30"
                  : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 hover:bg-slate-100/60 dark:hover:bg-slate-800/40"
              }`}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                  isActive
                    ? "bg-emerald-600 text-white"
                    : "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                }`}
              >
                {tab.count}
              </span>
            </button>
          )
        })}
      </div>

      {/* TAB 1: OVERVIEW (ALL TRANSACTIONS) */}
      {activeTab === "overview" && (
        <Card className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
          <CardHeader className="p-4 border-b border-slate-200 dark:border-slate-800">
            <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <Input
                  placeholder="Maghanap ng gamot, feeds, nabenta, o deskripsyon..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9 bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value as any)}
                  aria-label="Filter by Transaction Type"
                  className="h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  <option value="ALL">All Types (Kita &amp; Gastos)</option>
                  <option value="Income">Income / Sales (Kita)</option>
                  <option value="Expense">Expense (Gastos)</option>
                </select>

                <select
                  value={groupFilter}
                  onChange={(e) => setGroupFilter(e.target.value as any)}
                  aria-label="Filter by Costing Group"
                  className="h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  <option value="ALL">All Categories</option>
                  <option value="medicine">💊 Gamot (Medicine)</option>
                  <option value="feeds">🌾 Feeds (Pakain)</option>
                  <option value="sales">🏷️ Nabenta (Sales)</option>
                  <option value="other">📋 Other Expenses</option>
                </select>

                <Button
                  size="sm"
                  onClick={() => openAddModal("other")}
                  variant="outline"
                  className="h-9 text-xs border-slate-300 dark:border-slate-700"
                >
                  <Plus className="h-3.5 w-3.5 mr-1" /> Add Record
                </Button>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            {loading ? (
              <div className="py-16 text-center text-slate-400">
                <Loader2 className="h-7 w-7 animate-spin mx-auto text-emerald-500 mb-2" />
                <p>Loading finance records...</p>
              </div>
            ) : filteredOverviewRecords.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
                <div className="h-16 w-16 bg-slate-100 dark:bg-slate-800 rounded-full flex items-center justify-center mb-3">
                  <DollarSign className="h-8 w-8 text-slate-400" />
                </div>
                <h3 className="text-lg font-bold text-slate-800 dark:text-white">
                  Walang nahanap na financial record
                </h3>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-sm">
                  Simulan ang pagtatala ng gastos sa gamot, feeds, o mga nabentang hayop gamit ang mga button sa itaas.
                </p>
              </div>
            ) : (
              <>
                {/* Mobile Card List */}
                <div className="divide-y divide-slate-200 dark:divide-slate-800 md:hidden">
                  {filteredOverviewRecords.map((rec) => (
                    <div key={rec.id} className="p-4 space-y-2 hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                rec.type === "Income"
                                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                                  : "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                              }`}
                            >
                              {rec.type === "Income" ? "Sales / Income" : "Expense"}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${getCategoryBadgeStyle(rec)}`}
                            >
                              {rec.category || "General"}
                            </span>
                          </div>
                          <p className="text-sm font-semibold text-slate-900 dark:text-white mt-1.5 break-words">
                            {rec.description || "—"}
                          </p>
                        </div>
                        <span
                          className={`text-base font-extrabold shrink-0 ${
                            rec.type === "Income"
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-rose-600 dark:text-rose-400"
                          }`}
                        >
                          {rec.type === "Income" ? "+" : "-"}
                          {formatPHP(rec.amount)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between pt-1.5 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500">
                        <span>{new Date(rec.date).toLocaleDateString()}</span>
                        <div className="flex items-center gap-1">
                          <Button variant="ghost" size="sm" onClick={() => openEditModal(rec)} className="h-7 w-7 p-0 text-indigo-600 dark:text-indigo-400">
                            <Edit2 className="h-3.5 w-3.5" />
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => handleDeleteRecord(rec)} className="h-7 w-7 p-0 text-rose-500">
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop Table */}
                <div className="hidden md:block w-full overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="text-xs text-slate-600 dark:text-slate-300 uppercase bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Date</th>
                        <th className="px-3 py-3 font-semibold">Type</th>
                        <th className="px-3 py-3 font-semibold">Category</th>
                        <th className="px-4 py-3 font-semibold">Description / Breakdown</th>
                        <th className="px-4 py-3 text-right font-semibold">Amount (₱)</th>
                        <th className="px-4 py-3 text-right font-semibold">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredOverviewRecords.map((rec) => (
                        <tr
                          key={rec.id}
                          className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors"
                        >
                          <td className="px-4 py-3.5 whitespace-nowrap font-medium text-slate-800 dark:text-slate-200">
                            {new Date(rec.date).toLocaleDateString()}
                          </td>
                          <td className="px-3 py-3.5 whitespace-nowrap">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                                rec.type === "Income"
                                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                                  : "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                              }`}
                            >
                              {rec.type === "Income" ? "Sales / Income" : "Expense"}
                            </span>
                          </td>
                          <td className="px-3 py-3.5 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${getCategoryBadgeStyle(
                                rec
                              )}`}
                            >
                              {rec.category || "General"}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-slate-700 dark:text-slate-300 break-words">
                            {rec.description || "—"}
                          </td>
                          <td
                            className={`px-4 py-3.5 text-right whitespace-nowrap font-extrabold ${
                              rec.type === "Income"
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-rose-600 dark:text-rose-400"
                            }`}
                          >
                            {rec.type === "Income" ? "+" : "-"}
                            {formatPHP(rec.amount)}
                          </td>
                          <td className="px-4 py-3.5 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => openEditModal(rec)}
                                className="h-8 w-8 p-0 text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/40"
                                title="Edit record"
                              >
                                <Edit2 className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleDeleteRecord(rec)}
                                className="h-8 w-8 p-0 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                                title="Delete record"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      )}

      {/* TAB 2: GAMOT (MEDICINE PRICE & TOTAL BREAKDOWN) */}
      {activeTab === "medicine" && (
        <div className="space-y-6">
          {/* Section A: Logged Medicine Purchase Expenses */}
          <Card className="border border-blue-200/70 dark:border-blue-900/50 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
            <CardHeader className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Pill className="h-5 w-5 text-blue-500" />
                  Breakdown ng Gastos sa Gamot (Medicine Purchases &amp; Expenses)
                </CardTitle>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Lahat ng naitalang biniling gamot at ang kabuuang gastos sa pagpapagamot.
                </p>
              </div>
              <div className="flex items-center gap-3">
                <div className="text-right">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Total Medicine Expense</span>
                  <span className="text-lg font-extrabold text-rose-600 dark:text-rose-400">
                    {formatPHP(totals.medicineExpensesTotal)}
                  </span>
                </div>
                <Button
                  size="sm"
                  onClick={() => openAddModal("medicine")}
                  className="bg-blue-600 hover:bg-blue-500 text-white"
                >
                  <Plus className="h-4 w-4 mr-1" /> Magtala ng Gamot Cost
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {medicineRecords.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  Wala pang naitalang gastos sa gamot. I-click ang <strong>"+ Magtala ng Gamot Cost"</strong> para magdagdag ng presyo ng biniling gamot.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="text-xs uppercase bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        <th className="px-5 py-3 font-semibold">Petsa</th>
                        <th className="px-4 py-3 font-semibold">Uri / Category</th>
                        <th className="px-4 py-3 font-semibold">Gamot at Detalye ng Presyo</th>
                        <th className="px-5 py-3 text-right font-semibold">Total (₱)</th>
                        <th className="px-4 py-3 text-right font-semibold">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {medicineRecords.map((rec) => (
                        <tr key={rec.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                          <td className="px-5 py-3.5 whitespace-nowrap font-medium text-slate-700 dark:text-slate-200">
                            {new Date(rec.date).toLocaleDateString()}
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300">
                              {rec.category}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-slate-800 dark:text-slate-200 font-medium">
                            {rec.description}
                          </td>
                          <td className="px-5 py-3.5 text-right whitespace-nowrap font-extrabold text-rose-600 dark:text-rose-400">
                            {formatPHP(rec.amount)}
                          </td>
                          <td className="px-4 py-3.5 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => openEditModal(rec)}
                                className="h-8 w-8 p-0 text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400"
                              >
                                <Edit2 className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleDeleteRecord(rec)}
                                className="h-8 w-8 p-0 text-rose-500 hover:bg-rose-50"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-blue-50/60 dark:bg-blue-950/30 font-extrabold border-t-2 border-blue-200 dark:border-blue-900">
                        <td colSpan={3} className="px-5 py-3 text-right text-slate-800 dark:text-slate-100">
                          KABUUANG GASTOS SA GAMOT (TOTAL MEDICINE EXPENSES):
                        </td>
                        <td className="px-5 py-3 text-right text-rose-600 dark:text-rose-400 text-base">
                          {formatPHP(totals.medicineExpensesTotal)}
                        </td>
                        <td />
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Section B: Medicine Stock Price Breakdown (Unit Price & Stock Valuation) */}
          <Card className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
            <CardHeader className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Receipt className="h-5 w-5 text-emerald-500" />
                  Price List ng mga Gamot sa Stock (Unit Price &amp; Total Value)
                </CardTitle>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Dito mo pwedeng ilagay o i-edit ang presyo ng bawat gamot na nasa Medicine Stock para makita ang kabuuang halaga.
                </p>
              </div>
              <div className="text-right">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Total Stock Valuation</span>
                <span className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
                  {formatPHP(totals.medicineInventoryTotal)}
                </span>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {medicines.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500">
                  Walang nakarehistrong gamot sa Medicine Stock.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="text-xs uppercase bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        <th className="px-5 py-3 font-semibold">Pangalan ng Gamot</th>
                        <th className="px-4 py-3 font-semibold">Uri (Type)</th>
                        <th className="px-4 py-3 font-semibold text-right">Stock Qty</th>
                        <th className="px-4 py-3 font-semibold text-right">Price / Unit (₱)</th>
                        <th className="px-5 py-3 font-semibold text-right">Total Value (₱)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {medicines.map((med) => {
                        const rowTotal = (med.quantity || 0) * (med.cost_per_unit || 0)
                        const isEditingPrice = editingMedPriceId === med.id
                        return (
                          <tr key={med.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                            <td className="px-5 py-3.5 font-bold text-slate-900 dark:text-white">
                              {med.item_name}
                              {med.supplier && (
                                <span className="block text-[11px] font-normal text-slate-400">
                                  Supplier: {med.supplier}
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3.5 whitespace-nowrap">
                              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                {med.category}
                              </span>
                            </td>
                            <td className="px-4 py-3.5 whitespace-nowrap text-right font-semibold text-slate-700 dark:text-slate-300">
                              {med.quantity} <span className="text-xs font-normal text-slate-400">{med.unit}</span>
                            </td>
                            <td className="px-4 py-3.5 whitespace-nowrap text-right">
                              {isEditingPrice ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <Input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={medPriceInput}
                                    onChange={(e) => setMedPriceInput(e.target.value)}
                                    className="h-8 w-24 text-right text-xs font-bold bg-white dark:bg-slate-800"
                                    autoFocus
                                  />
                                  <Button
                                    size="sm"
                                    disabled={savingMedPrice}
                                    onClick={() => handleSaveMedUnitPrice(med)}
                                    className="h-8 px-2 bg-emerald-600 hover:bg-emerald-500 text-white"
                                    title="Save Price"
                                  >
                                    <Check className="h-3.5 w-3.5" />
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => setEditingMedPriceId(null)}
                                    className="h-8 px-2 text-slate-400"
                                    title="Cancel"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </Button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingMedPriceId(med.id)
                                    setMedPriceInput((med.cost_per_unit || 0).toString())
                                  }}
                                  className="inline-flex items-center gap-1.5 font-bold text-slate-900 dark:text-white hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors"
                                  title="I-click para i-edit ang presyo bawat unit"
                                >
                                  {formatPHP(med.cost_per_unit)}
                                  <Edit2 className="h-3 w-3 text-slate-400" />
                                </button>
                              )}
                            </td>
                            <td className="px-5 py-3.5 whitespace-nowrap text-right font-extrabold text-emerald-600 dark:text-emerald-400">
                              {formatPHP(rowTotal)}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="bg-emerald-50/60 dark:bg-emerald-950/30 font-extrabold border-t-2 border-emerald-200 dark:border-emerald-900">
                        <td colSpan={4} className="px-5 py-3 text-right text-slate-800 dark:text-slate-100">
                          KABUUANG HALAGA NG GAMOT SA STOCK (TOTAL INVENTORY VALUE):
                        </td>
                        <td className="px-5 py-3 text-right text-emerald-600 dark:text-emerald-400 text-base">
                          {formatPHP(totals.medicineInventoryTotal)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 3: FEEDS (PAKAIN BREAKDOWN & TOTAL) */}
      {activeTab === "feeds" && (
        <div className="space-y-6">
          <Card className="border border-amber-200/70 dark:border-amber-900/50 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
            <CardHeader className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Wheat className="h-5 w-5 text-amber-500" />
                  Breakdown ng Gastos sa Feeds / Pakain
                </CardTitle>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Pinagsamang listahan ng mga pakain at kabuuang gastos sa feeds.
                </p>
              </div>
              <div className="flex items-center gap-3">
                <div className="text-right">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Total Feeds Cost</span>
                  <span className="text-lg font-extrabold text-amber-600 dark:text-amber-400">
                    {formatPHP(totals.effectiveFeedTotal)}
                  </span>
                </div>
                <Button
                  size="sm"
                  onClick={() => openAddModal("feeds")}
                  className="bg-amber-600 hover:bg-amber-500 text-white"
                >
                  <Plus className="h-4 w-4 mr-1" /> Magtala ng Feeds Cost
                </Button>
              </div>
            </CardHeader>

            <CardContent className="p-0">
              {feedFinanceRecords.length === 0 && feedLogs.length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                  Wala pang naitalang gastos sa feeds. I-click ang <strong>"+ Magtala ng Feeds Cost"</strong> sa itaas.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="text-xs uppercase bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        <th className="px-5 py-3 font-semibold">Petsa</th>
                        <th className="px-4 py-3 font-semibold">Category</th>
                        <th className="px-4 py-3 font-semibold">Feeds / Deskripsyon</th>
                        <th className="px-5 py-3 text-right font-semibold">Halaga / Total (₱)</th>
                        <th className="px-4 py-3 text-right font-semibold">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {feedFinanceRecords.map((rec) => (
                        <tr key={rec.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                          <td className="px-5 py-3.5 whitespace-nowrap font-medium text-slate-700 dark:text-slate-200">
                            {new Date(rec.date).toLocaleDateString()}
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                              {rec.category}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-slate-800 dark:text-slate-200 font-medium">
                            {rec.description}
                          </td>
                          <td className="px-5 py-3.5 text-right whitespace-nowrap font-extrabold text-amber-600 dark:text-amber-400">
                            {formatPHP(rec.amount)}
                          </td>
                          <td className="px-4 py-3.5 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => openEditModal(rec)}
                                className="h-8 w-8 p-0 text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400"
                              >
                                <Edit2 className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleDeleteRecord(rec)}
                                className="h-8 w-8 p-0 text-rose-500 hover:bg-rose-50"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-amber-50/60 dark:bg-amber-950/30 font-extrabold border-t-2 border-amber-200 dark:border-amber-900">
                        <td colSpan={3} className="px-5 py-3 text-right text-slate-800 dark:text-slate-100">
                          KABUUANG GASTOS SA FEEDS (TOTAL FEED COST):
                        </td>
                        <td className="px-5 py-3 text-right text-amber-600 dark:text-amber-400 text-base">
                          {formatPHP(totals.feedFinanceTotal)}
                        </td>
                        <td />
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Detailed Feed Management Logs Breakdown (kg & Supplier) */}
          {feedLogs.length > 0 && (
            <Card className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
              <CardHeader className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800">
                <CardTitle className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                  Detalye mula sa Feed Management ({feedLogs.length} logs • {totals.feedTotalKg.toLocaleString()} kg)
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="text-xs uppercase bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        <th className="px-5 py-3 font-semibold">Petsa</th>
                        <th className="px-4 py-3 font-semibold">Feed Type</th>
                        <th className="px-4 py-3 font-semibold text-right">Quantity (kg)</th>
                        <th className="px-4 py-3 font-semibold">Supplier</th>
                        <th className="px-5 py-3 font-semibold text-right">Cost (₱)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {feedLogs.map((f) => (
                        <tr key={f.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                          <td className="px-5 py-3 text-slate-700 dark:text-slate-300">
                            {new Date(f.date_recorded).toLocaleDateString()}
                          </td>
                          <td className="px-4 py-3 font-bold text-slate-900 dark:text-white">{f.feed_type}</td>
                          <td className="px-4 py-3 text-right font-semibold text-slate-700 dark:text-slate-300">
                            {f.quantity} kg
                          </td>
                          <td className="px-4 py-3 text-slate-600 dark:text-slate-400">{f.supplier || "—"}</td>
                          <td className="px-5 py-3 text-right font-bold text-amber-600 dark:text-amber-400">
                            {formatPHP(f.cost)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* TAB 4: NABENTA / SALES (LIVESTOCK SALES & REVENUE) */}
      {activeTab === "sales" && (
        <div className="space-y-6">
          {/* Sold Livestock Tracker */}
          <Card className="border border-indigo-200/80 dark:border-indigo-900/50 bg-gradient-to-r from-indigo-500/5 via-emerald-500/5 to-transparent dark:from-indigo-950/30 dark:via-emerald-950/15 shadow-sm">
            <CardHeader className="p-4 sm:p-5 border-b border-slate-200/70 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Tractor className="h-5 w-5 text-indigo-500" />
                  Mga Hayop na Markadong "Sold" ({soldAnimals.length})
                </CardTitle>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Mga hayop mula sa Livestock list na may status na Sold (Naibenta na). Siguraduhing nakatala ang presyo ng benta sa ibaba.
                </p>
              </div>
              <Button
                size="sm"
                onClick={() => openAddModal("sales")}
                className="bg-emerald-600 hover:bg-emerald-500 text-white"
              >
                <Plus className="h-4 w-4 mr-1" /> Magtala ng Benta (Log Sale)
              </Button>
            </CardHeader>
            <CardContent className="p-4 sm:p-5">
              {soldAnimals.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400 text-center py-4">
                  Wala pang hayop na may status na <strong>Sold</strong> sa Livestock list. Pwede kang magtala ng benta gamit ang <strong>"+ Magtala ng Benta"</strong> button.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {soldAnimals.map((animal) => {
                    const alreadyLogged = hasLoggedSaleForAnimal(animal)
                    return (
                      <div
                        key={animal.id}
                        className="p-3.5 rounded-xl border border-indigo-200/80 dark:border-indigo-900/50 bg-white dark:bg-slate-900 flex items-center justify-between gap-3 shadow-sm"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {animal.image_url ? (
                            <img
                              src={animal.image_url}
                              alt={animal.animal_code}
                              className="h-11 w-11 rounded-lg object-cover border border-indigo-200 dark:border-indigo-800 shrink-0"
                            />
                          ) : (
                            <div className="h-11 w-11 rounded-lg bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-300 flex items-center justify-center shrink-0">
                              <Tractor className="h-5 w-5" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="font-extrabold text-slate-900 dark:text-white truncate">
                              Tag: {animal.animal_code}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              {animal.species} • {animal.breed || "Standard"} {animal.weight ? `• ${animal.weight}kg` : ""}
                            </div>
                          </div>
                        </div>

                        {alreadyLogged ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 shrink-0">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Naitala na
                          </span>
                        ) : (
                          <Button
                            size="sm"
                            onClick={() => openAddModal("sales", animal)}
                            className="h-8 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-500 text-white shrink-0"
                          >
                            + Presyo ng Benta
                          </Button>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Sales & Income Ledger Table */}
          <Card className="border border-emerald-200/70 dark:border-emerald-900/50 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
            <CardHeader className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Tag className="h-5 w-5 text-emerald-500" />
                  Breakdown ng mga Nabenta at Kita (Sales Records)
                </CardTitle>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Lahat ng naibentang hayop at iba pang kita ng sakahan.
                </p>
              </div>
              <div className="text-right">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Total Sales Revenue</span>
                <span className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
                  {formatPHP(totals.totalIncome)}
                </span>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {salesRecords.length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                  Wala pang naitalang benta (sales). I-click ang <strong>"+ Itala ang Benta (Sales)"</strong> upang maglagay ng nabentang hayop at presyo.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="text-xs uppercase bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        <th className="px-5 py-3 font-semibold">Petsa ng Benta</th>
                        <th className="px-4 py-3 font-semibold">Category</th>
                        <th className="px-4 py-3 font-semibold">Detalye ng Nabenta / Buyer</th>
                        <th className="px-5 py-3 text-right font-semibold">Presyo / Kita (₱)</th>
                        <th className="px-4 py-3 text-right font-semibold">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {salesRecords.map((rec) => (
                        <tr key={rec.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                          <td className="px-5 py-3.5 whitespace-nowrap font-medium text-slate-700 dark:text-slate-200">
                            {new Date(rec.date).toLocaleDateString()}
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                              {rec.category}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-slate-800 dark:text-slate-200 font-medium">
                            {rec.description}
                          </td>
                          <td className="px-5 py-3.5 text-right whitespace-nowrap font-extrabold text-emerald-600 dark:text-emerald-400">
                            +{formatPHP(rec.amount)}
                          </td>
                          <td className="px-4 py-3.5 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => openEditModal(rec)}
                                className="h-8 w-8 p-0 text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400"
                              >
                                <Edit2 className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleDeleteRecord(rec)}
                                className="h-8 w-8 p-0 text-rose-500 hover:bg-rose-50"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-emerald-50/60 dark:bg-emerald-950/30 font-extrabold border-t-2 border-emerald-200 dark:border-emerald-900">
                        <td colSpan={3} className="px-5 py-3 text-right text-slate-800 dark:text-slate-100">
                          KABUUANG BENTA AT KITA (TOTAL SALES):
                        </td>
                        <td className="px-5 py-3 text-right text-emerald-600 dark:text-emerald-400 text-base">
                          +{formatPHP(totals.totalIncome)}
                        </td>
                        <td />
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* SMART ADD / EDIT FINANCE MODAL */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg p-6 shadow-2xl relative animate-in fade-in zoom-in duration-200 my-8">
            <button
              onClick={() => {
                setShowModal(false)
                setEditingRecord(null)
              }}
              title="Close modal"
              aria-label="Close modal"
              className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-slate-800"
            >
              <X size={20} />
            </button>

            <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-1">
              {editingRecord ? "Edit Financial Record" : "Magtala sa Finance (Costing & Sales)"}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              {editingRecord
                ? "I-edit ang detalye o halaga ng transaksyon."
                : "Pumili ng uri ng gastos o benta upang awtomatikong maisama sa breakdown."}
            </p>

            {/* Quick Mode Selector when Adding */}
            {!editingRecord && (
              <div className="grid grid-cols-4 gap-1.5 mb-5 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                {(
                  [
                    { id: "medicine", label: "Gamot", icon: Pill, activeClass: "bg-blue-600 text-white" },
                    { id: "feeds", label: "Feeds", icon: Wheat, activeClass: "bg-amber-600 text-white" },
                    { id: "sales", label: "Nabenta", icon: Tag, activeClass: "bg-emerald-600 text-white" },
                    { id: "other", label: "Iba Pa", icon: Receipt, activeClass: "bg-slate-900 dark:bg-indigo-600 text-white" },
                  ] as const
                ).map((m) => {
                  const Icon = m.icon
                  const active = modalMode === m.id
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setModalMode(m.id)
                        setFormData((prev) => ({
                          ...prev,
                          type: m.id === "sales" ? "Income" : "Expense",
                          category:
                            m.id === "medicine"
                              ? "Medicine"
                              : m.id === "feeds"
                              ? "Feed"
                              : m.id === "sales"
                              ? "Livestock Sale"
                              : "",
                          amount: "",
                        }))
                      }}
                      className={`flex items-center justify-center gap-1 py-2 px-2 rounded-lg text-xs font-bold transition-all ${
                        active
                          ? `${m.activeClass} shadow-sm`
                          : "text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-700/60"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {m.label}
                    </button>
                  )
                })}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* MODE: MEDICINE EXPENSE */}
              {!editingRecord && modalMode === "medicine" && (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="fin_med_pick" className="text-xs font-semibold dark:text-slate-300">
                      Pumili ng Gamot mula sa Stock (Opsiyonal)
                    </Label>
                    <select
                      id="fin_med_pick"
                      value={medForm.medicine_id}
                      onChange={(e) => handlePickMedicineInModal(e.target.value)}
                      className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    >
                      <option value="">-- Pumili ng Gamot o Mag-type sa Ibaba --</option>
                      {medicines.map((m) => (
                        <option key={m.id} value={m.id}>
                          [{m.category}] {m.item_name} {m.cost_per_unit > 0 ? `(₱${m.cost_per_unit}/${m.unit})` : ""}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="fin_med_name" className="text-xs font-semibold dark:text-slate-300">
                        Pangalan ng Gamot *
                      </Label>
                      <Input
                        id="fin_med_name"
                        required
                        placeholder="e.g. Ivermectin, Vitamins..."
                        value={medForm.medicine_name}
                        onChange={(e) => setMedForm({ ...medForm, medicine_name: e.target.value })}
                        className="dark:bg-slate-800 dark:border-slate-700 dark:text-white"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="fin_med_type" className="text-xs font-semibold dark:text-slate-300">
                        Uri ng Gamot
                      </Label>
                      <select
                        id="fin_med_type"
                        value={medForm.medicine_type}
                        onChange={(e) => setMedForm({ ...medForm, medicine_type: e.target.value })}
                        className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      >
                        <option value="Vaccines">Vaccine (Bakuna)</option>
                        <option value="Dewormers">Dewormer (Purga)</option>
                        <option value="Vitamins">Vitamins (Bitamina)</option>
                        <option value="Antibiotics">Antibiotics</option>
                        <option value="Medicine">Others / General Medicine</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="fin_med_qty" className="text-xs font-semibold dark:text-slate-300">
                        Quantity (Ilang piraso/bote)
                      </Label>
                      <Input
                        id="fin_med_qty"
                        type="number"
                        step="0.1"
                        min="0.1"
                        value={medForm.qty}
                        onChange={(e) => handleMedPriceOrQtyChange(e.target.value, medForm.unit_price)}
                        className="dark:bg-slate-800 dark:border-slate-700 dark:text-white font-bold"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="fin_med_price" className="text-xs font-semibold dark:text-slate-300">
                        Presyo bawat isa (₱)
                      </Label>
                      <Input
                        id="fin_med_price"
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="0.00"
                        value={medForm.unit_price}
                        onChange={(e) => handleMedPriceOrQtyChange(medForm.qty, e.target.value)}
                        className="dark:bg-slate-800 dark:border-slate-700 dark:text-white font-bold"
                      />
                    </div>
                  </div>

                  {medForm.medicine_id && (
                    <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={medForm.update_stock_price}
                        onChange={(e) => setMedForm({ ...medForm, update_stock_price: e.target.checked })}
                        className="rounded text-blue-600"
                      />
                      I-save din ang unit price sa Medicine Stock Price List
                    </label>
                  )}

                  <div className="space-y-1.5">
                    <Label htmlFor="fin_med_notes" className="text-xs font-semibold dark:text-slate-300">
                      Notes / Supplier (Opsiyonal)
                    </Label>
                    <Input
                      id="fin_med_notes"
                      placeholder="e.g. Binili sa Agrivet Supply"
                      value={medForm.notes}
                      onChange={(e) => setMedForm({ ...medForm, notes: e.target.value })}
                      className="dark:bg-slate-800 dark:border-slate-700 dark:text-white"
                    />
                  </div>
                </>
              )}

              {/* MODE: FEEDS EXPENSE */}
              {!editingRecord && modalMode === "feeds" && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="fin_feed_type" className="text-xs font-semibold dark:text-slate-300">
                        Uri ng Feeds / Pakain *
                      </Label>
                      <Input
                        id="fin_feed_type"
                        required
                        placeholder="e.g. Grower Pellets, Darak, Hay..."
                        value={feedForm.feed_type}
                        onChange={(e) => setFeedForm({ ...feedForm, feed_type: e.target.value })}
                        className="dark:bg-slate-800 dark:border-slate-700 dark:text-white"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="fin_feed_supplier" className="text-xs font-semibold dark:text-slate-300">
                        Supplier / Tindahan
                      </Label>
                      <Input
                        id="fin_feed_supplier"
                        placeholder="e.g. B-Meg Dealer"
                        value={feedForm.supplier}
                        onChange={(e) => setFeedForm({ ...feedForm, supplier: e.target.value })}
                        className="dark:bg-slate-800 dark:border-slate-700 dark:text-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="fin_feed_qty" className="text-xs font-semibold dark:text-slate-300">
                        Dami (Qty)
                      </Label>
                      <Input
                        id="fin_feed_qty"
                        type="number"
                        step="0.1"
                        min="0.1"
                        value={feedForm.qty}
                        onChange={(e) => handleFeedPriceOrQtyChange(e.target.value, feedForm.unit_price)}
                        className="dark:bg-slate-800 dark:border-slate-700 dark:text-white font-bold"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="fin_feed_unit" className="text-xs font-semibold dark:text-slate-300">
                        Unit
                      </Label>
                      <select
                        id="fin_feed_unit"
                        value={feedForm.unit_label}
                        onChange={(e) => setFeedForm({ ...feedForm, unit_label: e.target.value })}
                        className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      >
                        <option value="sacks">sacks</option>
                        <option value="kg">kg</option>
                        <option value="bales">bales</option>
                        <option value="packs">packs</option>
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="fin_feed_price" className="text-xs font-semibold dark:text-slate-300">
                        Presyo / Unit (₱)
                      </Label>
                      <Input
                        id="fin_feed_price"
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="0.00"
                        value={feedForm.unit_price}
                        onChange={(e) => handleFeedPriceOrQtyChange(feedForm.qty, e.target.value)}
                        className="dark:bg-slate-800 dark:border-slate-700 dark:text-white font-bold"
                      />
                    </div>
                  </div>
                </>
              )}

              {/* MODE: SALES (NABENTA) */}
              {!editingRecord && modalMode === "sales" && (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="fin_sale_animal" className="text-xs font-semibold dark:text-slate-300">
                      Pumili ng Nabentang Hayop (Opsiyonal)
                    </Label>
                    <select
                      id="fin_sale_animal"
                      value={saleForm.animal_id}
                      onChange={(e) => handlePickAnimalInSaleModal(e.target.value)}
                      className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    >
                      <option value="">-- Pumili ng Hayop o Mag-type sa Ibaba --</option>
                      {animals.map((a) => (
                        <option key={a.id} value={a.id}>
                          Tag: {a.animal_code} — {a.species} ({a.breed || "Standard"}) • {a.weight}kg [{a.health_status}]
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="fin_sale_item" className="text-xs font-semibold dark:text-slate-300">
                      Ano ang Nabenta? *
                    </Label>
                    <Input
                      id="fin_sale_item"
                      required
                      placeholder="e.g. Sold Goat Tag 010, Fresh Milk 20L..."
                      value={saleForm.sale_item}
                      onChange={(e) => setSaleForm({ ...saleForm, sale_item: e.target.value })}
                      className="dark:bg-slate-800 dark:border-slate-700 dark:text-white"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="fin_sale_buyer" className="text-xs font-semibold dark:text-slate-300">
                        Buyer / Mamimili (Opsiyonal)
                      </Label>
                      <Input
                        id="fin_sale_buyer"
                        placeholder="e.g. Mang Juan"
                        value={saleForm.buyer}
                        onChange={(e) => setSaleForm({ ...saleForm, buyer: e.target.value })}
                        className="dark:bg-slate-800 dark:border-slate-700 dark:text-white"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="fin_sale_weight" className="text-xs font-semibold dark:text-slate-300">
                        Timbang / Dami (Opsiyonal)
                      </Label>
                      <Input
                        id="fin_sale_weight"
                        placeholder="e.g. 42 kg"
                        value={saleForm.weight_note}
                        onChange={(e) => setSaleForm({ ...saleForm, weight_note: e.target.value })}
                        className="dark:bg-slate-800 dark:border-slate-700 dark:text-white"
                      />
                    </div>
                  </div>

                  {saleForm.animal_id && (
                    <label className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 p-2.5 rounded-lg border border-emerald-200 dark:border-emerald-900/50 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={saleForm.mark_as_sold}
                        onChange={(e) => setSaleForm({ ...saleForm, mark_as_sold: e.target.checked })}
                        className="rounded text-emerald-600"
                      />
                      Awtomatikong markahan ang hayop na ito bilang <strong>Sold (Naibenta na)</strong> sa Livestock
                    </label>
                  )}
                </>
              )}

              {/* MODE: OTHER OR EDITING EXISTING RECORD */}
              {(editingRecord || modalMode === "other") && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="type" className="text-xs font-semibold dark:text-slate-300">
                        Transaction Type *
                      </Label>
                      <select
                        id="type"
                        value={formData.type}
                        onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                        className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        required
                      >
                        <option value="Income">Income / Sales (Kita)</option>
                        <option value="Expense">Expense (Gastos)</option>
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="category" className="text-xs font-semibold dark:text-slate-300">
                        Category *
                      </Label>
                      <Input
                        id="category"
                        value={formData.category}
                        onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                        required
                        placeholder="e.g. Medicine, Feed, Livestock Sale, Labor"
                        className="dark:bg-slate-800 dark:border-slate-700 dark:text-white"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="description" className="text-xs font-semibold dark:text-slate-300">
                      Description / Detalye *
                    </Label>
                    <Input
                      id="description"
                      value={formData.description}
                      onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                      required
                      placeholder="Ilagay ang detalye ng gastos o benta..."
                      className="dark:bg-slate-800 dark:border-slate-700 dark:text-white"
                    />
                  </div>
                </>
              )}

              {/* Shared Total Amount & Date Row */}
              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="space-y-1.5">
                  <Label htmlFor="amount" className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    {modalMode === "sales" ? "Kabuuang Presyo ng Benta (₱) *" : "Total Amount (₱) *"}
                  </Label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-400">₱</span>
                    <Input
                      id="amount"
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      placeholder="0.00"
                      value={formData.amount}
                      onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                      className={`pl-7 font-extrabold text-base dark:bg-slate-800 dark:border-slate-700 ${
                        formData.type === "Income"
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-rose-600 dark:text-rose-400"
                      }`}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="date" className="text-xs font-semibold dark:text-slate-300">
                    Petsa (Date) *
                  </Label>
                  <Input
                    id="date"
                    type="date"
                    value={formData.date}
                    onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                    required
                    className="dark:bg-slate-800 dark:border-slate-700 dark:text-white"
                  />
                </div>
              </div>

              <div className="pt-3 flex justify-end gap-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setShowModal(false)
                    setEditingRecord(null)
                  }}
                  className="dark:border-slate-700 dark:text-slate-300"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={submitting}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold min-w-[130px]"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Saving...
                    </>
                  ) : editingRecord ? (
                    "Update Record"
                  ) : (
                    "Save Record"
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
