import { useState, useEffect, useMemo } from "react"
import api from "@/services/api"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Heart,
  Plus,
  X,
  Search,
  Calendar,
  Baby,
  CheckCircle2,
  Clock,
  Trash2,
  Dna,
  Sparkles,
  Filter,
} from "lucide-react"
import { calculateAge, getStatusBadgeClass } from "@/lib/livestockUtils"

export interface Livestock {
  id: number
  animal_code: string
  rfid_number?: string
  barcode_number?: string
  animal_name?: string
  species: string
  breed: string
  gender?: string
  birth_date?: string
  weight?: number
  health_status?: string
  breeding_status?: string
  image_url?: string
}

export interface BreedingRecord {
  id: number
  female_animal_id: number
  male_animal_id?: number | null
  female?: Livestock
  male?: Livestock
  breeding_date: string
  pregnancy_status: "Pending" | "Confirmed" | "Delivered" | "Failed" | string
  expected_birth_date?: string | null
  actual_birth_date?: string | null
  notes?: string
  created_at: string
}

// Gestation days by species
function getGestationDays(species?: string): number {
  switch (species?.toLowerCase()) {
    case "goat":
    case "kambing":
      return 150 // ~5 months
    case "sheep":
    case "tupa":
      return 147
    case "cattle":
    case "cow":
    case "baka":
      return 283 // ~9 months
    case "carabao":
    case "kalabaw":
    case "water buffalo":
      return 310 // ~10.5 months
    case "swine":
    case "pig":
    case "baboy":
      return 114 // 3 mos, 3 wks, 3 days
    case "horse":
    case "kabayo":
      return 336
    default:
      return 150
  }
}

function calculateDueDate(breedingDateStr: string, species?: string): string {
  if (!breedingDateStr) return ""
  const date = new Date(breedingDateStr)
  if (isNaN(date.getTime())) return ""
  const days = getGestationDays(species)
  date.setDate(date.getDate() + days)
  return date.toISOString().split("T")[0]
}

function getCountdownBadge(dueDateStr?: string | null, status?: string) {
  if (status === "Delivered") {
    return {
      text: "Nanganak Na (Delivered)",
      className: "bg-purple-100 text-purple-800 border-purple-200 dark:bg-purple-500/20 dark:text-purple-300",
    }
  }
  if (status === "Failed") {
    return {
      text: "Hindi Nabuntis",
      className: "bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-500/20 dark:text-rose-300",
    }
  }
  if (!dueDateStr) {
    return {
      text: "No Due Date",
      className: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300",
    }
  }

  const due = new Date(dueDateStr)
  if (isNaN(due.getTime())) {
    return {
      text: "Invalid Date",
      className: "bg-slate-100 text-slate-700",
    }
  }

  const today = new Date()
  today.setHours(0, 0, 0, 0)
  due.setHours(0, 0, 0, 0)
  const diffDays = Math.round((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24))

  if (diffDays < 0) {
    return {
      text: `${Math.abs(diffDays)}d overdue`,
      className: "bg-rose-100 text-rose-800 border-rose-300 font-semibold dark:bg-rose-500/20 dark:text-rose-300",
    }
  }
  if (diffDays === 0) {
    return {
      text: "Due Today! 🎉",
      className: "bg-purple-100 text-purple-800 border-purple-300 font-bold animate-pulse dark:bg-purple-500/20 dark:text-purple-300",
    }
  }
  if (diffDays <= 7) {
    return {
      text: `In ${diffDays} day${diffDays > 1 ? "s" : ""}!`,
      className: "bg-amber-100 text-amber-800 border-amber-300 font-semibold dark:bg-amber-500/20 dark:text-amber-300",
    }
  }
  return {
    text: `In ${diffDays} days`,
    className: "bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-500/20 dark:text-emerald-300",
  }
}

