import { useState, useEffect, useRef, useMemo } from "react"
import { useSearchParams, Link } from "react-router-dom"
import api from "@/services/api"
import {
  Syringe,
  Plus,
  Search,
  Pill,
  Calendar,
  CheckCircle2,
  Edit2,
  Trash2,
  X,
  Loader2,
  Tractor,
  Camera,
  Download,
  Clock,
  Sparkles,
  ShieldCheck,
  RotateCcw,
  Zap,
  AlertCircle,
  Scale,
} from "lucide-react"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Html5Qrcode } from "html5-qrcode"
import { calculateAge, getStatusBadgeClass } from "@/lib/livestockUtils"
import {
  startBestCamera,
  playScanSuccessSound,
  triggerHapticFeedback,
  safeStopScanner,
} from "@/lib/scannerUtils"
import { parseDosageRule, calculateDoseFromWeight } from "@/lib/dosageUtils"
import { MEDICINE_TYPE_OPTIONS, CATEGORIES as STANDARD_MED_TYPES } from "@/pages/MedicineStock"

export interface AnimalOption {
  id: number
  animal_code: string
  rfid_number: string
  barcode_number?: string
  animal_name?: string
  species: string
  breed: string
  gender: string
  weight: number
  health_status: string
  breeding_status?: string
  birth_date?: string
  image_url?: string
}

export interface MedicineStockOption {
  id: number
  item_name: string
  category: string
  quantity: number
  unit: string
  min_stock: number
  cost_per_unit: number
  supplier?: string
  location?: string
  notes?: string
  dosage_amount?: number
  dosage_weight?: number
  dosage_unit?: string
}

export interface VaccinationRecord {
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

// Get current date and time formatted for input type="datetime-local" (YYYY-MM-DDTHH:mm)
function getCurrentDateTimeLocal(): string {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, "0")
  const day = String(now.getDate()).padStart(2, "0")
  const hours = String(now.getHours()).padStart(2, "0")
  const minutes = String(now.getMinutes()).padStart(2, "0")
  return `${year}-${month}-${day}T${hours}:${minutes}`
}

// Convert ISO string to input type="datetime-local" (YYYY-MM-DDTHH:mm)
function toDateTimeLocal(isoStr?: string | null): string {
  if (!isoStr) return getCurrentDateTimeLocal()
  const d = new Date(isoStr)
  if (isNaN(d.getTime())) return getCurrentDateTimeLocal()
  const year = d.getFullYear()
  const month = String(d.getMonth() + 1).padStart(2, "0")
  const day = String(d.getDate()).padStart(2, "0")
  const hours = String(d.getHours()).padStart(2, "0")
  const minutes = String(d.getMinutes()).padStart(2, "0")
  return `${year}-${month}-${day}T${hours}:${minutes}`
}

// Format timestamp for display in table and cards
function formatTimestamp(isoStr?: string | null): { date: string; time: string; full: string } {
  if (!isoStr) return { date: "—", time: "", full: "—" }
  const d = new Date(isoStr)
  if (isNaN(d.getTime())) return { date: "Invalid date", time: "", full: "Invalid date" }

  const date = d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  })
  const time = d.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  })
  return { date, time, full: `${date} • ${time}` }
}

