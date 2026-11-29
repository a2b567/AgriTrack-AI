import { useState, useEffect, useRef, useMemo } from "react"
import api from "@/services/api"
import {
  Syringe,
  Plus,
  Search,
  ScanBarcode,
  Radio,
  Pill,
  Calendar,
  CheckCircle2,
  Trash2,
  X,
  Loader2,
  Tractor,
  Camera,
  Coins,
  ArrowRight,
  Download,
} from "lucide-react"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Html5Qrcode } from "html5-qrcode"

interface AnimalOption {
  id: number
  animal_code: string
  rfid_number: string
  barcode_number?: string
  species: string
  breed: string
  gender: string
  weight: number
  health_status: string
  birth_date?: string
  image_url?: string
}

interface MedicineStockOption {
  id: number
  item_name: string
  category: string
  quantity: number
  unit: string
  min_stock: number
  cost_per_unit: number
  supplier?: string
  location?: string
}

interface VaccinationRecord {
  id: number
  animal_id: number
  animal?: AnimalOption
  medicine_id?: number
  medicine?: MedicineStockOption
  dose?: number
  dose_unit?: string
  vaccine_name: string
  vaccine_type: string
  cost: number
  date_given: string
  next_due_date?: string | null
  notes?: string
}

export default function Vaccinations() {
  const [vaccinations, setVaccinations] = useState<VaccinationRecord[]>([])
  const [animals, setAnimals] = useState<AnimalOption[]>([])
  const [medicines, setMedicines] = useState<MedicineStockOption[]>([])
  const [loading, setLoading] = useState(true)

  // Filter & Search
  const [searchQuery, setSearchQuery] = useState("")
  const [categoryFilter, setCategoryFilter] = useState("ALL")

  // Modal State
  const [showAddModal, setShowAddModal] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  // Selected Animal & Scanner in Form
  const [scannedAnimal, setScannedAnimal] = useState<AnimalOption | null>(null)
  const [tagSearchInput, setTagSearchInput] = useState("")
  const [isSearchingTag, setIsSearchingTag] = useState(false)
  const [scanMessage, setScanMessage] = useState<string | null>(null)

  // Camera Scanner Modal
  const [isCameraOpen, setIsCameraOpen] = useState(false)
  const scannerRef = useRef<Html5Qrcode | null>(null)

  // Form State
  const [formData, setFormData] = useState({
    animal_id: "",
    medicine_id: "",
    vaccine_name: "",
    vaccine_type: "Vaccines",
    dose: "1",
    dose_unit: "dose",
    cost: "0",
    date_given: new Date().toISOString().split("T")[0],
    next_due_date: "",
    notes: "",
  })

  // Selected Medicine Details
  const selectedMed = useMemo(() => {
    if (!formData.medicine_id) return null
    return medicines.find((m) => m.id === parseInt(formData.medicine_id)) || null
  }, [formData.medicine_id, medicines])

  const fetchData = async () => {
    try {
      setLoading(true)
      const [vacRes, animRes, medRes] = await Promise.all([
        api.get("/vaccinations/"),
        api.get("/livestock/"),
        api.get("/medicines/"),
      ])
      setVaccinations(Array.isArray(vacRes.data) ? vacRes.data : [])
      setAnimals(Array.isArray(animRes.data) ? animRes.data : [])
      setMedicines(Array.isArray(medRes.data) ? medRes.data : [])
    } catch (err) {
      console.error("Failed to fetch medical & health data:", err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchData()
  }, [])

  // Camera Scanner Handler
  useEffect(() => {
    if (!isCameraOpen) {
      if (scannerRef.current) {
        scannerRef.current.stop().catch(() => {}).then(() => {
          scannerRef.current = null
        })
      }
      return
    }

    const html5QrCode = new Html5Qrcode("reader-camera")
    scannerRef.current = html5QrCode

    html5QrCode
      .start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 250, height: 250 } },
        (decodedText) => {
          handleTagLookup(decodedText)
          setIsCameraOpen(false)
        },
        () => {}
      )
      .catch((err) => {
        console.error("Camera scan error:", err)
      })

    return () => {
      if (scannerRef.current) {
        scannerRef.current.stop().catch(() => {})
      }
    }
  }, [isCameraOpen, animals])

  // Lookup animal by RFID, barcode, or code
  const handleTagLookup = (query: string) => {
    const q = query.trim().toLowerCase()
    if (!q) return

    setIsSearchingTag(true)
    setScanMessage(null)

    const found = animals.find(
      (a) =>
        a.animal_code?.toLowerCase() === q ||
        a.rfid_number?.toLowerCase() === q ||
        a.barcode_number?.toLowerCase() === q ||
        a.id.toString() === q
    )

    if (found) {
      setScannedAnimal(found)
      setFormData((prev) => ({ ...prev, animal_id: found.id.toString() }))
      setTagSearchInput("")
      setScanMessage(`Matched Animal ${found.animal_code} (${found.species})`)
    } else {
      setScanMessage(`Tag or Code "${query}" not found in livestock records.`)
    }
    setIsSearchingTag(false)
  }

  // Handle Medicine Selection
  const handleMedicineChange = (medicineId: string) => {
    if (!medicineId) {
      setFormData((prev) => ({
        ...prev,
        medicine_id: "",
        vaccine_name: "",
        cost: "0",
      }))
      return
    }

    const med = medicines.find((m) => m.id === parseInt(medicineId))
    if (med) {
      const doseNum = parseFloat(formData.dose) || 1
      const totalCost = (med.cost_per_unit || 0) * doseNum
      setFormData((prev) => ({
        ...prev,
        medicine_id: medicineId,
        vaccine_name: med.item_name,
        vaccine_type: med.category,
        dose_unit: med.unit || "unit",
        cost: totalCost.toFixed(2),
      }))
    }
  }

  // Handle Dose Change
  const handleDoseChange = (doseVal: string) => {
    const doseNum = parseFloat(doseVal) || 0
    let costVal = formData.cost
    if (selectedMed) {
      costVal = ((selectedMed.cost_per_unit || 0) * doseNum).toFixed(2)
    }
    setFormData((prev) => ({ ...prev, dose: doseVal, cost: costVal }))
  }

  const handleOpenModalWithAnimal = (animal?: AnimalOption) => {
    if (animal) {
      setScannedAnimal(animal)
      setFormData((prev) => ({ ...prev, animal_id: animal.id.toString() }))
    } else {
      setScannedAnimal(null)
    }
    setScanMessage(null)
    setTagSearchInput("")
    setShowAddModal(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!formData.animal_id) {
      alert("Please scan or select an animal first.")
      return
    }

    if (!formData.vaccine_name) {
      alert("Please select or enter a medicine / vaccine name.")
      return
    }

    // Check if stock is sufficient
    if (selectedMed) {
      const doseNum = parseFloat(formData.dose) || 1
      if (selectedMed.quantity <= 0) {
        if (!window.confirm(`Warning: '${selectedMed.item_name}' is currently OUT OF STOCK (0 left). Continue anyway?`)) {
          return
        }
      } else if (selectedMed.quantity < doseNum) {
        if (!window.confirm(`Warning: Requested dose (${doseNum}) exceeds available stock (${selectedMed.quantity} ${selectedMed.unit}). Proceed?`)) {
          return
        }
      }
    }

    try {
      setSubmitting(true)
      const payload: any = {
        animal_id: parseInt(formData.animal_id),
        vaccine_name: formData.vaccine_name.trim(),
        vaccine_type: formData.vaccine_type || "Vaccine",
        cost: parseFloat(formData.cost) || 0,
        dose: parseFloat(formData.dose) || 1,
        dose_unit: formData.dose_unit || "unit",
        date_given: new Date(formData.date_given).toISOString(),
        notes: formData.notes.trim(),
      }

      if (formData.medicine_id) {
        payload.medicine_id = parseInt(formData.medicine_id)
      }

      if (formData.next_due_date) {
        payload.next_due_date = new Date(formData.next_due_date).toISOString()
      }

      await api.post("/vaccinations/", payload)

      setShowAddModal(false)
      fetchData() // Refresh records and updated medicine stock!

      alert(
        `Successfully logged treatment for ${scannedAnimal?.animal_code || `Animal #${formData.animal_id}`}! ${
          formData.medicine_id ? "Inventory stock was automatically deducted." : ""
        }`
      )

      // Reset
      setScannedAnimal(null)
      setFormData({
        animal_id: "",
        medicine_id: "",
        vaccine_name: "",
        vaccine_type: "Vaccines",
        dose: "1",
        dose_unit: "dose",
        cost: "0",
        date_given: new Date().toISOString().split("T")[0],
        next_due_date: "",
        notes: "",
      })
    } catch (err: any) {
      console.error("Failed to record treatment:", err)
      const msg = err.response?.data?.details || err.response?.data?.error || "Error recording health entry."
      alert(msg)
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async (id: number) => {
    if (!window.confirm("Are you sure you want to delete this treatment record?")) return
    try {
      await api.delete(`/vaccinations/${id}`)
      setVaccinations((prev) => prev.filter((v) => v.id !== id))
    } catch (err) {
      console.error("Failed to delete record:", err)
      alert("Failed to delete record.")
    }
  }

  // Filtered List
  const filteredRecords = useMemo(() => {
    return vaccinations.filter((v) => {
      const q = searchQuery.toLowerCase().trim()
      const animCode = v.animal?.animal_code?.toLowerCase() || v.animal_id.toString()
      const animRfid = v.animal?.rfid_number?.toLowerCase() || ""
      const vacName = v.vaccine_name?.toLowerCase() || ""
      const vacType = v.vaccine_type?.toLowerCase() || ""
      const notes = v.notes?.toLowerCase() || ""

      const matchesSearch =
        !q ||
        animCode.includes(q) ||
        animRfid.includes(q) ||
        vacName.includes(q) ||
        vacType.includes(q) ||
        notes.includes(q)

      const matchesCategory =
        categoryFilter === "ALL" ||
        v.vaccine_type?.toLowerCase() === categoryFilter.toLowerCase()

      return matchesSearch && matchesCategory
    })
  }, [vaccinations, searchQuery, categoryFilter])

  // KPIs
  const stats = useMemo(() => {
    const totalRecords = vaccinations.length
    let totalCost = 0
    let vaccinesCount = 0
    let antibioticsCount = 0

    vaccinations.forEach((v) => {
      totalCost += v.cost || 0
      const type = (v.vaccine_type || "").toLowerCase()
      if (type.includes("vaccin")) vaccinesCount++
      if (type.includes("antibiotic") || type.includes("deworm")) antibioticsCount++
    })

    return { totalRecords, totalCost, vaccinesCount, antibioticsCount }
  }, [vaccinations])

  const exportToCSV = () => {
    const headers = [
      "ID",
      "Animal Code",
      "Animal RFID",
      "Species",
      "Treatment / Medicine",
      "Category",
      "Dose Administered",
      "Cost (PHP)",
      "Date Given",
      "Next Due Date",
      "Notes",
    ]

    const rows = filteredRecords.map((v) => [
      v.id,
      `"${v.animal?.animal_code || v.animal_id}"`,
      `"${v.animal?.rfid_number || ""}"`,
      `"${v.animal?.species || ""}"`,
      `"${v.vaccine_name || ""}"`,
      `"${v.vaccine_type || ""}"`,
      `"${v.dose || 1} ${v.dose_unit || ""}"`,
      v.cost || 0,
      v.date_given ? new Date(v.date_given).toLocaleDateString() : "",
      v.next_due_date ? new Date(v.next_due_date).toLocaleDateString() : "N/A",
      `"${(v.notes || "").replace(/"/g, '""')}"`,
    ])

    const csvContent = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n")
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" })
    const link = document.createElement("a")
    link.href = URL.createObjectURL(blob)
    link.download = `medical_records_${new Date().toISOString().split("T")[0]}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white flex items-center gap-3">
            <span className="p-2 rounded-xl bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/20">
              <Syringe className="h-6 w-6" />
            </span>
            Medical, Health & Medicine Administration
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Scan animal ear tags/barcodes to administer medicines, log vaccinations, and automatically deduct stock.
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
            onClick={() => handleOpenModalWithAnimal()}
            className="bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-950/20"
          >
            <Plus className="mr-2 h-4 w-4" /> Administer Medicine / Log Treatment
          </Button>
        </div>
      </div>

      {/* Quick Scan & Treat Hero Card */}
      <Card className="rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-50/70 via-white to-emerald-50/50 shadow-sm dark:border-indigo-900/50 dark:from-slate-900 dark:via-slate-900 dark:to-slate-950">
        <CardContent className="p-5 sm:p-6">
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-6">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/40">
                <Radio className="h-3.5 w-3.5 text-indigo-500 animate-pulse" />
                Quick Scan & Administer
              </div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                Scan Animal Tag to Give Medicine
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-xl">
                Ready for physical RFID wand, Bluetooth barcode scanner, or phone camera. Scans identify the animal instantly and open the medication log.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-3">
              {/* Quick Type / Wand Input */}
              <div className="relative w-full sm:w-64">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <Input
                  id="quickTagSearch"
                  name="quickTagSearch"
                  autoComplete="off"
                  placeholder="Scan or type Animal Code / RFID..."
                  value={tagSearchInput}
                  onChange={(e) => setTagSearchInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && tagSearchInput.trim()) {
                      e.preventDefault()
                      handleTagLookup(tagSearchInput)
                      setShowAddModal(true)
                    }
                  }}
                  className="pl-9 h-11 border-indigo-200 bg-white dark:border-indigo-800/60 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <Button
                onClick={() => {
                  if (tagSearchInput.trim()) {
                    handleTagLookup(tagSearchInput)
                    setShowAddModal(true)
                  } else {
                    setIsCameraOpen(true)
                  }
                }}
                className="w-full sm:w-auto h-11 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold px-5 shadow-md shadow-indigo-950/20"
              >
                {tagSearchInput.trim() ? (
                  <>
                    <ArrowRight className="mr-2 h-4 w-4" /> Identify & Treat
                  </>
                ) : (
                  <>
                    <Camera className="mr-2 h-4 w-4" /> Open Camera Scan
                  </>
                )}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Total Treatments Logged
              </p>
              <h3 className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
                {stats.totalRecords}
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">Health and medication entries</p>
            </div>
            <div className="h-12 w-12 rounded-xl bg-blue-100 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400 flex items-center justify-center">
              <Syringe className="h-6 w-6" />
            </div>
          </CardContent>
        </Card>

        <Card className="border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Vaccines Administered
              </p>
              <h3 className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
                {stats.vaccinesCount}
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">Immunization entries</p>
            </div>
            <div className="h-12 w-12 rounded-xl bg-emerald-100 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400 flex items-center justify-center">
              <CheckCircle2 className="h-6 w-6" />
            </div>
          </CardContent>
        </Card>

        <Card className="border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Medicines & Dewormers
              </p>
              <h3 className="text-2xl font-bold text-indigo-600 dark:text-indigo-400 mt-1">
                {stats.antibioticsCount}
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">Antibiotics and parasite control</p>
            </div>
            <div className="h-12 w-12 rounded-xl bg-indigo-100 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400 flex items-center justify-center">
              <Pill className="h-6 w-6" />
            </div>
          </CardContent>
        </Card>

        <Card className="border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Total Medical Expenses
              </p>
              <h3 className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
                ₱{stats.totalCost.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">Logged treatment costs</p>
            </div>
            <div className="h-12 w-12 rounded-xl bg-amber-100 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400 flex items-center justify-center">
              <Coins className="h-6 w-6" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Records Table Card */}
      <Card className="border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <CardHeader className="py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                id="searchRecordInput"
                name="searchRecordInput"
                autoComplete="off"
                placeholder="Search by animal code, RFID, medicine name, or notes..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 border-slate-300 bg-slate-50 text-slate-900 placeholder:text-slate-400 focus-visible:ring-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div className="flex items-center gap-2">
              <Label htmlFor="categoryFilter" className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                Category:
              </Label>
              <select
                id="categoryFilter"
                name="categoryFilter"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="flex h-9 rounded-md border border-slate-300 bg-white px-3 py-1 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="ALL">All Categories</option>
                <option value="Vaccine">Vaccines</option>
                <option value="Antibiotics">Antibiotics</option>
                <option value="Dewormers (Purga)">Dewormers (Purga)</option>
                <option value="Vitamins & Supplements">Vitamins & Supplements</option>
                <option value="Anti-inflammatory & Pain">Anti-inflammatory & Pain</option>
                <option value="Wound Care & Antiseptics">Wound Care & Antiseptics</option>
                <option value="General Supplies">General Supplies</option>
              </select>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {loading ? (
            <div className="text-center py-16 text-slate-400">
              <Loader2 className="h-8 w-8 animate-spin mx-auto text-emerald-500 mb-2" />
              <p>Loading medical and health history...</p>
            </div>
          ) : filteredRecords.length === 0 ? (
            <div className="text-center py-16 px-4">
              <div className="h-16 w-16 mx-auto rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mb-3">
                <Syringe className="h-8 w-8" />
              </div>
              <h3 className="text-lg font-bold text-slate-800 dark:text-white">
                {vaccinations.length === 0 ? "No medical entries recorded yet" : "No matching records"}
              </h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">
                {vaccinations.length === 0
                  ? "Scan an animal ear tag or click 'Administer Medicine' to log your first treatment."
                  : "Try clearing your search query or choosing another category."}
              </p>
              {vaccinations.length === 0 && (
                <Button
                  onClick={() => handleOpenModalWithAnimal()}
                  className="mt-4 bg-emerald-600 hover:bg-emerald-500 text-white"
                >
                  <Plus className="mr-2 h-4 w-4" /> Administer First Medicine
                </Button>
              )}
            </div>
          ) : (
            <div className="relative overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-xs uppercase border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Animal</th>
                    <th className="px-5 py-3 font-semibold">Treatment / Medicine</th>
                    <th className="px-4 py-3 font-semibold">Category</th>
                    <th className="px-4 py-3 font-semibold">Dose Given</th>
                    <th className="px-4 py-3 font-semibold">Cost (₱)</th>
                    <th className="px-4 py-3 font-semibold">Date Given</th>
                    <th className="px-4 py-3 font-semibold">Next Due Date</th>
                    <th className="px-4 py-3 text-right font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredRecords.map((v) => (
                    <tr
                      key={v.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      {/* Animal Info */}
                      <td className="px-5 py-4 whitespace-nowrap">
                        <div className="flex items-center gap-3">
                          {v.animal?.image_url ? (
                            <img
                              src={v.animal.image_url}
                              alt={v.animal.animal_code}
                              className="h-10 w-10 rounded-lg object-cover border border-slate-300 dark:border-slate-700 shrink-0"
                            />
                          ) : (
                            <div className="h-10 w-10 rounded-lg bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold text-xs shrink-0">
                              <Tractor className="h-5 w-5" />
                            </div>
                          )}
                          <div>
                            <span className="font-bold text-slate-900 dark:text-white block">
                              {v.animal?.animal_code ? `Code: ${v.animal.animal_code}` : `Animal #${v.animal_id}`}
                            </span>
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              {v.animal?.species || "Livestock"} {v.animal?.breed ? `• ${v.animal.breed}` : ""}
                            </div>
                            {v.animal?.rfid_number && (
                              <span className="text-[11px] font-mono text-slate-400">
                                RFID: {v.animal.rfid_number}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Medicine Info */}
                      <td className="px-5 py-4">
                        <div className="flex items-start gap-2">
                          <Pill className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                          <div>
                            <span className="font-bold text-slate-900 dark:text-white block">
                              {v.vaccine_name}
                            </span>
                            {v.notes && (
                              <p className="text-xs text-slate-500 dark:text-slate-400 italic line-clamp-1 mt-0.5">
                                {v.notes}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Category Badge */}
                      <td className="px-4 py-4 whitespace-nowrap">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300 border border-blue-200 dark:border-blue-800/40">
                          {v.vaccine_type || "General"}
                        </span>
                      </td>

                      {/* Dose */}
                      <td className="px-4 py-4 whitespace-nowrap font-medium text-slate-800 dark:text-slate-200">
                        {v.dose || 1} {v.dose_unit || "unit"}
                      </td>

                      {/* Cost */}
                      <td className="px-4 py-4 whitespace-nowrap font-semibold text-slate-900 dark:text-white">
                        ₱{v.cost ? v.cost.toFixed(2) : "0.00"}
                      </td>

                      {/* Date Given */}
                      <td className="px-4 py-4 whitespace-nowrap text-xs text-slate-600 dark:text-slate-300">
                        {new Date(v.date_given).toLocaleDateString()}
                      </td>

                      {/* Next Due Date */}
                      <td className="px-4 py-4 whitespace-nowrap text-xs">
                        {v.next_due_date ? (
                          <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                            <Calendar className="h-3.5 w-3.5" />
                            {new Date(v.next_due_date).toLocaleDateString()}
                          </span>
                        ) : (
                          <span className="text-slate-400 italic">None</span>
                        )}
                      </td>

                      {/* Action */}
                      <td className="px-4 py-4 whitespace-nowrap text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDelete(v.id)}
                          className="h-8 w-8 p-0 text-rose-500 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                          title="Delete record"
                          aria-label="Delete record"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Administer Medicine Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto animate-in fade-in duration-200">
          <div className="relative w-full max-w-xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl my-8">
            <button
              onClick={() => setShowAddModal(false)}
              className="absolute top-4 right-4 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              aria-label="Close modal"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="flex items-center gap-3 mb-5">
              <div className="p-2.5 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                <Syringe className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                  Administer Medicine & Log Health
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Scan animal tag, select medicine from stock inventory, and auto-deduct quantity.
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Animal Scanner & Selector Section */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-800/50 space-y-3">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                    Step 1: Animal Patient (Scan / Select) *
                  </Label>
                  {scannedAnimal && (
                    <button
                      type="button"
                      onClick={() => {
                        setScannedAnimal(null)
                        setFormData((prev) => ({ ...prev, animal_id: "" }))
                      }}
                      className="text-xs text-rose-500 hover:underline"
                    >
                      Clear Selection
                    </button>
                  )}
                </div>

                {scannedAnimal ? (
                  /* Scanned Animal Profile Card */
                  <div className="flex items-center gap-3 bg-white p-3 rounded-xl border border-emerald-300 dark:bg-slate-900 dark:border-emerald-700/60 shadow-sm">
                    {scannedAnimal.image_url ? (
                      <img
                        src={scannedAnimal.image_url}
                        alt={scannedAnimal.animal_code}
                        className="h-12 w-12 rounded-xl object-cover border border-emerald-300 shrink-0"
                      />
                    ) : (
                      <div className="h-12 w-12 rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 flex items-center justify-center font-bold text-sm shrink-0">
                        <Tractor className="h-6 w-6" />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-base text-slate-900 dark:text-white">
                          Code: {scannedAnimal.animal_code}
                        </span>
                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                          {scannedAnimal.health_status || "Healthy"}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        {scannedAnimal.species} ({scannedAnimal.breed || "Standard"}) • {scannedAnimal.gender} • {scannedAnimal.weight} kg
                      </p>
                      {scannedAnimal.rfid_number && (
                        <p className="text-[11px] font-mono text-slate-400">
                          RFID: {scannedAnimal.rfid_number}
                        </p>
                      )}
                    </div>
                    <CheckCircle2 className="h-6 w-6 text-emerald-500 shrink-0" />
                  </div>
                ) : (
                  /* Scanner & Selection Inputs */
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <Input
                          id="modalScanTagInput"
                          name="modalScanTagInput"
                          autoComplete="off"
                          placeholder="Scan RFID wand or type Animal Code (e.g. 045)..."
                          value={tagSearchInput}
                          onChange={(e) => setTagSearchInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && tagSearchInput.trim()) {
                              e.preventDefault()
                              handleTagLookup(tagSearchInput)
                            }
                          }}
                          className="pl-9 h-10 border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                      </div>
                      <Button
                        type="button"
                        onClick={() => handleTagLookup(tagSearchInput)}
                        disabled={!tagSearchInput.trim() || isSearchingTag}
                        className="bg-indigo-600 hover:bg-indigo-500 text-white shrink-0 h-10"
                      >
                        Lookup
                      </Button>
                      <Button
                        type="button"
                        onClick={() => setIsCameraOpen(true)}
                        variant="outline"
                        className="border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800 shrink-0 h-10"
                        title="Scan with Camera"
                        aria-label="Scan with Camera"
                      >
                        <Camera className="h-4 w-4" />
                      </Button>
                    </div>

                    {scanMessage && (
                      <p className="text-xs font-medium text-amber-600 dark:text-amber-400">
                        {scanMessage}
                      </p>
                    )}

                    {/* Or Dropdown Select Animal */}
                    <div className="pt-1">
                      <span className="text-[11px] text-slate-400 block mb-1">
                        Or select animal from registered list:
                      </span>
                      <select
                        id="animalSelect"
                        name="animalSelect"
                        value={formData.animal_id}
                        onChange={(e) => {
                          const a = animals.find((item) => item.id.toString() === e.target.value)
                          if (a) {
                            setScannedAnimal(a)
                            setFormData((prev) => ({ ...prev, animal_id: a.id.toString() }))
                          }
                        }}
                        className="flex h-9 w-full rounded-md border border-slate-300 bg-white px-3 py-1 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      >
                        <option value="">-- Choose Animal --</option>
                        {animals.map((a) => (
                          <option key={a.id} value={a.id}>
                            Code: {a.animal_code} (RFID: {a.rfid_number || "none"}) - {a.species} {a.breed ? `(${a.breed})` : ""} - {a.weight}kg
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}
              </div>

              {/* Medicine Selection from Inventory (Connected to Stock) */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-800/50 space-y-3">
                <div className="flex items-center justify-between">
                  <Label htmlFor="med_select" className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                    Step 2: Select Medicine from Stock Inventory *
                  </Label>
                  {selectedMed && (
                    <span
                      className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                        selectedMed.quantity <= 0
                          ? "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300"
                          : selectedMed.quantity <= selectedMed.min_stock
                          ? "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300"
                          : "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                      }`}
                    >
                      Available: {selectedMed.quantity} {selectedMed.unit}
                    </span>
                  )}
                </div>

                <select
                  id="med_select"
                  name="med_select"
                  value={formData.medicine_id}
                  onChange={(e) => handleMedicineChange(e.target.value)}
                  className="flex h-10 w-full rounded-md border border-slate-300 bg-white px-3 py-1 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium"
                >
                  <option value="">-- Choose from Medicine Stock Inventory --</option>
                  {medicines.map((m) => (
                    <option key={m.id} value={m.id}>
                      [{m.category}] {m.item_name} — In Stock: {m.quantity} {m.unit} (₱{m.cost_per_unit}/unit)
                    </option>
                  ))}
                </select>

                {/* Or Custom Medicine Name if not in inventory */}
                {!formData.medicine_id && (
                  <div className="space-y-1.5 pt-1">
                    <Label htmlFor="custom_vaccine_name" className="text-xs text-slate-500 dark:text-slate-400">
                      Or type custom / outside medicine name:
                    </Label>
                    <Input
                      id="custom_vaccine_name"
                      name="custom_vaccine_name"
                      autoComplete="off"
                      placeholder="e.g. Rabies Vaccine, Vitamin B-Complex"
                      value={formData.vaccine_name}
                      onChange={(e) => setFormData({ ...formData, vaccine_name: e.target.value })}
                      className="bg-white dark:bg-slate-900"
                    />
                  </div>
                )}
              </div>

              {/* Dose, Unit & Cost */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="admin_dose" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Dose Amount *
                  </Label>
                  <Input
                    id="admin_dose"
                    name="admin_dose"
                    type="number"
                    step="0.1"
                    min="0.1"
                    required
                    value={formData.dose}
                    onChange={(e) => handleDoseChange(e.target.value)}
                    className="bg-white dark:bg-slate-900"
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="admin_dose_unit" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Packaging / Unit
                  </Label>
                  <Input
                    id="admin_dose_unit"
                    name="admin_dose_unit"
                    placeholder="vial, dose, ml, bottle"
                    value={formData.dose_unit}
                    onChange={(e) => setFormData({ ...formData, dose_unit: e.target.value })}
                    className="bg-white dark:bg-slate-900"
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="admin_cost" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Total Cost (₱)
                  </Label>
                  <Input
                    id="admin_cost"
                    name="admin_cost"
                    type="number"
                    step="0.01"
                    min="0"
                    value={formData.cost}
                    onChange={(e) => setFormData({ ...formData, cost: e.target.value })}
                    className="bg-white dark:bg-slate-900"
                  />
                </div>
              </div>

              {/* Dates */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="admin_date_given" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Date Given *
                  </Label>
                  <Input
                    id="admin_date_given"
                    name="admin_date_given"
                    type="date"
                    required
                    value={formData.date_given}
                    onChange={(e) => setFormData({ ...formData, date_given: e.target.value })}
                    className="bg-white dark:bg-slate-900"
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="admin_next_due" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Next Due Date (Booster / Repeat)
                  </Label>
                  <Input
                    id="admin_next_due"
                    name="admin_next_due"
                    type="date"
                    value={formData.next_due_date}
                    onChange={(e) => setFormData({ ...formData, next_due_date: e.target.value })}
                    className="bg-white dark:bg-slate-900"
                  />
                </div>
              </div>

              {/* Notes */}
              <div className="space-y-1">
                <Label htmlFor="admin_notes" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Treatment Notes / Reason / Symptoms
                </Label>
                <Input
                  id="admin_notes"
                  name="admin_notes"
                  autoComplete="off"
                  placeholder="e.g. Navel treatment after birth, routine quarterly deworming, high fever"
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  className="bg-white dark:bg-slate-900"
                />
              </div>

              {/* Actions */}
              <div className="pt-3 flex justify-end gap-3 border-t border-slate-200 dark:border-slate-800">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowAddModal(false)}
                  className="border-slate-300 text-slate-700 dark:border-slate-700 dark:text-slate-300"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={submitting}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white min-w-[150px] font-bold"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Saving...
                    </>
                  ) : (
                    <>
                      <Syringe className="mr-2 h-4 w-4" /> Administer & Deduct Stock
                    </>
                  )}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Camera QR Scanner Modal */}
      {isCameraOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-800 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl relative animate-in fade-in zoom-in duration-200">
            <div className="flex justify-between items-center p-4 border-b dark:border-slate-700 bg-slate-50 dark:bg-slate-900">
              <h3 className="font-bold text-slate-800 dark:text-white flex items-center gap-2">
                <ScanBarcode className="text-indigo-600" />
                Scan Animal Ear Tag (QR / Barcode)
              </h3>
              <button
                onClick={() => setIsCameraOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 p-1 bg-white dark:bg-slate-800 rounded-md shadow-sm border dark:border-slate-700"
                title="Close Camera"
                aria-label="Close Camera"
              >
                <X size={20} />
              </button>
            </div>
            <div className="p-4 bg-black">
              <div id="reader-camera" className="w-full rounded-lg overflow-hidden bg-black text-white"></div>
            </div>
            <div className="p-4 text-center text-sm text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900 border-t dark:border-slate-700">
              Point your camera at the animal's QR code or barcode to scan automatically.
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