export default function Breeding() {
  const [records, setRecords] = useState<BreedingRecord[]>(() => {
    try {
      const cached = sessionStorage.getItem("agritrack_breeding_records")
      return cached ? JSON.parse(cached) : []
    } catch {
      return []
    }
  })
  const [animals, setAnimals] = useState<Livestock[]>(() => {
    try {
      const cached = sessionStorage.getItem("agritrack_livestock_cache")
      return cached ? JSON.parse(cached) : []
    } catch {
      return []
    }
  })
  const [loading, setLoading] = useState<boolean>(() => {
    try {
      return !sessionStorage.getItem("agritrack_breeding_records")
    } catch {
      return true
    }
  })
  const [showAddModal, setShowAddModal] = useState(false)
  const [statusFilter, setStatusFilter] = useState("all")
  const [searchTerm, setSearchTerm] = useState("")

  // Form state
  const [selectedFemaleId, setSelectedFemaleId] = useState<string>("")
  const [femaleSearchQuery, setFemaleSearchQuery] = useState("")
  const [breedingType, setBreedingType] = useState<"natural" | "ai">("natural")
  const [selectedMaleId, setSelectedMaleId] = useState<string>("")
  const [maleSearchQuery, setMaleSearchQuery] = useState("")
  const [externalSireInfo, setExternalSireInfo] = useState({
    sire_code: "",
    sire_breed: "",
    technician: "",
  })
  const [breedingDate, setBreedingDate] = useState<string>(new Date().toISOString().split("T")[0])
  const [expectedBirthDate, setExpectedBirthDate] = useState<string>("")
  const [pregnancyStatus, setPregnancyStatus] = useState<string>("Pending")
  const [notes, setNotes] = useState<string>("")
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Fetch records and livestock
  const fetchData = async () => {
    try {
      const [breedRes, animRes] = await Promise.all([
        api.get("/breeding/"),
        api.get("/livestock/"),
      ])
      if (Array.isArray(breedRes.data)) {
        setRecords(breedRes.data)
        try {
          sessionStorage.setItem("agritrack_breeding_records", JSON.stringify(breedRes.data))
        } catch {}
      }
      if (Array.isArray(animRes.data)) {
        setAnimals(animRes.data)
        try {
          sessionStorage.setItem("agritrack_livestock_cache", JSON.stringify(animRes.data))
        } catch {}
      }
    } catch (error) {
      console.error("Failed to fetch breeding data", error)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchData()
  }, [])

  // Females: gender === "Female" or without gender (to allow flexibility)
  const femaleOptions = useMemo(() => {
    return animals.filter((a) => a.gender !== "Male")
  }, [animals])

  // Males: gender === "Male" or Barako status or all non-females
  const maleOptions = useMemo(() => {
    return animals.filter((a) => a.gender === "Male" || a.breeding_status?.toLowerCase().includes("barako") || a.gender !== "Female")
  }, [animals])

  // Selected Female object
  const selectedFemale = useMemo(() => {
    return animals.find((a) => a.id.toString() === selectedFemaleId)
  }, [animals, selectedFemaleId])

  // Selected Male object
  const selectedMale = useMemo(() => {
    return animals.find((a) => a.id.toString() === selectedMaleId)
  }, [animals, selectedMaleId])

  // Auto calculate Expected Due Date whenever Female or Breeding Date changes
  useEffect(() => {
    if (breedingDate) {
      const calculated = calculateDueDate(breedingDate, selectedFemale?.species)
      setExpectedBirthDate(calculated)
    }
  }, [breedingDate, selectedFemale?.species])

  // Quick tag search handler for Female
  const handleQuickFemaleLookup = (query: string) => {
    setFemaleSearchQuery(query)
    const q = query.trim().toLowerCase()
    if (!q) return
    const match = femaleOptions.find(
      (a) =>
        a.animal_code?.toLowerCase() === q ||
        a.rfid_number?.toLowerCase() === q ||
        a.id.toString() === q
    )
    if (match) {
      setSelectedFemaleId(match.id.toString())
    }
  }

  // Quick tag search handler for Male
  const handleQuickMaleLookup = (query: string) => {
    setMaleSearchQuery(query)
    const q = query.trim().toLowerCase()
    if (!q) return
    const match = maleOptions.find(
      (a) =>
        a.animal_code?.toLowerCase() === q ||
        a.rfid_number?.toLowerCase() === q ||
        a.id.toString() === q
    )
    if (match) {
      setSelectedMaleId(match.id.toString())
    }
  }

  // Handle Add Submit
  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedFemaleId) {
      alert("Please select a Female Animal (Inahin / Dam).")
      return
    }

    try {
      setIsSubmitting(true)
      let compiledNotes = notes.trim()
      if (breedingType === "ai" && (externalSireInfo.sire_code || externalSireInfo.sire_breed || externalSireInfo.technician)) {
        const aiDetails = `[AI / External Sire] Code: ${externalSireInfo.sire_code || "N/A"} | Breed: ${externalSireInfo.sire_breed || "N/A"} | Inseminator: ${externalSireInfo.technician || "N/A"}`
        compiledNotes = compiledNotes ? `${aiDetails} — ${compiledNotes}` : aiDetails
      }

      const payload = {
        female_animal_id: parseInt(selectedFemaleId),
        male_animal_id: breedingType === "natural" && selectedMaleId ? parseInt(selectedMaleId) : null,
        breeding_date: new Date(breedingDate).toISOString(),
        expected_birth_date: expectedBirthDate ? new Date(expectedBirthDate).toISOString() : null,
        pregnancy_status: pregnancyStatus,
        notes: compiledNotes,
      }

      await api.post("/breeding/", payload)
      setShowAddModal(false)
      resetForm()
      await fetchData()
    } catch (error) {
      console.error("Failed to add breeding record", error)
      alert("Error saving breeding record. Please verify the animal selections.")
    } finally {
      setIsSubmitting(false)
    }
  }

  const resetForm = () => {
    setSelectedFemaleId("")
    setSelectedMaleId("")
    setFemaleSearchQuery("")
    setMaleSearchQuery("")
    setExternalSireInfo({ sire_code: "", sire_breed: "", technician: "" })
    setBreedingDate(new Date().toISOString().split("T")[0])
    setExpectedBirthDate("")
    setPregnancyStatus("Pending")
    setNotes("")
  }

  // Update Status
  const handleUpdateStatus = async (record: BreedingRecord, newStatus: string) => {
    try {
      if (record.id > 0) {
        const payload = {
          ...record,
          pregnancy_status: newStatus,
          actual_birth_date: newStatus === "Delivered" ? new Date().toISOString() : record.actual_birth_date,
        }
        await api.put(`/breeding/${record.id}`, payload)
      } else {
        const bDate = record.breeding_date || new Date().toISOString()
        const dueDate = record.expected_birth_date || calculateDueDate(bDate, record.female?.species)
        await api.post("/breeding/", {
          female_animal_id: record.female_animal_id,
          breeding_date: bDate,
          expected_birth_date: dueDate,
          pregnancy_status: newStatus,
          actual_birth_date: newStatus === "Delivered" ? new Date().toISOString() : null,
          notes: record.notes || "Naitalang Buntis mula sa Livestock list",
        })
      }

      // If Delivered, update animal's status in livestock table to Nagpapasuso
      if (newStatus === "Delivered" && record.female) {
        await api.put(`/livestock/${record.female_animal_id}`, {
          ...record.female,
          health_status: "Nagpapasuso",
          breeding_status: "Nagpapasuso",
        })
      } else if (newStatus === "Failed" && record.female) {
        await api.put(`/livestock/${record.female_animal_id}`, {
          ...record.female,
          health_status: "Healthy",
          breeding_status: "Open",
        })
      }

      await fetchData()
    } catch (error) {
      console.error("Failed to update status", error)
      alert("Error updating breeding status.")
    }
  }

  // Delete Record
  const handleDeleteRecord = async (id: number) => {
    if (!confirm("Are you sure you want to delete this breeding record?")) return
    try {
      if (id > 0) {
        await api.delete(`/breeding/${id}`)
      }
      await fetchData()
    } catch (error) {
      console.error("Failed to delete record", error)
      alert("Error deleting record.")
    }
  }

  // Quick mark pregnant animal delivered
  const handleQuickMarkDelivered = async (femaleAnimal: Livestock) => {
    if (!confirm(`Kumpirmahin na nanganak na si ${femaleAnimal.animal_code || 'hayop'}? Ang kanyang status ay magiging "Nagpapasuso" (Lactating).`)) return
    try {
      const rec = records.find(
        (r) =>
          r.female_animal_id === femaleAnimal.id &&
          !r.actual_birth_date &&
          (r.pregnancy_status?.toLowerCase() === "confirmed" || r.pregnancy_status?.toLowerCase() === "pending")
      )
      if (rec && rec.id > 0) {
        await api.put(`/breeding/${rec.id}`, {
          ...rec,
          pregnancy_status: "Delivered",
          actual_birth_date: new Date().toISOString(),
        })
      } else {
        const gestDays = getGestationDays(femaleAnimal.species)
        const bDate = new Date(Date.now() - gestDays * 24 * 60 * 60 * 1000)
        await api.post("/breeding/", {
          female_animal_id: femaleAnimal.id,
          breeding_date: bDate.toISOString(),
          actual_birth_date: new Date().toISOString(),
          pregnancy_status: "Delivered",
          notes: "Nanganak na (Marked delivered)",
        })
      }
      await api.put(`/livestock/${femaleAnimal.id}`, {
        ...femaleAnimal,
        health_status: "Nagpapasuso",
        breeding_status: "Nagpapasuso",
      })
      await fetchData()
    } catch (err) {
      console.error("Failed to mark delivered", err)
      alert("Hindi naitala ang panganganak. Pakisubukang muli.")
    }
  }

  // List of pregnant animals from the livestock database
  const pregnantAnimals = useMemo(() => {
    return animals.filter((a) => {
      const h = (a.health_status || "").toLowerCase()
      const b = (a.breeding_status || "").toLowerCase()
      return (
        (h.includes("pregnant") || h.includes("buntis") || b.includes("pregnant") || b.includes("buntis")) &&
        h !== "sold" &&
        h !== "deceased" &&
        h !== "dead"
      )
    })
  }, [animals])

  // Combined records: real breeding records + any pregnant animals not yet logged
  const allRecords = useMemo(() => {
    const list = [...records]
    const activeFemaleIds = new Set(
      records
        .filter((r) => !r.actual_birth_date && (r.pregnancy_status === "Confirmed" || r.pregnancy_status === "Pending"))
        .map((r) => r.female_animal_id)
    )

    pregnantAnimals.forEach((a) => {
      if (!activeFemaleIds.has(a.id)) {
        const gestDays = getGestationDays(a.species)
        const bDate = new Date()
        bDate.setDate(bDate.getDate() - 30)
        const dueDate = new Date(bDate)
        dueDate.setDate(dueDate.getDate() + gestDays)

        list.unshift({
          id: -a.id, // temporary negative id
          female_animal_id: a.id,
          female: a,
          breeding_date: bDate.toISOString(),
          expected_birth_date: dueDate.toISOString(),
          pregnancy_status: "Confirmed",
          notes: "Nakatala bilang Pregnant mula sa Livestock list",
          created_at: new Date().toISOString(),
        })
      }
    })
    return list
  }, [records, pregnantAnimals])

  // Filtered records
  const filteredRecords = useMemo(() => {
    return allRecords.filter((r) => {
      const matchesStatus =
        statusFilter === "all" ||
        r.pregnancy_status?.toLowerCase() === statusFilter.toLowerCase()

      const femaleCode = r.female?.animal_code?.toLowerCase() || ""
      const maleCode = r.male?.animal_code?.toLowerCase() || ""
      const notesText = r.notes?.toLowerCase() || ""
      const species = r.female?.species?.toLowerCase() || ""
      const q = searchTerm.toLowerCase().trim()

      const matchesSearch =
        !q ||
        femaleCode.includes(q) ||
        maleCode.includes(q) ||
        notesText.includes(q) ||
        species.includes(q)

      return matchesStatus && matchesSearch
    })
  }, [allRecords, statusFilter, searchTerm])

  // Summary Metrics
  const metrics = useMemo(() => {
    const pregnantAnimalIds = new Set<number>()
    records.forEach((r) => {
      const st = r.pregnancy_status?.toLowerCase() || ""
      if (st === "confirmed" || st === "pregnant") {
        pregnantAnimalIds.add(r.female_animal_id)
      }
    })
    pregnantAnimals.forEach((a) => {
      pregnantAnimalIds.add(a.id)
    })

    const confirmed = pregnantAnimalIds.size
    const pending = records.filter((r) => r.pregnancy_status?.toLowerCase() === "pending").length
    const delivered = records.filter((r) => r.pregnancy_status?.toLowerCase() === "delivered").length
    const total = Math.max(records.length, confirmed)
    return { total, confirmed, pending, delivered }
  }, [records, pregnantAnimals])

  return (
    <div className="space-y-6 min-w-0">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Heart className="h-7 w-7 text-pink-500 fill-pink-500" />
            Breeding & Pregnancy Management
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Complete records for Female (Dam / Inahin) and Male (Sire / Barako) with automatic gestation countdown.
          </p>
        </div>
        <Button
          onClick={() => {
            resetForm()
            setShowAddModal(true)
          }}
          className="bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-950/20"
        >
          <Plus className="mr-2 h-4 w-4" /> Log New Breeding
        </Button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 shadow-sm">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Cycles</p>
              <h3 className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{metrics.total}</h3>
            </div>
            <div className="h-10 w-10 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300">
              <Dna className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border border-emerald-200 dark:border-emerald-800/40 bg-white/90 dark:bg-slate-900/90 shadow-sm">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">Confirmed Pregnant</p>
              <h3 className="text-2xl font-bold text-emerald-700 dark:text-emerald-300 mt-1">{metrics.confirmed}</h3>
            </div>
            <div className="h-10 w-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
              <Baby className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border border-amber-200 dark:border-amber-800/40 bg-white/90 dark:bg-slate-900/90 shadow-sm">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-amber-600 dark:text-amber-400">Pending Check</p>
              <h3 className="text-2xl font-bold text-amber-700 dark:text-amber-300 mt-1">{metrics.pending}</h3>
            </div>
            <div className="h-10 w-10 rounded-xl bg-amber-50 dark:bg-amber-500/10 flex items-center justify-center text-amber-600 dark:text-amber-400">
              <Clock className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border border-purple-200 dark:border-purple-800/40 bg-white/90 dark:bg-slate-900/90 shadow-sm">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-purple-600 dark:text-purple-400">Delivered</p>
              <h3 className="text-2xl font-bold text-purple-700 dark:text-purple-300 mt-1">{metrics.delivered}</h3>
            </div>
            <div className="h-10 w-10 rounded-xl bg-purple-50 dark:bg-purple-500/10 flex items-center justify-center text-purple-600 dark:text-purple-400">
              <CheckCircle2 className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Active Pregnant Livestock Showcase */}
      {pregnantAnimals.length > 0 && (
        <Card className="border border-purple-300 dark:border-purple-800/60 bg-gradient-to-r from-purple-500/10 via-pink-500/5 to-transparent dark:from-purple-950/30 dark:via-pink-950/20 dark:to-transparent shadow-sm">
          <CardContent className="p-4 sm:p-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-xl bg-purple-100 dark:bg-purple-900/50 flex items-center justify-center text-purple-600 dark:text-purple-300 shadow-sm">
                  <Baby className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base sm:text-lg text-slate-900 dark:text-white flex items-center gap-2">
                    Kasalukuyang Buntis na mga Hayop
                    <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-purple-600 text-white shadow-sm">
                      {pregnantAnimals.length} buntis
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Bantayan ang nutrisyon, kalusugan, at takdang araw ng panganganak.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {pregnantAnimals.map((animal) => {
                const activeRec = records.find(
                  (r) =>
                    r.female_animal_id === animal.id &&
                    !r.actual_birth_date &&
                    (r.pregnancy_status?.toLowerCase() === "confirmed" || r.pregnancy_status?.toLowerCase() === "pending")
                )
                const gestDays = getGestationDays(animal.species)
                const dueDate = activeRec?.expected_birth_date
                  ? activeRec.expected_birth_date
                  : (() => {
                      const d = new Date()
                      d.setDate(d.getDate() - 30 + gestDays)
                      return d.toISOString()
                    })()
                const badge = getCountdownBadge(dueDate, "Confirmed")

                return (
                  <div
                    key={animal.id}
                    className="p-3.5 rounded-xl border border-purple-200/80 dark:border-purple-900/50 bg-white/90 dark:bg-slate-900/90 shadow-sm flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <div className="flex items-center gap-2.5">
                          {animal.image_url ? (
                            <img
                              src={animal.image_url}
                              alt={animal.animal_code}
                              className="h-11 w-11 rounded-lg object-cover border border-purple-200 dark:border-purple-800 shrink-0"
                            />
                          ) : (
                            <div className="h-11 w-11 rounded-lg bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300 flex items-center justify-center font-bold text-xs shrink-0">
                              ♀ {animal.animal_code?.slice(-3) || "F"}
                            </div>
                          )}
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span className="font-extrabold text-slate-900 dark:text-white">Tag: {animal.animal_code}</span>
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-purple-100 text-purple-800 dark:bg-purple-900/50 dark:text-purple-200">
                                Buntis
                              </span>
                            </div>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {animal.species} • {animal.breed || "Standard"}
                            </p>
                            {animal.weight ? (
                              <p className="text-[11px] text-slate-400">
                                Timbang: {animal.weight} kg
                              </p>
                            ) : null}
                          </div>
                        </div>
                      </div>

                      <div className="mt-2 text-xs space-y-1.5 bg-purple-50/60 dark:bg-purple-950/30 p-2.5 rounded-lg border border-purple-100 dark:border-purple-900/30">
                        <div className="flex justify-between text-slate-600 dark:text-slate-300">
                          <span>Gestation Period:</span>
                          <span className="font-semibold">~{gestDays} araw ({animal.species})</span>
                        </div>
                        <div className="flex justify-between items-center text-slate-600 dark:text-slate-300">
                          <span>Inaasahang manganak:</span>
                          <span className={`px-2 py-0.5 rounded text-[11px] font-bold border ${badge.className}`}>
                            {badge.text}
                          </span>
                        </div>
                        {dueDate && (
                          <div className="flex justify-between text-[11px] text-slate-400">
                            <span>Petsa:</span>
                            <span>{new Date(dueDate).toLocaleDateString()}</span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          resetForm()
                          setSelectedFemaleId(animal.id.toString())
                          setFemaleSearchQuery(animal.animal_code)
                          setPregnancyStatus("Confirmed")
                          setShowAddModal(true)
                        }}
                        className="text-xs h-7 px-2.5 border-purple-200 hover:bg-purple-50 text-purple-700 dark:border-purple-800 dark:text-purple-300 dark:hover:bg-purple-950/50"
                      >
                        {activeRec ? "I-edit detalye" : "+ Detalyadong Palahi"}
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => handleQuickMarkDelivered(animal)}
                        className="text-xs h-7 px-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold shadow-sm"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Nanganak Na
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>
          </CardContent>
        </Card>
      )}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-800">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input
            placeholder="Search by Female or Male code, breed, species..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-9 bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800"
          />
        </div>
        <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
          <Filter className="h-4 w-4 text-slate-400 shrink-0 ml-1" />
          {(["all", "confirmed", "pending", "delivered", "failed"] as const).map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors shrink-0 ${
                statusFilter === st
                  ? "bg-slate-900 text-white dark:bg-emerald-600 dark:text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Records Table / List */}
      <Card className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-md">
        <CardContent className="p-0">
          {loading ? (
            <div className="p-12 text-center text-slate-500">Loading breeding records...</div>
          ) : filteredRecords.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <div className="mx-auto h-16 w-16 rounded-full bg-pink-50 dark:bg-pink-500/10 flex items-center justify-center text-pink-500">
                <Heart className="h-8 w-8" />
              </div>
              <h3 className="text-lg font-bold text-slate-800 dark:text-slate-200">No breeding records found</h3>
              <p className="text-sm text-slate-500 max-w-md mx-auto">
                {records.length === 0
                  ? "Start logging your female and male animal breedings to monitor pregnancy, expected birth dates, and offspring genetics."
                  : "No records matched your current filter criteria."}
              </p>
              {records.length === 0 && (
                <Button
                  onClick={() => setShowAddModal(true)}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white mt-2"
                >
                  <Plus className="mr-2 h-4 w-4" /> Log First Breeding
                </Button>
              )}
            </div>
          ) : (
            <>
              {/* Mobile / Small Screen Card View */}
              <div className="divide-y divide-slate-200 dark:divide-slate-800 md:hidden">
                {filteredRecords.map((rec) => {
                  const badge = getCountdownBadge(rec.expected_birth_date, rec.pregnancy_status)
                  const femaleAnimal = rec.female
                  const maleAnimal = rec.male
                  return (
                    <div key={rec.id} className="p-4 space-y-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="h-11 w-11 rounded-full overflow-hidden bg-pink-100 dark:bg-pink-950/40 border border-pink-200 dark:border-pink-800 flex items-center justify-center shrink-0">
                            {femaleAnimal?.image_url ? (
                              <img src={femaleAnimal.image_url} alt={femaleAnimal.animal_code} className="h-full w-full object-cover" />
                            ) : (
                              <span className="text-xs font-bold text-pink-600 dark:text-pink-400">
                                ♀ {femaleAnimal?.animal_code?.slice(-3) || "F"}
                              </span>
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5 flex-wrap">
                              <span>Tag: {femaleAnimal?.animal_code || `ID #${rec.female_animal_id}`}</span>
                              <span className="text-[10px] font-semibold text-pink-600 dark:text-pink-400 bg-pink-50 dark:bg-pink-900/30 px-1.5 py-0.5 rounded">
                                Female
                              </span>
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              {femaleAnimal ? `${femaleAnimal.species} • ${femaleAnimal.breed || "Standard"}` : "Female animal"}
                            </div>
                          </div>
                        </div>

                        <button
                          onClick={() => handleDeleteRecord(rec.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg shrink-0"
                          title="Delete Record"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 dark:bg-slate-800/60 p-2.5 rounded-xl">
                        <div>
                          <span className="text-[10px] uppercase text-slate-400 block font-semibold">Sire / Barako</span>
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {maleAnimal ? `Tag: ${maleAnimal.animal_code}` : "AI / External Sire"}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase text-slate-400 block font-semibold">Breeding Date</span>
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {new Date(rec.breeding_date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                          </span>
                        </div>
                        <div className="col-span-2 flex items-center justify-between pt-1 border-t border-slate-200/70 dark:border-slate-700/60">
                          <span className="text-slate-500 dark:text-slate-400">
                            Due: <strong className="text-slate-800 dark:text-slate-100">
                              {rec.expected_birth_date
                                ? new Date(rec.expected_birth_date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
                                : "—"}
                            </strong>
                          </span>
                          <span className={`px-2 py-0.5 text-[11px] rounded-full border ${badge.className}`}>
                            {badge.text}
                          </span>
                        </div>
                      </div>

                      {rec.notes && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 italic line-clamp-2">{rec.notes}</p>
                      )}

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span
                          className={`inline-block px-2.5 py-0.5 text-xs font-semibold rounded-full border ${
                            rec.pregnancy_status === "Confirmed"
                              ? "bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-500/20 dark:text-emerald-300"
                              : rec.pregnancy_status === "Delivered"
                              ? "bg-purple-100 text-purple-800 border-purple-300 dark:bg-purple-500/20 dark:text-purple-300"
                              : rec.pregnancy_status === "Failed"
                              ? "bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-500/20 dark:text-rose-300"
                              : "bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-500/20 dark:text-amber-300"
                          }`}
                        >
                          {rec.pregnancy_status}
                        </span>
                        {rec.pregnancy_status === "Pending" && (
                          <button
                            onClick={() => handleUpdateStatus(rec, "Confirmed")}
                            className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 underline"
                          >
                            Confirm Pregnancy
                          </button>
                        )}
                        {rec.pregnancy_status === "Confirmed" && (
                          <button
                            onClick={() => handleUpdateStatus(rec, "Delivered")}
                            className="text-xs font-semibold text-purple-600 dark:text-purple-400 underline"
                          >
                            Mark as Delivered
                          </button>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>

              {/* Desktop Spacious 6-Column Table (100% visible without clipping) */}
              <div className="hidden md:block w-full overflow-x-auto">
                <table className="w-full text-left text-sm border-collapse">
                  <thead className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-xs uppercase text-slate-600 dark:text-slate-300">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Female (Dam / Inahin)</th>
                      <th className="px-4 py-3 font-semibold">Male (Sire / Barako)</th>
                      <th className="px-4 py-3 font-semibold">Breeding &amp; Due Date</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 font-semibold">Notes</th>
                      <th className="px-4 py-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredRecords.map((rec) => {
                      const badge = getCountdownBadge(rec.expected_birth_date, rec.pregnancy_status)
                      const femaleAnimal = rec.female
                      const maleAnimal = rec.male

                      return (
                        <tr
                          key={rec.id}
                          className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors"
                        >
                          {/* Female Details */}
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-3">
                              <div className="h-10 w-10 rounded-full overflow-hidden bg-pink-100 dark:bg-pink-950/40 border border-pink-200 dark:border-pink-800 flex items-center justify-center shrink-0">
                                {femaleAnimal?.image_url ? (
                                  <img
                                    src={femaleAnimal.image_url}
                                    alt={femaleAnimal.animal_code}
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <span className="text-xs font-bold text-pink-600 dark:text-pink-400">
                                    ♀ {femaleAnimal?.animal_code?.slice(-3) || "F"}
                                  </span>
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5 flex-wrap">
                                  Tag: {femaleAnimal?.animal_code || `ID #${rec.female_animal_id}`}
                                  <span className="text-[10px] font-semibold text-pink-600 dark:text-pink-400 bg-pink-50 dark:bg-pink-900/30 px-1.5 py-0.5 rounded">
                                    Female
                                  </span>
                                </div>
                                <div className="text-xs text-slate-500 dark:text-slate-400">
                                  {femaleAnimal ? `${femaleAnimal.species} • ${femaleAnimal.breed || "Standard"}` : "Female animal"}
                                </div>
                                {femaleAnimal?.birth_date && (
                                  <div className="text-[11px] text-slate-400">
                                    Age: {calculateAge(femaleAnimal.birth_date)}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>

                          {/* Male Details */}
                          <td className="px-4 py-3.5">
                            {maleAnimal ? (
                              <div className="flex items-center gap-3">
                                <div className="h-10 w-10 rounded-full overflow-hidden bg-blue-100 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 flex items-center justify-center shrink-0">
                                  {maleAnimal.image_url ? (
                                    <img
                                      src={maleAnimal.image_url}
                                      alt={maleAnimal.animal_code}
                                      className="h-full w-full object-cover"
                                    />
                                  ) : (
                                    <span className="text-xs font-bold text-blue-600 dark:text-blue-400">
                                      ♂ {maleAnimal.animal_code.slice(-3)}
                                    </span>
                                  )}
                                </div>
                                <div>
                                  <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                                    Tag: {maleAnimal.animal_code}
                                    <span className="text-[10px] font-semibold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/30 px-1.5 py-0.5 rounded">
                                      Sire
                                    </span>
                                  </div>
                                  <div className="text-xs text-slate-500 dark:text-slate-400">
                                    {maleAnimal.species} • {maleAnimal.breed || "Barako"}
                                  </div>
                                </div>
                              </div>
                            ) : (
                              <div className="text-xs">
                                <span className="font-semibold text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/50 px-2 py-0.5 rounded border border-purple-200 dark:border-purple-800 inline-block mb-1">
                                  AI / External Sire
                                </span>
                                <div className="text-slate-500 dark:text-slate-400 truncate max-w-[180px]">
                                  {rec.notes?.includes("[AI") ? rec.notes.split("—")[0] : "External / Auto-synced"}
                                </div>
                              </div>
                            )}
                          </td>

                          {/* Breeding Date & Expected Due Date stacked cleanly */}
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                              <Calendar className="h-3 w-3 text-slate-400" />
                              Bred: {new Date(rec.breeding_date).toLocaleDateString("en-US", {
                                month: "short",
                                day: "numeric",
                                year: "numeric",
                              })}
                            </div>
                            {rec.expected_birth_date ? (
                              <div className="mt-1 flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                                  Due: {new Date(rec.expected_birth_date).toLocaleDateString("en-US", {
                                    month: "short",
                                    day: "numeric",
                                    year: "numeric",
                                  })}
                                </span>
                                <span
                                  className={`inline-block px-2 py-0.5 text-[10px] rounded-full border ${badge.className}`}
                                >
                                  {badge.text}
                                </span>
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400">Due: —</span>
                            )}
                          </td>

                          {/* Status */}
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <div className="space-y-1">
                              <span
                                className={`inline-block px-2.5 py-0.5 text-xs font-semibold rounded-full border ${
                                  rec.pregnancy_status === "Confirmed"
                                    ? "bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-500/20 dark:text-emerald-300"
                                    : rec.pregnancy_status === "Delivered"
                                    ? "bg-purple-100 text-purple-800 border-purple-300 dark:bg-purple-500/20 dark:text-purple-300"
                                    : rec.pregnancy_status === "Failed"
                                    ? "bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-500/20 dark:text-rose-300"
                                    : "bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-500/20 dark:text-amber-300"
                                }`}
                              >
                                {rec.pregnancy_status}
                              </span>

                              {rec.pregnancy_status === "Pending" && (
                                <div>
                                  <button
                                    onClick={() => handleUpdateStatus(rec, "Confirmed")}
                                    className="text-[11px] text-emerald-600 hover:text-emerald-700 dark:text-emerald-400 underline font-medium block"
                                  >
                                    Confirm Pregnancy
                                  </button>
                                </div>
                              )}
                              {rec.pregnancy_status === "Confirmed" && (
                                <div>
                                  <button
                                    onClick={() => handleUpdateStatus(rec, "Delivered")}
                                    className="text-[11px] text-purple-600 hover:text-purple-700 dark:text-purple-400 underline font-medium block"
                                  >
                                    Mark as Delivered
                                  </button>
                                </div>
                              )}
                            </div>
                          </td>

                          {/* Notes */}
                          <td className="px-4 py-3.5 max-w-[220px] text-xs text-slate-600 dark:text-slate-300">
                            <div className="line-clamp-2" title={rec.notes}>
                              {rec.notes || <span className="text-slate-400 italic">None</span>}
                            </div>
                          </td>

                          {/* Actions */}
                          <td className="px-4 py-3.5 text-right whitespace-nowrap">
                            <button
                              onClick={() => handleDeleteRecord(rec.id)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                              title="Delete Record"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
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

      {/* Log Breeding Modal with Complete Female and Male Details */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="relative w-full max-w-3xl rounded-2xl bg-white p-6 shadow-2xl animate-in fade-in zoom-in duration-200 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 my-8 max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setShowAddModal(false)}
              className="absolute right-4 top-4 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-lg"
              title="Close"
            >
              <X size={20} />
            </button>

            <div className="mb-5">
              <h3 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Heart className="h-5 w-5 text-pink-500 fill-pink-500" />
                Log Breeding Cycle (Complete Female & Male Details)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Select both parent animals to track pedigree, pregnancy status, and automatic due date.
              </p>
            </div>

            <form onSubmit={handleAddSubmit} className="space-y-6">
              {/* TWO COLUMN GRID: FEMALE AND MALE */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* FEMALE SECTION */}
                <div className="p-4 rounded-xl border border-pink-200 bg-pink-50/40 dark:border-pink-900/40 dark:bg-pink-950/20 space-y-3">
                  <div className="flex items-center justify-between">
                    <Label className="text-sm font-bold text-pink-950 dark:text-pink-300 flex items-center gap-1.5">
                      <span className="h-5 w-5 rounded-full bg-pink-200 dark:bg-pink-900 flex items-center justify-center text-xs font-bold text-pink-700 dark:text-pink-300">
                        ♀
                      </span>
                      Female Animal (Inahin / Dam) *
                    </Label>
                    <span className="text-[11px] text-pink-700 dark:text-pink-400 font-medium">Required</span>
                  </div>

                  {/* Dropdown selector */}
                  <div className="space-y-1.5">
                    <select
                      id="female_animal_select"
                      aria-label="Select Female Animal"
                      value={selectedFemaleId}
                      onChange={(e) => setSelectedFemaleId(e.target.value)}
                      required
                      className="w-full h-10 px-3 rounded-lg border border-pink-300 bg-white text-slate-900 text-sm font-medium focus:ring-2 focus:ring-pink-500 dark:border-pink-800 dark:bg-slate-900 dark:text-white"
                    >
                      <option value="">-- Choose Female Animal --</option>
                      {femaleOptions.map((a) => (
                        <option key={a.id} value={a.id}>
                          Tag: {a.animal_code} | {a.species} ({a.breed || "Standard"}) {a.weight ? `• ${a.weight}kg` : ""}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Or search by Tag / RFID */}
                  <div className="relative">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-pink-400" />
                    <Input
                      placeholder="Or type/scan female tag (e.g. 045)..."
                      value={femaleSearchQuery}
                      onChange={(e) => handleQuickFemaleLookup(e.target.value)}
                      className="h-8 pl-8 text-xs bg-white dark:bg-slate-900 border-pink-200 dark:border-pink-900"
                    />
                  </div>

                  {/* Full Female Details Preview Card */}
                  {selectedFemale ? (
                    <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-pink-200 dark:border-pink-800 shadow-sm space-y-2 animate-in fade-in">
                      <div className="flex items-center gap-3">
                        <div className="h-12 w-12 rounded-lg overflow-hidden bg-pink-100 dark:bg-pink-950 border border-pink-300 flex items-center justify-center shrink-0">
                          {selectedFemale.image_url ? (
                            <img
                              src={selectedFemale.image_url}
                              alt={selectedFemale.animal_code}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <span className="text-base font-bold text-pink-500">♀</span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <h4 className="font-bold text-slate-900 dark:text-white text-base">
                              Tag: {selectedFemale.animal_code}
                            </h4>
                            <span className="px-1.5 py-0.5 text-[10px] rounded bg-pink-100 text-pink-700 dark:bg-pink-900/50 dark:text-pink-300 font-semibold">
                              Female
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-300 font-medium">
                            {selectedFemale.species} • {selectedFemale.breed || "Standard"}
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                        <div>
                          <span className="text-slate-400 block text-[10px]">Age:</span>
                          <span className="font-semibold text-slate-700 dark:text-slate-200">
                            {calculateAge(selectedFemale.birth_date)}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[10px]">Weight:</span>
                          <span className="font-semibold text-slate-700 dark:text-slate-200">
                            {selectedFemale.weight ? `${selectedFemale.weight} kg` : "Not recorded"}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[10px]">Status:</span>
                          <span className={`inline-block px-1.5 py-0.2 rounded text-[10px] font-medium ${getStatusBadgeClass(selectedFemale.breeding_status || selectedFemale.health_status)}`}>
                            {selectedFemale.breeding_status || selectedFemale.health_status || "Healthy"}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[10px]">RFID Tag:</span>
                          <span className="font-mono text-slate-600 dark:text-slate-300 text-[11px]">
                            {selectedFemale.rfid_number || "None"}
                          </span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="text-center py-4 text-xs text-pink-500/80 italic border border-dashed border-pink-200 dark:border-pink-900/40 rounded-lg">
                      Choose a female animal above to view her complete profile.
                    </div>
                  )}
                </div>

                {/* MALE SECTION */}
                <div className="p-4 rounded-xl border border-blue-200 bg-blue-50/40 dark:border-blue-900/40 dark:bg-blue-950/20 space-y-3">
                  <div className="flex items-center justify-between">
                    <Label className="text-sm font-bold text-blue-950 dark:text-blue-300 flex items-center gap-1.5">
                      <span className="h-5 w-5 rounded-full bg-blue-200 dark:bg-blue-900 flex items-center justify-center text-xs font-bold text-blue-700 dark:text-blue-300">
                        ♂
                      </span>
                      Male Animal (Barako / Sire)
                    </Label>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setBreedingType("natural")}
                        className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-colors ${
                          breedingType === "natural"
                            ? "bg-blue-600 text-white"
                            : "bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300"
                        }`}
                      >
                        Farm Barako
                      </button>
                      <button
                        type="button"
                        onClick={() => setBreedingType("ai")}
                        className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-colors ${
                          breedingType === "ai"
                            ? "bg-blue-600 text-white"
                            : "bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300"
                        }`}
                      >
                        AI / External
                      </button>
                    </div>
                  </div>

                  {breedingType === "natural" ? (
                    <>
                      {/* Dropdown selector for Male */}
                      <div className="space-y-1.5">
                        <select
                          id="male_animal_select"
                          aria-label="Select Male Animal"
                          value={selectedMaleId}
                          onChange={(e) => setSelectedMaleId(e.target.value)}
                          className="w-full h-10 px-3 rounded-lg border border-blue-300 bg-white text-slate-900 text-sm font-medium focus:ring-2 focus:ring-blue-500 dark:border-blue-800 dark:bg-slate-900 dark:text-white"
                        >
                          <option value="">-- Choose Farm Male / Barako --</option>
                          {maleOptions.map((a) => (
                            <option key={a.id} value={a.id}>
                              Tag: {a.animal_code} | {a.species} ({a.breed || "Barako"}) {a.weight ? `• ${a.weight}kg` : ""}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Quick Search */}
                      <div className="relative">
                        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-blue-400" />
                        <Input
                          placeholder="Or type/scan male tag..."
                          value={maleSearchQuery}
                          onChange={(e) => handleQuickMaleLookup(e.target.value)}
                          className="h-8 pl-8 text-xs bg-white dark:bg-slate-900 border-blue-200 dark:border-blue-900"
                        />
                      </div>

                      {/* Full Male Details Preview Card */}
                      {selectedMale ? (
                        <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-800 shadow-sm space-y-2 animate-in fade-in">
                          <div className="flex items-center gap-3">
                            <div className="h-12 w-12 rounded-lg overflow-hidden bg-blue-100 dark:bg-blue-950 border border-blue-300 flex items-center justify-center shrink-0">
                              {selectedMale.image_url ? (
                                <img
                                  src={selectedMale.image_url}
                                  alt={selectedMale.animal_code}
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <span className="text-base font-bold text-blue-500">♂</span>
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <h4 className="font-bold text-slate-900 dark:text-white text-base">
                                  Tag: {selectedMale.animal_code}
                                </h4>
                                <span className="px-1.5 py-0.5 text-[10px] rounded bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300 font-semibold">
                                  Barako
                                </span>
                              </div>
                              <p className="text-xs text-slate-600 dark:text-slate-300 font-medium">
                                {selectedMale.species} • {selectedMale.breed || "Standard"}
                              </p>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                            <div>
                              <span className="text-slate-400 block text-[10px]">Age:</span>
                              <span className="font-semibold text-slate-700 dark:text-slate-200">
                                {calculateAge(selectedMale.birth_date)}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-400 block text-[10px]">Weight:</span>
                              <span className="font-semibold text-slate-700 dark:text-slate-200">
                                {selectedMale.weight ? `${selectedMale.weight} kg` : "Not recorded"}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-400 block text-[10px]">Status:</span>
                              <span className="font-semibold text-amber-600 dark:text-amber-400">
                                {selectedMale.breeding_status || "Barako"}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-400 block text-[10px]">RFID Tag:</span>
                              <span className="font-mono text-slate-600 dark:text-slate-300 text-[11px]">
                                {selectedMale.rfid_number || "None"}
                              </span>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="text-center py-4 text-xs text-blue-500/80 italic border border-dashed border-blue-200 dark:border-blue-900/40 rounded-lg">
                          Choose a male / barako from your farm above.
                        </div>
                      )}
                    </>
                  ) : (
                    /* Artificial Insemination / External Barako Inputs */
                    <div className="space-y-3 bg-white dark:bg-slate-900 p-3 rounded-lg border border-blue-200 dark:border-blue-800 text-xs">
                      <div className="space-y-1">
                        <Label htmlFor="sire_code" className="text-slate-700 dark:text-slate-200 text-xs">Sire Straw Code / Name</Label>
                        <Input
                          id="sire_code"
                          placeholder="e.g. SEM-BOER-01 or Grand Champion Buck"
                          value={externalSireInfo.sire_code}
                          onChange={(e) => setExternalSireInfo({ ...externalSireInfo, sire_code: e.target.value })}
                          className="h-8 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="sire_breed" className="text-slate-700 dark:text-slate-200 text-xs">Sire Breed</Label>
                        <Input
                          id="sire_breed"
                          placeholder="e.g. 100% Fullblood Boer / Anglo Nubian"
                          value={externalSireInfo.sire_breed}
                          onChange={(e) => setExternalSireInfo({ ...externalSireInfo, sire_breed: e.target.value })}
                          className="h-8 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="technician" className="text-slate-700 dark:text-slate-200 text-xs">Technician / Inseminator</Label>
                        <Input
                          id="technician"
                          placeholder="e.g. Dr. Juan Santos / BAI Inseminator"
                          value={externalSireInfo.technician}
                          onChange={(e) => setExternalSireInfo({ ...externalSireInfo, technician: e.target.value })}
                          className="h-8 text-xs"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* BREEDING DATES & AUTO GESTATION CALCULATION */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 space-y-4">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-200">
                  <Sparkles className="h-4 w-4 text-emerald-500" />
                  Mating Date & Automatic Gestation Due Date
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {/* Breeding Date */}
                  <div className="space-y-1.5">
                    <Label htmlFor="breeding_date" className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Mating / Breeding Date *
                    </Label>
                    <Input
                      id="breeding_date"
                      type="date"
                      value={breedingDate}
                      onChange={(e) => setBreedingDate(e.target.value)}
                      required
                      className="border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
                    />
                  </div>

                  {/* Expected Due Date */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="expected_birth_date" className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                        Expected Due Date (EDD)
                      </Label>
                      {selectedFemale?.species && (
                        <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
                          ~{getGestationDays(selectedFemale.species)}d gestation
                        </span>
                      )}
                    </div>
                    <Input
                      id="expected_birth_date"
                      type="date"
                      value={expectedBirthDate}
                      onChange={(e) => setExpectedBirthDate(e.target.value)}
                      className="border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 font-medium text-emerald-700 dark:text-emerald-300"
                    />
                  </div>

                  {/* Pregnancy Status */}
                  <div className="space-y-1.5">
                    <Label htmlFor="pregnancy_status" className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Initial Status
                    </Label>
                    <select
                      id="pregnancy_status"
                      value={pregnancyStatus}
                      onChange={(e) => setPregnancyStatus(e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-slate-900 text-sm font-medium focus:ring-2 focus:ring-emerald-500 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                    >
                      <option value="Pending">Pending (Bagong Kastahan / Awaiting Check)</option>
                      <option value="Confirmed">Confirmed Pregnant (Buntis)</option>
                      <option value="Delivered">Delivered (Nanganak Na)</option>
                      <option value="Failed">Failed (Hindi Nabuntis)</option>
                    </select>
                  </div>
                </div>

                {/* Gestation Note Banner */}
                {selectedFemale && (
                  <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 p-2.5 rounded-lg border border-slate-200 dark:border-slate-700">
                    <Clock className="h-4 w-4 text-emerald-500 shrink-0" />
                    <span>
                      Standard gestation for <strong>{selectedFemale.species}</strong> is{" "}
                      <strong>{getGestationDays(selectedFemale.species)} days</strong>. Expected delivery will fall around{" "}
                      <strong>
                        {expectedBirthDate
                          ? new Date(expectedBirthDate).toLocaleDateString("en-US", {
                              month: "long",
                              day: "numeric",
                              year: "numeric",
                            })
                          : "—"}
                      </strong>
                      .
                    </span>
                  </div>
                )}
              </div>

              {/* Notes */}
              <div className="space-y-1.5">
                <Label htmlFor="notes" className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Notes & Observations (Optional)
                </Label>
                <textarea
                  id="notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Natural service twice in the morning; vitamin ADE injected; technician notes..."
                  className="w-full p-2.5 rounded-lg border border-slate-300 bg-white text-slate-900 text-xs dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                />
              </div>

              {/* Buttons */}
              <div className="flex justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowAddModal(false)}
                  disabled={isSubmitting}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isSubmitting || !selectedFemaleId}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white"
                >
                  {isSubmitting ? "Saving Record..." : "Save Breeding Record"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