export default function Vaccinations() {
  const [searchParams] = useSearchParams()
  const [vaccinations, setVaccinations] = useState<VaccinationRecord[]>([])
  const [animals, setAnimals] = useState<AnimalOption[]>([])
  const [medicines, setMedicines] = useState<MedicineStockOption[]>([])
  const [loading, setLoading] = useState(true)

  // Filter & Search
  const [viewMode, setViewMode] = useState<"profiles" | "logs">("profiles")
  const [speciesFilter, setSpeciesFilter] = useState<string>("ALL")
  const [searchQuery, setSearchQuery] = useState("")
  const [categoryFilter, setCategoryFilter] = useState("ALL")

  // Modal State
  const [showAddModal, setShowAddModal] = useState(false)
  const [editingRecord, setEditingRecord] = useState<VaccinationRecord | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const skipNextAutoDoseRef = useRef<boolean>(false)

  // Selected Animal & Scanner in Form
  const [scannedAnimal, setScannedAnimal] = useState<AnimalOption | null>(null)
  const [animalWeightInput, setAnimalWeightInput] = useState<string>("")
  const [tagSearchInput, setTagSearchInput] = useState("")
  const [isSearchingTag, setIsSearchingTag] = useState(false)
  const [scanMessage, setScanMessage] = useState<{ type: "success" | "error"; text: string } | null>(null)

  // Custom Quick Dosage Rule in Form (if medicine has no rule yet or user wants custom)
  const [customDoseAmount, setCustomDoseAmount] = useState<string>("")
  const [customDoseWeight, setCustomDoseWeight] = useState<string>("10")
  const [customDoseUnit, setCustomDoseUnit] = useState<string>("ml")
  const [showCustomRuleEditor, setShowCustomRuleEditor] = useState<boolean>(false)

  // Camera Scanner Modal & Torch
  const [isCameraOpen, setIsCameraOpen] = useState(false)
  const [isTorchOn, setIsTorchOn] = useState(false)
  const [torchSupported, setTorchSupported] = useState(false)
  const scannerRef = useRef<Html5Qrcode | null>(null)

  // Form State (Cost removed - all costing handled in Finance)
  const [formData, setFormData] = useState({
    animal_id: "",
    medicine_id: "",
    vaccine_name: "",
    vaccine_type: "Vaccines",
    custom_vaccine_type: "",
    dose: "1",
    dose_unit: "dose",
    date_given: getCurrentDateTimeLocal(),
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
      const fetchedAnimals: AnimalOption[] = Array.isArray(animRes.data) ? animRes.data : []
      setVaccinations(Array.isArray(vacRes.data) ? vacRes.data : [])
      setAnimals(fetchedAnimals)
      setMedicines(Array.isArray(medRes.data) ? medRes.data : [])

      // If URL has ?scan= or ?animal_id=, auto identify and open modal
      const scanParam = searchParams.get("scan") || searchParams.get("animal_id")
      if (scanParam && fetchedAnimals.length > 0) {
        const q = scanParam.trim().toLowerCase()
        const matched = fetchedAnimals.find(
          (a) =>
            a.animal_code?.toLowerCase() === q ||
            a.rfid_number?.toLowerCase() === q ||
            a.id.toString() === q
        )
        if (matched) {
          setScannedAnimal(matched)
          setFormData((prev) => ({
            ...prev,
            animal_id: matched.id.toString(),
            date_given: getCurrentDateTimeLocal(),
          }))
          setShowAddModal(true)
        }
      }
    } catch (err) {
      console.error("Failed to fetch medical & health data:", err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchData()
  }, [])

  // High-Speed Camera Scanner Handler (Accurate & Fast even with moving animals)
  useEffect(() => {
    if (!isCameraOpen) {
      if (scannerRef.current) {
        safeStopScanner(scannerRef.current).then(() => {
          scannerRef.current = null
          setIsTorchOn(false)
          setTorchSupported(false)
        })
      }
      return
    }

    let isCancelled = false
    const html5QrCode = new Html5Qrcode("reader-camera", {
      experimentalFeatures: {
        useBarCodeDetectorIfSupported: true, // Native Android GPU barcode acceleration!
      },
      verbose: false,
    })
    scannerRef.current = html5QrCode

    const onScanSuccess = (decodedText: string) => {
      playScanSuccessSound()
      triggerHapticFeedback()
      handleTagLookup(decodedText, true) // auto-open modal on camera match!
      setIsCameraOpen(false)
    }

    const startCamera = async () => {
      try {
        await startBestCamera(html5QrCode, onScanSuccess)
      } catch (err) {
        console.error("Camera start completely failed:", err)
        if (!isCancelled) {
          setScanMessage({
            type: "error",
            text: "Hindi mabuksan ang camera. Pakitiyak na pinayagan ang camera access sa iyong browser (pindutin ang lock icon sa browser URL bar).",
          })
          setIsCameraOpen(false)
        }
        return
      }

      if (isCancelled) {
        await safeStopScanner(html5QrCode)
        scannerRef.current = null
        return
      }

      try {
        const capabilities = html5QrCode.getRunningTrackCapabilities?.() as any
        if (capabilities && capabilities.torch) {
          setTorchSupported(true)
        }
      } catch {}
    }

    startCamera()

    return () => {
      isCancelled = true
      if (html5QrCode) {
        safeStopScanner(html5QrCode)
      }
      scannerRef.current = null
      setIsTorchOn(false)
      setTorchSupported(false)
    }
  }, [isCameraOpen])

  const toggleTorch = async () => {
    try {
      if (!scannerRef.current) return
      const nextTorch = !isTorchOn
      await scannerRef.current.applyVideoConstraints({
        advanced: [{ torch: nextTorch } as any],
      })
      setIsTorchOn(nextTorch)
    } catch (err) {
      console.error("Torch error:", err)
    }
  }

  // Lookup animal by RFID, barcode, or code, and optionally pop up the treatment modal
  const handleTagLookup = (query: string, autoOpenModal = true) => {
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
      setFormData((prev) => ({
        ...prev,
        animal_id: found.id.toString(),
        date_given: getCurrentDateTimeLocal(), // set fresh current timestamp
      }))
      setTagSearchInput("")
      setScanMessage({
        type: "success",
        text: `Animal Verified: Code ${found.animal_code} (${found.species} • ${found.breed || "Standard"})`,
      })
      if (autoOpenModal) {
        setEditingRecord(null)
        setShowAddModal(true)
      }
    } else {
      setScanMessage({
        type: "error",
        text: `Tag / Code "${query}" hindi nahanap sa records. Pakisuri kung rehistrado na ang hayop sa Livestock.`,
      })
    }
    setIsSearchingTag(false)
  }

  // Handle Medicine Selection
  const handleMedicineChange = (medicineId: string) => {
    if (!medicineId) {
      setFormData((prev) => ({
        ...prev,
        medicine_id: "",
        vaccine_name: editingRecord ? prev.vaccine_name : "",
      }))
      return
    }

    const med = medicines.find((m) => m.id === parseInt(medicineId))
    if (med) {
      let doseVal = formData.dose || "1"
      let doseUnitVal = med.unit || "unit"

      // Check if medicine has weight-based dosage rule (e.g. kada 10kg, 0.5ml)
      const rule = parseDosageRule(med.notes, med.dosage_amount, med.dosage_weight, med.dosage_unit)
      const currentWeight = parseFloat(animalWeightInput) || scannedAnimal?.weight || 0
      if (rule) {
        doseUnitVal = rule.unit
        if (currentWeight > 0) {
          const rec = calculateDoseFromWeight(currentWeight, rule)
          doseVal = rec.formattedDose
        } else {
          doseVal = rule.amount.toString()
        }
      }

      const isStandardType = STANDARD_MED_TYPES.includes(med.category || "")
      setFormData((prev) => ({
        ...prev,
        medicine_id: medicineId,
        vaccine_name: med.item_name,
        vaccine_type: isStandardType ? med.category : "Others",
        custom_vaccine_type: isStandardType ? "" : (med.category || ""),
        dose: doseVal,
        dose_unit: doseUnitVal,
      }))
    }
  }

  // Sync animal weight input when scanned animal changes
  useEffect(() => {
    if (scannedAnimal) {
      setAnimalWeightInput(scannedAnimal.weight ? scannedAnimal.weight.toString() : "")
    } else {
      setAnimalWeightInput("")
    }
  }, [scannedAnimal?.id, scannedAnimal?.weight])

  // Active dosage rule from selected medicine or custom rule override
  const activeDosageRule = useMemo(() => {
    if (customDoseAmount && parseFloat(customDoseAmount) > 0 && customDoseWeight && parseFloat(customDoseWeight) > 0) {
      return {
        amount: parseFloat(customDoseAmount),
        unit: customDoseUnit || "ml",
        weight: parseFloat(customDoseWeight),
      }
    }
    if (!selectedMed) return null
    return parseDosageRule(
      selectedMed.notes,
      selectedMed.dosage_amount,
      selectedMed.dosage_weight,
      selectedMed.dosage_unit
    )
  }, [selectedMed, customDoseAmount, customDoseWeight, customDoseUnit])

  // Automatically recalculate and populate dose whenever active rule, animal, or animalWeightInput changes
  useEffect(() => {
    if (skipNextAutoDoseRef.current) {
      skipNextAutoDoseRef.current = false
      return
    }
    const weightNum = parseFloat(animalWeightInput) || scannedAnimal?.weight || 0
    if (activeDosageRule && weightNum > 0) {
      const rec = calculateDoseFromWeight(weightNum, activeDosageRule)
      setFormData((prev) => ({
        ...prev,
        dose: rec.formattedDose,
        dose_unit: rec.unit,
      }))
    }
  }, [activeDosageRule, animalWeightInput, scannedAnimal?.id])

  // Handle Dose Change
  const handleDoseChange = (doseVal: string) => {
    setFormData((prev) => ({ ...prev, dose: doseVal }))
  }

  const handleOpenModalWithAnimal = (animal?: AnimalOption) => {
    setEditingRecord(null)
    skipNextAutoDoseRef.current = false
    setCustomDoseAmount("")
    setShowCustomRuleEditor(false)
    if (animal) {
      setScannedAnimal(animal)
      setFormData({
        animal_id: animal.id.toString(),
        medicine_id: "",
        vaccine_name: "",
        vaccine_type: "Vaccines",
        custom_vaccine_type: "",
        dose: "1",
        dose_unit: "dose",
        date_given: getCurrentDateTimeLocal(),
        next_due_date: "",
        notes: "",
      })
    } else {
      setScannedAnimal(null)
      setFormData({
        animal_id: "",
        medicine_id: "",
        vaccine_name: "",
        vaccine_type: "Vaccines",
        custom_vaccine_type: "",
        dose: "1",
        dose_unit: "dose",
        date_given: getCurrentDateTimeLocal(),
        next_due_date: "",
        notes: "",
      })
    }
    setScanMessage(null)
    setTagSearchInput("")
    setShowAddModal(true)
  }

  const handleOpenEditModal = (record: VaccinationRecord) => {
    setEditingRecord(record)
    skipNextAutoDoseRef.current = true
    setCustomDoseAmount("")
    setShowCustomRuleEditor(false)

    const matchedAnimal =
      animals.find((a) => a.id === record.animal_id) || record.animal || null
    setScannedAnimal(matchedAnimal)
    setAnimalWeightInput(matchedAnimal?.weight ? matchedAnimal.weight.toString() : "")

    const isStandardType = STANDARD_MED_TYPES.includes(record.vaccine_type || "")
    setFormData({
      animal_id: record.animal_id.toString(),
      medicine_id: record.medicine_id ? record.medicine_id.toString() : "",
      vaccine_name: record.vaccine_name || "",
      vaccine_type: isStandardType ? (record.vaccine_type || "Vaccines") : "Others",
      custom_vaccine_type: isStandardType ? "" : (record.vaccine_type || ""),
      dose: record.dose ? record.dose.toString() : "1",
      dose_unit: record.dose_unit || "dose",
      date_given: toDateTimeLocal(record.date_given),
      next_due_date: record.next_due_date ? record.next_due_date.split("T")[0] : "",
      notes: record.notes || "",
    })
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

    if (!formData.vaccine_name && !formData.medicine_id) {
      alert("Please select a medicine or enter a treatment name.")
      return
    }

    if (!editingRecord && selectedMed && selectedMed.quantity <= 0) {
      const confirmProceed = window.confirm(
        `Warning: ${selectedMed.item_name} has 0 stock remaining in Medicine Stock inventory. Proceed anyway?`
      )
      if (!confirmProceed) return
    }

    try {
      setSubmitting(true)
      const resolvedType =
        formData.vaccine_type === "Others" && formData.custom_vaccine_type.trim()
          ? formData.custom_vaccine_type.trim()
          : formData.vaccine_type || "Vaccines"

      const payload: any = {
        animal_id: parseInt(formData.animal_id),
        vaccine_name: formData.vaccine_name.trim(),
        vaccine_type: resolvedType,
        cost: 0,
        dose: parseFloat(formData.dose) || 1,
        dose_unit: formData.dose_unit || "unit",
        date_given: new Date(formData.date_given).toISOString(), // Full timestamp with date and time
        notes: formData.notes.trim(),
      }

      if (formData.medicine_id) {
        payload.medicine_id = parseInt(formData.medicine_id)
      } else {
        payload.medicine_id = null
      }

      if (formData.next_due_date) {
        payload.next_due_date = new Date(formData.next_due_date).toISOString()
      } else {
        payload.next_due_date = null
      }

      if (editingRecord) {
        await api.put(`/vaccinations/${editingRecord.id}`, payload)
      } else {
        await api.post("/vaccinations/", payload)
      }

      // If animal weight was provided and changed, save it to the animal's record
      if (
        scannedAnimal &&
        animalWeightInput &&
        parseFloat(animalWeightInput) > 0 &&
        parseFloat(animalWeightInput) !== scannedAnimal.weight
      ) {
        api.put(`/livestock/${scannedAnimal.id}`, {
          ...scannedAnimal,
          weight: parseFloat(animalWeightInput),
        }).catch(console.error)
      }

      setShowAddModal(false)
      await fetchData() // Refresh records and updated medicine stock!

      if (editingRecord) {
        alert(
          `Matagumpay na na-update ang medical record para kay ${scannedAnimal?.animal_code || `Animal #${formData.animal_id}`}!`
        )
      } else {
        alert(
          `Successfully logged treatment for ${scannedAnimal?.animal_code || `Animal #${formData.animal_id}`} at ${
            formatTimestamp(formData.date_given).full
          }! ${formData.medicine_id ? "Inventory stock was automatically deducted." : ""}`
        )
      }

      // Reset
      setEditingRecord(null)
      setScannedAnimal(null)
      setAnimalWeightInput("")
      setCustomDoseAmount("")
      setShowCustomRuleEditor(false)
      setFormData({
        animal_id: "",
        medicine_id: "",
        vaccine_name: "",
        vaccine_type: "Vaccines",
        custom_vaccine_type: "",
        dose: "1",
        dose_unit: "dose",
        date_given: getCurrentDateTimeLocal(),
        next_due_date: "",
        notes: "",
      })
    } catch (err: any) {
      console.error("Failed to record treatment:", err)
      const msg = err.response?.data?.details || err.response?.data?.error || "Error saving medical & health record."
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
      const matchCat =
        categoryFilter === "ALL" ||
        (v.vaccine_type && v.vaccine_type.toLowerCase() === categoryFilter.toLowerCase())

      const q = searchQuery.toLowerCase().trim()
      const matchSearch =
        !q ||
        Boolean(v.animal?.animal_code && v.animal.animal_code.toLowerCase().includes(q)) ||
        Boolean(v.animal?.rfid_number && v.animal.rfid_number.toLowerCase().includes(q)) ||
        Boolean(v.vaccine_name && v.vaccine_name.toLowerCase().includes(q)) ||
        Boolean(v.notes && v.notes.toLowerCase().includes(q))

      return Boolean(matchCat && matchSearch)
    })
  }, [vaccinations, categoryFilter, searchQuery])

  // Dynamic categories list for filter dropdown
  const availableCategories = useMemo(() => {
    const set = new Set<string>(STANDARD_MED_TYPES)
    vaccinations.forEach((v) => {
      if (v.vaccine_type) set.add(v.vaccine_type)
    })
    return Array.from(set)
  }, [vaccinations])

  // Statistics (Cost removed - all costing is managed in Finance)
  const stats = useMemo(() => {
    const totalRecords = vaccinations.length
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const upcomingCount = vaccinations.filter((v) => {
      if (!v.next_due_date) return false
      const d = new Date(v.next_due_date)
      return !isNaN(d.getTime()) && d >= today
    }).length
    const vaccinesCount = vaccinations.filter(
      (v) => v.vaccine_type?.toLowerCase() === "vaccine" || v.vaccine_type?.toLowerCase() === "vaccines"
    ).length
    const medsCount = totalRecords - vaccinesCount
    return { totalRecords, upcomingCount, vaccinesCount, medsCount }
  }, [vaccinations])

  const exportToCSV = () => {
    const headers = [
      "ID",
      "Animal Code",
      "Species",
      "Treatment / Medicine",
      "Medicine Type",
      "Dose Administered",
      "Date & Time Given",
      "Next Due Date",
      "Notes",
    ]

    const rows = filteredRecords.map((v) => [
      v.id,
      `"${v.animal?.animal_code || v.animal_id}"`,
      `"${v.animal?.species || ""}"`,
      `"${v.vaccine_name || ""}"`,
      `"${v.vaccine_type || ""}"`,
      `"${v.dose || 1} ${v.dose_unit || ""}"`,
      `"${formatTimestamp(v.date_given).full}"`,
      v.next_due_date ? `"${formatTimestamp(v.next_due_date).date}"` : "N/A",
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
    <div className="space-y-6 w-full pb-12 min-w-0">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5 sm:gap-3 flex-wrap">
            <span className="p-2 rounded-xl bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/20 shrink-0">
              <Syringe className="h-5 w-5 sm:h-6 sm:w-6" />
            </span>
            <h1 className="text-xl sm:text-2xl lg:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Medical, Health & Medicine Administration
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-2xl">
            Scan animal ear tags/barcodes to administer medicines, log vaccinations, and automatically deduct stock.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 shrink-0">
          <Button
            onClick={exportToCSV}
            variant="outline"
            className="border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 text-xs sm:text-sm"
          >
            <Download className="mr-1.5 sm:mr-2 h-4 w-4 shrink-0" /> Export CSV
          </Button>
          <Button
            onClick={() => handleOpenModalWithAnimal()}
            className="bg-emerald-600 hover:bg-emerald-500 text-white font-semibold shadow-md shadow-emerald-950/20 text-xs sm:text-sm"
          >
            <Plus className="mr-1.5 sm:mr-2 h-4 w-4 shrink-0" /> Administer Medicine / Log Treatment
          </Button>
        </div>
      </div>

      {/* Quick Scan & Treat Hero Card */}
      <Card className="rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-50/70 via-white to-emerald-50/50 shadow-sm dark:border-indigo-900/50 dark:from-slate-900 dark:via-slate-900 dark:to-slate-950 overflow-hidden">
        <CardContent className="p-4 sm:p-6 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/40">
                <Camera className="h-3.5 w-3.5 text-indigo-500" />
                Quick Scan &amp; Administer
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white leading-snug">
                Scan Animal Tag to Give Medicine
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md hidden md:block">
              Gamitin ang phone camera (QR / Barcode) o i-type ang Animal Code. Agad bubukas ang pagtatala ng gamot.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2 border-t border-indigo-100 dark:border-indigo-950/60">
            {/* Quick Type Input */}
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                id="quickTagSearch"
                name="quickTagSearch"
                autoComplete="off"
                placeholder="I-type o i-scan ang Animal Code (e.g. COW-001)..."
                value={tagSearchInput}
                onChange={(e) => setTagSearchInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && tagSearchInput.trim()) {
                    e.preventDefault()
                    handleTagLookup(tagSearchInput, true)
                  }
                }}
                className="pl-9 h-11 border-indigo-200 bg-white text-sm dark:border-indigo-800/60 dark:bg-slate-800 dark:text-white w-full"
              />
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <Button
                onClick={() => {
                  if (tagSearchInput.trim()) {
                    handleTagLookup(tagSearchInput, true)
                  } else {
                    setIsCameraOpen(true)
                  }
                }}
                className="w-full sm:w-auto h-11 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold px-5 whitespace-nowrap shadow-md shadow-indigo-950/20"
              >
                {tagSearchInput.trim() ? (
                  <>
                    <ShieldCheck className="mr-2 h-4 w-4 shrink-0" /> Kilalanin & Gamutin
                  </>
                ) : (
                  <>
                    <Camera className="mr-2 h-4 w-4 shrink-0" /> Buksan ang Camera Scan
                  </>
                )}
              </Button>
            </div>
          </div>

          {/* Quick scan feedback banner */}
          {scanMessage && (
            <div
              className={`flex items-center justify-between p-3 rounded-xl border text-xs sm:text-sm animate-in fade-in duration-200 ${
                scanMessage.type === "success"
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
                  : "bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300"
              }`}
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{scanMessage.text}</span>
              </div>
              {scanMessage.type === "error" && (
                <Link
                  to="/livestock"
                  className="font-semibold underline ml-3 text-rose-700 dark:text-rose-300 hover:opacity-80 shrink-0"
                >
                  Pumunta sa Livestock &rarr;
                </Link>
              )}
            </div>
          )}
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
                {stats.medsCount}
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
                Upcoming Boosters / Follow-ups
              </p>
              <h3 className="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1">
                {stats.upcomingCount}
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">Scheduled next due dates</p>
            </div>
            <div className="h-12 w-12 rounded-xl bg-amber-100 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400 flex items-center justify-center">
              <Sparkles className="h-6 w-6" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Table / Per-Animal Profiles Card */}
      <Card className="border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
        <CardHeader className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 space-y-4">
          {/* View Mode Toggle Tabs */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 self-start">
              <button
                type="button"
                onClick={() => setViewMode("profiles")}
                className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-all ${
                  viewMode === "profiles"
                    ? "bg-emerald-600 text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                }`}
              >
                Profile Bawat Hayop / Kambing ({animals.length})
              </button>
              <button
                type="button"
                onClick={() => setViewMode("logs")}
                className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-all ${
                  viewMode === "logs"
                    ? "bg-emerald-600 text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                }`}
              >
                Lahat ng Medical Log ({vaccinations.length})
              </button>
            </div>

            {viewMode === "profiles" && (
              <div className="flex items-center gap-1.5 flex-wrap">
                {["ALL", ...Array.from(new Set(animals.map((a) => a.species).filter(Boolean)))].map((sp) => {
                  const label =
                    sp === "ALL"
                      ? "Lahat ng Hayop"
                      : sp === "Goat"
                      ? "Goat (Kambing)"
                      : sp === "Cattle"
                      ? "Cattle (Baka)"
                      : sp === "Pig"
                      ? "Pig (Baboy)"
                      : sp
                  return (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => setSpeciesFilter(sp)}
                      className={`px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors ${
                        speciesFilter === sp
                          ? "bg-indigo-600 text-white border-indigo-600"
                          : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"
                      }`}
                    >
                      {label}
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                placeholder={
                  viewMode === "profiles"
                    ? "Hanapin ang hayop / kambing (hal. Kambing 02) o gamot na naiturok..."
                    : "Search by animal code, medicine name, or notes..."
                }
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 border-slate-300 bg-slate-50 text-slate-900 placeholder:text-slate-400 focus-visible:ring-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div className="flex items-center gap-2">
              <Label htmlFor="categoryFilter" className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                Type:
              </Label>
              <select
                id="categoryFilter"
                name="categoryFilter"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="flex h-9 rounded-md border border-slate-300 bg-white px-3 py-1 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="ALL">All Medicine Types</option>
                {availableCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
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
          ) : viewMode === "profiles" ? (
            (() => {
              const q = searchQuery.trim().toLowerCase()
              const filteredProfiles = animals.filter((animal) => {
                if (speciesFilter !== "ALL" && animal.species !== speciesFilter) return false
                const animalRecords = vaccinations.filter((v) => v.animal_id === animal.id)
                if (
                  categoryFilter !== "ALL" &&
                  !animalRecords.some((v) => (v.vaccine_type || "General") === categoryFilter)
                ) {
                  return false
                }
                if (!q) return true
                const matchesAnimal =
                  animal.animal_code?.toLowerCase().includes(q) ||
                  animal.animal_name?.toLowerCase().includes(q) ||
                  animal.species?.toLowerCase().includes(q) ||
                  animal.breed?.toLowerCase().includes(q)
                const matchesInjectedMed = animalRecords.some(
                  (v) =>
                    v.vaccine_name?.toLowerCase().includes(q) ||
                    v.vaccine_type?.toLowerCase().includes(q) ||
                    v.notes?.toLowerCase().includes(q)
                )
                return matchesAnimal || matchesInjectedMed
              })

              if (filteredProfiles.length === 0) {
                return (
                  <div className="text-center py-16 px-4">
                    <div className="h-16 w-16 mx-auto rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mb-3">
                      <Tractor className="h-8 w-8" />
                    </div>
                    <h3 className="text-lg font-bold text-slate-800 dark:text-white">
                      Walang nahanap na profile ng hayop
                    </h3>
                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">
                      Subukang palitan ang species filter o i-clear ang hinahanap sa search box.
                    </p>
                  </div>
                )
              }

              return (
                <div className="p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {filteredProfiles.map((animal) => {
                    const animalShots = vaccinations
                      .filter(
                        (v) =>
                          v.animal_id === animal.id &&
                          (categoryFilter === "ALL" || (v.vaccine_type || "General") === categoryFilter)
                      )
                      .sort((a, b) => new Date(b.date_given).getTime() - new Date(a.date_given).getTime())

                    return (
                      <div
                        key={animal.id}
                        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/40 p-4 sm:p-5 flex flex-col justify-between gap-4 hover:border-emerald-300 dark:hover:border-emerald-700/70 transition-colors shadow-sm"
                      >
                        {/* Top Animal Profile Header */}
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-3.5 min-w-0">
                              {animal.image_url ? (
                                <img
                                  src={animal.image_url}
                                  alt={animal.animal_code}
                                  className="h-14 w-14 rounded-2xl object-cover border-2 border-emerald-400/50 shrink-0 shadow-sm"
                                />
                              ) : (
                                <div className="h-14 w-14 rounded-2xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0 border border-emerald-300/40">
                                  <Tractor className="h-7 w-7" />
                                </div>
                              )}
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <Link
                                    to={`/livestock/${animal.id}`}
                                    className="font-extrabold text-base sm:text-lg text-slate-900 dark:text-white hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors"
                                  >
                                    {animal.animal_code}
                                    {animal.animal_name ? ` (${animal.animal_name})` : ""}
                                  </Link>
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${getStatusBadgeClass(
                                      animal.health_status
                                    )}`}
                                  >
                                    {animal.health_status || "Healthy"}
                                  </span>
                                </div>
                                <p className="text-xs text-slate-600 dark:text-slate-300 font-medium mt-0.5">
                                  {animal.species === "Goat" ? "Goat (Kambing)" : animal.species} &bull;{" "}
                                  {animal.breed || "Standard"} &bull;{" "}
                                  {animal.gender === "Female" ? "♀ Babae" : "♂ Lalaki"}
                                </p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                  Edad: <strong>{calculateAge(animal.birth_date)}</strong> &bull; Timbang:{" "}
                                  <strong>{animal.weight ? `${animal.weight} kg` : "—"}</strong>
                                </p>
                              </div>
                            </div>

                            <span
                              className={`px-2.5 py-1 rounded-full text-xs font-extrabold shrink-0 ${
                                animalShots.length > 0
                                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30"
                                  : "bg-slate-200/70 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                              }`}
                            >
                              {animalShots.length} Naiturok
                            </span>
                          </div>

                          {/* Mga Naiturok sa Kanya List */}
                          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-3 space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                                <Syringe className="h-3.5 w-3.5 text-emerald-500" />
                                Mga Naiturok / Naibigay na Gamot
                              </span>
                            </div>

                            {animalShots.length === 0 ? (
                              <p className="text-xs text-slate-400 italic py-2 text-center">
                                Wala pang naitatalang naiturok kay {animal.animal_code}.
                              </p>
                            ) : (
                              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-52 overflow-y-auto pr-1">
                                {animalShots.map((shot) => {
                                  const ts = formatTimestamp(shot.date_given)
                                  return (
                                    <div
                                      key={shot.id}
                                      className="py-2 first:pt-1 last:pb-1 flex items-start justify-between gap-2"
                                    >
                                      <div className="min-w-0 space-y-0.5">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                          <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                                            {shot.vaccine_name}
                                          </span>
                                          <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                                            {shot.vaccine_type || "General"}
                                          </span>
                                          <span className="px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                                            {shot.dose || 1} {shot.dose_unit || "dose"}
                                          </span>
                                        </div>
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                          Naiturok: {ts.full}
                                          {shot.next_due_date
                                            ? ` • Next: ${formatTimestamp(shot.next_due_date).date}`
                                            : ""}
                                        </p>
                                        {shot.notes && (
                                          <p className="text-[11px] text-slate-500 dark:text-slate-400 italic line-clamp-1">
                                            &ldquo;{shot.notes}&rdquo;
                                          </p>
                                        )}
                                      </div>
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => handleOpenEditModal(shot)}
                                        className="h-7 w-7 p-0 text-indigo-500 hover:text-indigo-700 shrink-0"
                                        title="Edit record"
                                      >
                                        <Edit2 className="h-3.5 w-3.5" />
                                      </Button>
                                    </div>
                                  )
                                })}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Card Footer Actions */}
                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                          <Link
                            to={`/livestock/${animal.id}`}
                            className="text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline"
                          >
                            Buksan ang Buong Profile &rarr;
                          </Link>
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => handleOpenModalWithAnimal(animal)}
                            className="h-8 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-3"
                          >
                            <Plus className="h-3.5 w-3.5 mr-1" /> Turukan
                          </Button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )
            })()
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
            <>
              {/* Mobile / Small Screen Card View */}
              <div className="divide-y divide-slate-200 dark:divide-slate-800 md:hidden">
                {filteredRecords.map((v) => {
                  const ts = formatTimestamp(v.date_given)
                  return (
                    <div key={v.id} className="p-4 space-y-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-3 min-w-0">
                          {v.animal?.image_url ? (
                            <img
                              src={v.animal.image_url}
                              alt={v.animal.animal_code}
                              className="h-11 w-11 rounded-lg object-cover border border-slate-300 dark:border-slate-700 shrink-0"
                            />
                          ) : (
                            <div className="h-11 w-11 rounded-lg bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                              <Tractor className="h-5 w-5" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <Link
                              to={`/livestock/${v.animal_id}`}
                              className="font-extrabold text-slate-900 dark:text-white hover:text-emerald-600 dark:hover:text-emerald-400 block"
                            >
                              {v.animal?.animal_code ? `Tag: ${v.animal.animal_code}` : `Animal #${v.animal_id}`}
                            </Link>
                            <span className="text-xs text-slate-500 dark:text-slate-400">
                              {v.animal?.species || "Livestock"} {v.animal?.breed ? `• ${v.animal.breed}` : ""}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleOpenEditModal(v)}
                            className="h-8 w-8 p-0 text-indigo-600 dark:text-indigo-400"
                            title="Edit record"
                          >
                            <Edit2 className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleDelete(v.id)}
                            className="h-8 w-8 p-0 text-rose-500"
                            title="Delete record"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>

                      <div className="bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-bold text-sm text-slate-900 dark:text-white break-words">
                            {v.vaccine_name}
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-200 dark:border-blue-800/40 shrink-0">
                            {v.vaccine_type || "General"}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                          <span>Dose: <strong>{v.dose || 1} {v.dose_unit || "unit"}</strong></span>
                          <span>•</span>
                          <span>Given: <strong>{ts.full}</strong></span>
                        </div>
                        {v.next_due_date && (
                          <div className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                            Next Due: {formatTimestamp(v.next_due_date).date}
                          </div>
                        )}
                        {v.notes && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 italic line-clamp-2">{v.notes}</p>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>

              {/* Desktop Spacious 6-Column Table (100% visible without clipping) */}
              <div className="hidden md:block w-full overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs uppercase border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Animal</th>
                      <th className="px-4 py-3 font-semibold">Treatment / Medicine &amp; Type</th>
                      <th className="px-3 py-3 font-semibold">Dose Given</th>
                      <th className="px-3 py-3 font-semibold">Given (Petsa at Oras)</th>
                      <th className="px-3 py-3 font-semibold">Next Due</th>
                      <th className="px-4 py-3 text-right font-semibold">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredRecords.map((v) => {
                      const ts = formatTimestamp(v.date_given)
                      return (
                        <tr
                          key={v.id}
                          className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors"
                        >
                          {/* Animal Info */}
                          <td className="px-4 py-3.5 whitespace-nowrap">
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
                                <Link
                                  to={`/livestock/${v.animal_id}`}
                                  className="font-bold text-slate-900 dark:text-white hover:text-emerald-600 dark:hover:text-emerald-400 block"
                                >
                                  {v.animal?.animal_code ? `Tag: ${v.animal.animal_code}` : `Animal #${v.animal_id}`}
                                </Link>
                                <div className="text-xs text-slate-500 dark:text-slate-400">
                                  {v.animal?.species || "Livestock"} {v.animal?.breed ? `• ${v.animal.breed}` : ""}
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* Medicine Info & Type Badge combined cleanly */}
                          <td className="px-4 py-3.5 min-w-[220px]">
                            <div className="flex items-start gap-2.5">
                              <Pill className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                              <div className="min-w-0">
                                <span className="font-bold text-slate-900 dark:text-white block leading-snug break-words">
                                  {v.vaccine_name}
                                </span>
                                <div className="mt-1 flex flex-wrap items-center gap-2">
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-100 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300 border border-blue-200 dark:border-blue-800/40">
                                    {v.vaccine_type || "General"}
                                  </span>
                                </div>
                                {v.notes && (
                                  <p className="text-xs text-slate-500 dark:text-slate-400 italic line-clamp-2 mt-1">
                                    {v.notes}
                                  </p>
                                )}
                              </div>
                            </div>
                          </td>

                          {/* Dose */}
                          <td className="px-3 py-3.5 whitespace-nowrap font-bold text-slate-800 dark:text-slate-200">
                            {v.dose || 1} <span className="font-normal text-xs text-slate-500 dark:text-slate-400">{v.dose_unit || "unit"}</span>
                          </td>

                          {/* Exact Timestamp Given */}
                          <td className="px-3 py-3.5 whitespace-nowrap">
                            <div className="space-y-0.5">
                              <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 text-xs">
                                <Calendar className="h-3.5 w-3.5 text-slate-400" />
                                {ts.date}
                              </div>
                              <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-mono flex items-center gap-1.5">
                                <Clock className="h-3 w-3" />
                                {ts.time}
                              </div>
                            </div>
                          </td>

                          {/* Next Due Date */}
                          <td className="px-3 py-3.5 whitespace-nowrap text-xs">
                            {v.next_due_date ? (
                              <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                                <Calendar className="h-3.5 w-3.5" />
                                {formatTimestamp(v.next_due_date).date}
                              </span>
                            ) : (
                              <span className="text-slate-400 italic">None</span>
                            )}
                          </td>

                          {/* Actions: Edit & Delete */}
                          <td className="px-4 py-3.5 whitespace-nowrap text-right">
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleOpenEditModal(v)}
                                className="h-8 w-8 p-0 text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:text-indigo-300 dark:hover:bg-indigo-950/40"
                                title="Edit record"
                                aria-label="Edit record"
                              >
                                <Edit2 className="h-4 w-4" />
                              </Button>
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

      {/* Administer Medicine Modal (Verified Animal Record + Medicine Selector + Timestamp) */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md p-4 overflow-y-auto animate-in fade-in duration-200">
          <div className="relative w-full max-w-2xl rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 sm:p-7 shadow-2xl my-8 max-h-[92vh] overflow-y-auto">
            {/* Close Button */}
            <button
              onClick={() => {
                setShowAddModal(false)
                setEditingRecord(null)
              }}
              className="absolute top-5 right-5 rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition-colors"
              aria-label="Close modal"
            >
              <X className="h-5 w-5" />
            </button>

            {/* Modal Header */}
            <div className="flex items-center gap-3.5 mb-6 pr-8">
              <div className="p-3 rounded-2xl bg-gradient-to-tr from-emerald-600 to-teal-500 text-white shadow-lg shadow-emerald-500/20 shrink-0">
                <Syringe className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                  {editingRecord ? "Edit Medical & Health Record" : "Administer Medicine & Health Log"}
                </h3>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                  {editingRecord
                    ? "I-edit ang mga detalye ng panggagamot, dosis, uri ng gamot, petsa, o obserbasyon."
                    : "I-verify ang hayop, piliin ang gamot na ibabawas sa imbentaryo, at itala ang eksaktong oras."}
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5">
              {/* STEP 1: VERIFIED ANIMAL RECORD */}
              <div className="rounded-2xl border border-emerald-500/20 bg-emerald-50/50 dark:border-emerald-500/20 dark:bg-emerald-950/15 p-4 sm:p-5 space-y-3.5 transition-all">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="flex items-center justify-center h-6 w-6 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 font-bold text-xs ring-1 ring-emerald-500/30">
                      1
                    </span>
                    <Label className="text-xs sm:text-sm font-bold text-emerald-950 dark:text-emerald-300 uppercase tracking-wide">
                      Verified Animal Record (Hayop na Gagamutin) *
                    </Label>
                  </div>
                  {scannedAnimal && (
                    <button
                      type="button"
                      onClick={() => {
                        setScannedAnimal(null)
                        setFormData((prev) => ({ ...prev, animal_id: "" }))
                      }}
                      className="text-xs text-rose-500 hover:text-rose-600 hover:underline font-semibold transition-colors"
                    >
                      Palitan ang Hayop
                    </button>
                  )}
                </div>

                {scannedAnimal ? (
                  /* Verified Animal Record Card */
                  <div className="bg-white dark:bg-slate-900/90 rounded-2xl border border-emerald-500/30 dark:border-emerald-500/30 p-4 shadow-sm space-y-3">
                    <div className="flex items-center gap-3.5">
                      {scannedAnimal.image_url ? (
                        <img
                          src={scannedAnimal.image_url}
                          alt={scannedAnimal.animal_code}
                          className="h-16 w-16 rounded-2xl object-cover border-2 border-emerald-400/50 shadow-sm shrink-0"
                        />
                      ) : (
                        <div className="h-16 w-16 rounded-2xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 flex items-center justify-center font-bold text-sm shrink-0 border border-emerald-300/40">
                          <Tractor className="h-8 w-8" />
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-extrabold text-lg text-slate-900 dark:text-white">
                            Tag: {scannedAnimal.animal_code}
                          </span>
                          <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold shadow-sm ${getStatusBadgeClass(scannedAnimal.breeding_status || scannedAnimal.health_status)}`}>
                            {scannedAnimal.breeding_status || scannedAnimal.health_status || "Healthy"}
                          </span>
                        </div>
                        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 font-medium mt-0.5">
                          {scannedAnimal.species} • {scannedAnimal.breed || "Standard Breed"} • {scannedAnimal.gender === "Female" ? "♀ Babae" : "♂ Lalaki"}
                        </p>
                      </div>
                      <div className="h-9 w-9 rounded-full bg-emerald-100 dark:bg-emerald-900/60 text-emerald-600 dark:text-emerald-300 flex items-center justify-center shrink-0 shadow-sm">
                        <CheckCircle2 className="h-5 w-5" />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                      <div className="bg-slate-50 dark:bg-slate-800/60 p-2.5 rounded-xl">
                        <span className="text-slate-400 block text-[10px] uppercase font-semibold">Edad (Age):</span>
                        <span className="font-bold text-slate-900 dark:text-slate-100 mt-0.5 block">
                          {calculateAge(scannedAnimal.birth_date)}
                        </span>
                      </div>
                      <div className="bg-slate-50 dark:bg-slate-800/60 p-2.5 rounded-xl border border-indigo-200/50 dark:border-indigo-800/40">
                        <div className="flex items-center justify-between">
                          <span className="text-slate-400 block text-[10px] uppercase font-semibold">Timbang (Weight):</span>
                          {(!animalWeightInput || parseFloat(animalWeightInput) <= 0) && (
                            <span className="text-[10px] text-amber-500 font-bold animate-pulse">Ilagay ang kg</span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <Input
                            type="number"
                            step="0.1"
                            min="0.1"
                            placeholder="kg"
                            value={animalWeightInput}
                            onChange={(e) => setAnimalWeightInput(e.target.value)}
                            className="h-7 w-20 px-2 py-0 text-xs font-black bg-white dark:bg-slate-900 border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 focus:ring-1 focus:ring-indigo-500"
                          />
                          <span className="text-xs font-bold text-slate-600 dark:text-slate-300">kg</span>
                        </div>
                      </div>
                      <div className="bg-slate-50 dark:bg-slate-800/60 p-2.5 rounded-xl">
                        <span className="text-slate-400 block text-[10px] uppercase font-semibold">Kalusugan:</span>
                        <span className="font-bold text-emerald-600 dark:text-emerald-400 mt-0.5 block">
                          {scannedAnimal.health_status || "Healthy"}
                        </span>
                      </div>
                    </div>

                    {/* Confirmation Callout */}
                    <div className="bg-emerald-500/10 dark:bg-emerald-500/15 p-2.5 rounded-xl text-emerald-800 dark:text-emerald-300 text-xs flex items-center gap-2 border border-emerald-500/20">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <span><strong>Tama ang Hayop:</strong> Handa na para sa pagpapainom o pag-administer ng gamot sa ibaba.</span>
                    </div>
                  </div>
                ) : (
                  /* Scan or Select Animal Inputs */
                  <div className="space-y-3">
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <Input
                          id="modalScanTagInput"
                          name="modalScanTagInput"
                          autoComplete="off"
                          placeholder="I-type ang Animal Code (e.g. COW-010)..."
                          value={tagSearchInput}
                          onChange={(e) => setTagSearchInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && tagSearchInput.trim()) {
                              e.preventDefault()
                              handleTagLookup(tagSearchInput, false)
                            }
                          }}
                          className="pl-9 h-11 border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-white rounded-xl"
                        />
                      </div>
                      <Button
                        type="button"
                        onClick={() => handleTagLookup(tagSearchInput, false)}
                        disabled={!tagSearchInput.trim() || isSearchingTag}
                        className="bg-emerald-600 hover:bg-emerald-500 text-white shrink-0 h-11 px-4 rounded-xl font-semibold shadow-sm"
                      >
                        {isSearchingTag ? "Searching..." : "Lookup"}
                      </Button>
                      <Button
                        type="button"
                        onClick={() => setIsCameraOpen(true)}
                        variant="outline"
                        className="border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800 shrink-0 h-11 px-3 rounded-xl"
                        title="Scan gamit ang Camera"
                        aria-label="Scan gamit ang Camera"
                      >
                        <Camera className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                      </Button>
                    </div>

                    {scanMessage && (
                      <p className={`text-xs font-semibold px-2 ${scanMessage.type === "success" ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}`}>
                        {scanMessage.text}
                      </p>
                    )}

                    {/* Or Dropdown Select Animal */}
                    <div className="pt-1">
                      <Label htmlFor="animalSelect" className="text-xs text-slate-500 dark:text-slate-400 block mb-1.5 font-medium">
                        O pumili mula sa listahan ng nakarehistrong hayop:
                      </Label>
                      <select
                        id="animalSelect"
                        name="animalSelect"
                        value={formData.animal_id}
                        onChange={(e) => {
                          const a = animals.find((item) => item.id.toString() === e.target.value)
                          if (a) {
                            setScannedAnimal(a)
                            setFormData((prev) => ({
                              ...prev,
                              animal_id: a.id.toString(),
                              date_given: getCurrentDateTimeLocal(),
                            }))
                          }
                        }}
                        className="flex h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      >
                        <option value="">-- Pumili ng Hayop --</option>
                        {animals.map((a) => (
                          <option key={a.id} value={a.id}>
                            Tag: {a.animal_code} {a.animal_name ? `(${a.animal_name})` : ""} - {a.species} ({a.breed || "Standard"}) • {a.weight}kg
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}
              </div>

              {/* STEP 2: MEDICINE SELECTION FROM STOCK INVENTORY */}
              <div className="rounded-2xl border border-indigo-500/20 bg-indigo-50/40 dark:border-indigo-500/20 dark:bg-indigo-950/15 p-4 sm:p-5 space-y-3.5 transition-all">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <span className="flex items-center justify-center h-6 w-6 rounded-full bg-indigo-500/15 text-indigo-700 dark:text-indigo-400 font-bold text-xs ring-1 ring-indigo-500/30">
                      2
                    </span>
                    <Label htmlFor="med_select" className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wide">
                      Select Medicine & Dosage (Pumili ng Gamot) *
                    </Label>
                  </div>
                  {selectedMed && (
                    <span
                      className={`text-xs font-bold px-2.5 py-1 rounded-full shadow-sm ${
                        selectedMed.quantity <= 0
                          ? "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300 border border-rose-300/40"
                          : selectedMed.quantity <= selectedMed.min_stock
                          ? "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300 border border-amber-300/40"
                          : "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300/40"
                      }`}
                    >
                      Available: {selectedMed.quantity} {selectedMed.unit}
                    </span>
                  )}
                </div>

                <div className="space-y-1.5">
                  <select
                    id="med_select"
                    name="med_select"
                    value={formData.medicine_id}
                    onChange={(e) => handleMedicineChange(e.target.value)}
                    className="flex h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium"
                  >
                    <option value="">-- Pumili mula sa Medicine Stock Inventory --</option>
                    {medicines.map((m) => {
                      const rule = parseDosageRule(m.notes, m.dosage_amount, m.dosage_weight, m.dosage_unit)
                      return (
                        <option key={m.id} value={m.id}>
                          [{m.category}] {m.item_name} {rule ? `(Dosis: ${rule.amount}${rule.unit} kada ${rule.weight}kg)` : ""} — In Stock: {m.quantity} {m.unit}
                        </option>
                      )
                    })}
                  </select>
                </div>

                {/* Weight-Based Dosage Recommendation Banner */}
                {(() => {
                  if (!activeDosageRule) {
                    return (
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() => setShowCustomRuleEditor(!showCustomRuleEditor)}
                          className="text-xs text-indigo-600 dark:text-indigo-400 font-semibold hover:underline flex items-center gap-1.5"
                        >
                          <Scale className="h-3.5 w-3.5" />
                          {showCustomRuleEditor ? "Itago ang Quick Dosage Calculator" : "+ Mag-set ng Dosis kada Kilo para sa gamot na ito (hal. 0.5 ml kada 10 kg)"}
                        </button>
                        {showCustomRuleEditor && (
                          <div className="mt-2 p-3 rounded-xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/50 dark:bg-indigo-950/20 space-y-2">
                            <span className="text-xs font-bold text-indigo-900 dark:text-indigo-300 block">
                              Patakaran sa Dosis (Dosage Rule):
                            </span>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs text-slate-600 dark:text-slate-300">Magbigay ng</span>
                              <Input
                                type="number"
                                step="0.01"
                                placeholder="0.5"
                                value={customDoseAmount}
                                onChange={(e) => setCustomDoseAmount(e.target.value)}
                                className="h-8 w-20 px-2 py-0 text-xs font-bold bg-white dark:bg-slate-900"
                              />
                              <select
                                value={customDoseUnit}
                                onChange={(e) => setCustomDoseUnit(e.target.value)}
                                className="h-8 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs px-2"
                              >
                                <option value="ml">ml</option>
                                <option value="dose">dose</option>
                                <option value="tablet">tablet</option>
                              </select>
                              <span className="text-xs text-slate-600 dark:text-slate-300">kada</span>
                              <Input
                                type="number"
                                step="1"
                                placeholder="10"
                                value={customDoseWeight}
                                onChange={(e) => setCustomDoseWeight(e.target.value)}
                                className="h-8 w-20 px-2 py-0 text-xs font-bold bg-white dark:bg-slate-900"
                              />
                              <span className="text-xs text-slate-600 dark:text-slate-300">kg ng hayop</span>
                            </div>
                          </div>
                        )}
                      </div>
                    )
                  }

                  const rule = activeDosageRule
                  const effectiveWeight = parseFloat(animalWeightInput) || scannedAnimal?.weight || 0
                  const hasWeight = effectiveWeight > 0
                  const rec = hasWeight ? calculateDoseFromWeight(effectiveWeight, rule) : null

                  return (
                    <div className="rounded-2xl border-2 border-indigo-400/50 bg-gradient-to-r from-indigo-500/10 via-emerald-500/10 to-teal-500/10 p-4 space-y-2 text-xs shadow-sm animate-in fade-in duration-150">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <span className="font-extrabold text-indigo-950 dark:text-indigo-200 text-xs sm:text-sm flex items-center gap-1.5">
                          <Scale className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                          Kalkulasyon ng Dosis ayon sa Timbang
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-100 text-indigo-800 dark:bg-indigo-900/60 dark:text-indigo-200 border border-indigo-300/40">
                          {rule.amount} {rule.unit} kada {rule.weight} kg
                        </span>
                      </div>

                      {hasWeight ? (
                        <div className="space-y-1.5 pt-1">
                          <div className="flex items-baseline gap-2 flex-wrap">
                            <span className="text-2xl sm:text-3xl font-black text-emerald-600 dark:text-emerald-400">
                              {rec?.formattedDose} {rec?.unit}
                            </span>
                            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                              ang dapat iturok para sa <strong>{effectiveWeight} kg</strong> na {scannedAnimal?.species || "hayop"}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-600 dark:text-slate-300">
                            💡 Formula: ({effectiveWeight} kg ÷ {rule.weight} kg) × {rule.amount} {rule.unit} = <strong className="text-emerald-600 dark:text-emerald-400">{rec?.formattedDose} {rec?.unit}</strong>. Awtomatiko itong nailagay sa <strong>Dose Amount</strong> sa ibaba.
                          </p>
                        </div>
                      ) : (
                        <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/40 text-amber-800 dark:text-amber-300 text-xs">
                          ⚠ <strong>Kailangan ng Timbang:</strong> Pakilagay ang timbang (kg) ng hayop sa Step 1 sa itaas upang awtomatikong lumabas ang eksaktong dosis para sa kanya.
                        </div>
                      )}
                    </div>
                  )
                })()}

                {/* Custom Medicine Name (if not in inventory or editing) */}
                {(!formData.medicine_id || editingRecord) && (
                  <div className="space-y-1.5 pt-1">
                    <Label htmlFor="custom_vaccine_name" className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                      {editingRecord ? "Pangalan ng Gamot / Treatment *" : "O mag-type ng pangalan ng gamot (kung wala sa imbentaryo):"}
                    </Label>
                    <Input
                      id="custom_vaccine_name"
                      name="custom_vaccine_name"
                      autoComplete="off"
                      placeholder="e.g. Rabies Vaccine, Vitamin B-Complex..."
                      value={formData.vaccine_name}
                      onChange={(e) => setFormData({ ...formData, vaccine_name: e.target.value })}
                      className="bg-white dark:bg-slate-900 text-sm h-10 rounded-xl"
                    />
                  </div>
                )}

                {/* Medicine Type Selector */}
                <div className="space-y-1.5 pt-1">
                  <Label htmlFor="admin_vaccine_type" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Type of Medicine (Uri ng Gamot) *
                  </Label>
                  <select
                    id="admin_vaccine_type"
                    name="admin_vaccine_type"
                    value={formData.vaccine_type}
                    onChange={(e) => setFormData({ ...formData, vaccine_type: e.target.value })}
                    className="flex h-10 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs sm:text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    {MEDICINE_TYPE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  {formData.vaccine_type === "Others" && (
                    <Input
                      id="admin_custom_vaccine_type"
                      name="admin_custom_vaccine_type"
                      autoComplete="off"
                      placeholder="Ilagay ang uri ng gamot (e.g. Electrolytes, Probiotics...)"
                      value={formData.custom_vaccine_type}
                      onChange={(e) => setFormData({ ...formData, custom_vaccine_type: e.target.value })}
                      className="mt-1.5 bg-white dark:bg-slate-900 h-10 rounded-xl text-sm"
                    />
                  )}
                </div>

                {/* Dose & Packaging / Unit (Cost removed - all costing handled in Finance) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="space-y-1.5">
                    <Label htmlFor="admin_dose" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Dose Amount (Dosis) *
                    </Label>
                    <Input
                      id="admin_dose"
                      name="admin_dose"
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      value={formData.dose}
                      onChange={(e) => handleDoseChange(e.target.value)}
                      className="bg-white dark:bg-slate-900 h-10 rounded-xl font-bold"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="admin_dose_unit" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Packaging / Unit
                    </Label>
                    <Input
                      id="admin_dose_unit"
                      name="admin_dose_unit"
                      placeholder="e.g. dose, ml, vial"
                      value={formData.dose_unit}
                      onChange={(e) => setFormData({ ...formData, dose_unit: e.target.value })}
                      className="bg-white dark:bg-slate-900 h-10 rounded-xl"
                    />
                  </div>
                </div>
              </div>

              {/* STEP 3: ADMINISTRATION TIMESTAMP (PETSA AT ORAS) */}
              <div className="rounded-2xl border border-amber-500/20 bg-amber-50/40 dark:border-amber-500/20 dark:bg-amber-950/15 p-4 sm:p-5 space-y-3.5 transition-all">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <span className="flex items-center justify-center h-6 w-6 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-400 font-bold text-xs ring-1 ring-amber-500/30">
                      3
                    </span>
                    <Label htmlFor="admin_date_given" className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wide">
                      Administration Time & Details (Petsa at Oras) *
                    </Label>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFormData((prev) => ({ ...prev, date_given: getCurrentDateTimeLocal() }))}
                    className="text-xs text-amber-700 dark:text-amber-400 hover:underline font-semibold flex items-center gap-1 transition-colors"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Gamitin ang Kasalukuyang Oras (Set to Now)
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <Label htmlFor="admin_date_given" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Petsa at Oras kung Kailan Binigay *
                    </Label>
                    <Input
                      id="admin_date_given"
                      name="admin_date_given"
                      type="datetime-local"
                      required
                      value={formData.date_given}
                      onChange={(e) => setFormData({ ...formData, date_given: e.target.value })}
                      className="bg-white dark:bg-slate-900 h-10 rounded-xl font-medium"
                    />
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Nakatala bilang: <strong className="text-slate-700 dark:text-slate-200">{formatTimestamp(formData.date_given).full}</strong>
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="admin_next_due_date" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Susunod na Bakuna / Booster (Next Due Date)
                    </Label>
                    <Input
                      id="admin_next_due_date"
                      name="admin_next_due_date"
                      type="date"
                      value={formData.next_due_date}
                      onChange={(e) => setFormData({ ...formData, next_due_date: e.target.value })}
                      className="bg-white dark:bg-slate-900 h-10 rounded-xl"
                    />
                  </div>
                </div>

                {/* Notes */}
                <div className="space-y-1.5 pt-1">
                  <Label htmlFor="admin_notes" className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Mga Tala / Obserbasyon (Notes & Symptoms)
                  </Label>
                  <textarea
                    id="admin_notes"
                    name="admin_notes"
                    rows={2}
                    placeholder="e.g. Injected intramuscularly for cough; normal body temperature; follow up in 3 days."
                    value={formData.notes}
                    onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 bg-white p-3 text-xs sm:text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setShowAddModal(false)
                    setEditingRecord(null)
                  }}
                  disabled={submitting}
                  className="rounded-xl px-5 h-11 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={submitting || !formData.animal_id}
                  className="rounded-xl px-6 h-11 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold shadow-lg shadow-emerald-950/20 transition-all"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" /> {editingRecord ? "Updating Record..." : "Recording Treatment..."}
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="mr-2 h-4 w-4" /> {editingRecord ? "Update Medical Record" : "Save & Deduct Medicine Stock"}
                    </>
                  )}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Camera Modal */}
      {isCameraOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="relative w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 overflow-hidden shadow-2xl animate-in fade-in zoom-in duration-200">
            <div className="flex items-center justify-between p-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2 text-sm sm:text-base">
                  <Camera className="h-5 w-5 text-indigo-500" />
                  Scan Animal Ear Tag (QR / Barcode)
                </h3>
                <div className="flex items-center gap-1.5 text-[11px] text-emerald-600 dark:text-emerald-400 font-medium mt-0.5">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                  </span>
                  High-Speed 25 FPS Motion Tracking Active
                </div>
              </div>
              <div className="flex items-center gap-2">
                {torchSupported && (
                  <button
                    type="button"
                    onClick={toggleTorch}
                    className={`p-2 rounded-lg border transition-colors ${
                      isTorchOn
                        ? "bg-amber-500/20 border-amber-500 text-amber-400"
                        : "border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                    }`}
                    title={isTorchOn ? "Turn off Flashlight" : "Turn on Flashlight"}
                  >
                    <Zap className={`h-4 w-4 ${isTorchOn ? "fill-amber-400" : ""}`} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsCameraOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>
            <div className="p-4 bg-black">
              <div id="reader-camera" className="w-full rounded-xl overflow-hidden bg-black text-white"></div>
            </div>
            <div className="p-3 bg-slate-50 dark:bg-slate-950 text-center text-xs text-slate-500 dark:text-slate-400">
              Mabilis na pag-scan kahit malikot ang hayop. Tutok lang sa ear tag (QR / Barcode) para awtomatikong lumabas ang record ng hayop.
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
