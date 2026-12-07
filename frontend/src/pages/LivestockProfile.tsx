import { useEffect, useRef, useState } from "react"
import { useParams, useNavigate } from "react-router-dom"
import api from "@/services/api"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Tractor,
  QrCode,
  ArrowLeft,
  Scale,
  Plus,
  X,
  Pencil,
  Download,
  Camera,
  Trash2,
  AlertTriangle,
  Syringe,
  Pill,
  Calendar,
  Clock,
} from "lucide-react"
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts"
import { QRCodeSVG } from "qrcode.react"
import html2canvas from "html2canvas"
import {
  calculateAge,
  STATUS_OPTIONS,
  getStatusBadgeClass,
  compressImageFile,
} from "@/lib/livestockUtils"

export default function LivestockProfile() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [animal, setAnimal] = useState<any>(null)
  const [weightRecords, setWeightRecords] = useState<any[]>([])
  const [activities, setActivities] = useState<any[]>([])
  const [vaccinations, setVaccinations] = useState<any[]>([])
  const [medTypeFilter, setMedTypeFilter] = useState<string>("ALL")
  const [loading, setLoading] = useState(true)

  const [showWeightModal, setShowWeightModal] = useState(false)
  const [weightInput, setWeightInput] = useState("")

  const [showEditModal, setShowEditModal] = useState(false)
  const [showDeleteModal, setShowDeleteModal] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [statusUpdating, setStatusUpdating] = useState(false)
  const [isDownloadingQr, setIsDownloadingQr] = useState(false)
  const [isCompressing, setIsCompressing] = useState(false)
  const qrCardRef = useRef<HTMLDivElement>(null)

  const [editFormData, setEditFormData] = useState({
    species: "",
    breed: "",
    rfid_number: "",
    gender: "Male",
    birth_date: "",
    weight: "",
    health_status: "Healthy",
    image_url: "",
  })

  useEffect(() => {
    if (id) {
      fetchAnimal()
      fetchWeights()
      fetchActivities()
      fetchAnimalVaccinations()
    }
  }, [id])

  const fetchAnimal = async () => {
    try {
      const res = await api.get(`/livestock/${id}`)
      setAnimal(res.data)
    } catch (error) {
      console.error("Failed to fetch animal", error)
    } finally {
      setLoading(false)
    }
  }

  const fetchWeights = async () => {
    try {
      const res = await api.get(`/livestock/${id}/weight`)
      setWeightRecords(Array.isArray(res.data) ? res.data : [])
    } catch (error) {
      console.error("Failed to fetch weights", error)
    }
  }

  const fetchActivities = async () => {
    try {
      const res = await api.get(`/activities/livestock/${id}`)
      setActivities(Array.isArray(res.data) ? res.data : [])
    } catch (error) {
      console.error("Failed to fetch activities", error)
    }
  }

  const fetchAnimalVaccinations = async () => {
    try {
      const res = await api.get(`/vaccinations/animal/${id}`)
      setVaccinations(Array.isArray(res.data) ? res.data : [])
    } catch (error) {
      console.error("Failed to fetch animal vaccinations", error)
    }
  }

  const exportAnimalHealthCSV = () => {
    if (!animal) return
    const headers = [
      "Animal Code",
      "Species",
      "Gamot / Bakuna (Naiturok)",
      "Uri ng Gamot",
      "Dosis",
      "Petsa at Oras Naiturok",
      "Susunod na Schedule",
      "Notes",
    ]
    const rows = vaccinations.map((v) => [
      `"${animal.animal_code || ""}"`,
      `"${animal.species || ""}"`,
      `"${(v.vaccine_name || "").replace(/"/g, '""')}"`,
      `"${(v.vaccine_type || "General").replace(/"/g, '""')}"`,
      `"${v.dose || 1} ${v.dose_unit || ""}"`,
      `"${v.date_given ? new Date(v.date_given).toLocaleString() : ""}"`,
      `"${v.next_due_date ? new Date(v.next_due_date).toLocaleDateString() : "None"}"`,
      `"${(v.notes || "").replace(/"/g, '""')}"`,
    ])
    const csvContent = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n")
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" })
    const link = document.createElement("a")
    link.href = URL.createObjectURL(blob)
    link.download = `${animal.animal_code}_mga_naiturok.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  const handleAddWeight = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      const val = parseFloat(weightInput)
      await api.post(`/livestock/${id}/weight`, {
        weight_kg: val,
        date: new Date().toISOString(),
      })
      // Also update the animal's current weight
      if (animal) {
        await api.put(`/livestock/${id}`, {
          ...animal,
          weight: val,
        })
      }
      setShowWeightModal(false)
      setWeightInput("")
      fetchWeights()
      fetchAnimal()
    } catch (error) {
      console.error("Failed to add weight", error)
      alert("Failed to add weight record.")
    }
  }

  const openEditModal = () => {
    setEditFormData({
      species: animal.species || "Cattle",
      breed: animal.breed || "",
      rfid_number: animal.rfid_number || "",
      gender: animal.gender || "Male",
      birth_date: animal.birth_date ? animal.birth_date.split("T")[0] : "",
      weight: animal.weight ? String(animal.weight) : "",
      health_status: animal.health_status || "Healthy",
      image_url: animal.image_url || "",
    })
    setShowEditModal(true)
  }

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    try {
      setIsCompressing(true)
      const compressedDataUrl = await compressImageFile(file)
      setEditFormData(prev => ({ ...prev, image_url: compressedDataUrl }))
    } catch (error) {
      console.error("Failed to process image", error)
      alert("Failed to process image. Please try a different photo.")
    } finally {
      setIsCompressing(false)
    }
  }

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      await api.put(`/livestock/${id}`, {
        ...animal,
        species: editFormData.species,
        breed: editFormData.breed.trim(),
        rfid_number: editFormData.rfid_number.trim() || undefined,
        barcode_number: animal.barcode_number || animal.animal_code,
        gender: editFormData.gender,
        birth_date: editFormData.birth_date ? new Date(editFormData.birth_date).toISOString() : null,
        weight: editFormData.weight ? parseFloat(editFormData.weight) : 0,
        health_status: editFormData.health_status,
        breeding_status: editFormData.health_status === "Pregnant" ? "Pregnant" : editFormData.health_status === "For Breeding" ? "For Breeding" : "Open",
        image_url: editFormData.image_url,
      })
      setShowEditModal(false)
      fetchAnimal()
    } catch (error: any) {
      console.error("Failed to update animal", error)
      const errDetail = error.response?.data?.details || error.response?.data?.error
      alert(errDetail ? `Error updating animal: ${errDetail}` : "Failed to update animal details.")
    }
  }

  const handleQuickStatusChange = async (newStatus: string) => {
    if (!animal || animal.health_status === newStatus) return
    setStatusUpdating(true)
    try {
      const payload: any = {
        ...animal,
        health_status: newStatus,
      }
      if (newStatus === "Pregnant") {
        payload.breeding_status = "Pregnant"
      } else if (newStatus === "For Breeding" || newStatus === "Barako") {
        payload.breeding_status = newStatus
      } else if (newStatus === "Nagpapasuso") {
        payload.breeding_status = "Nagpapasuso"
      }

      await api.put(`/livestock/${id}`, payload)
      setAnimal((prev: any) => ({ ...prev, health_status: newStatus, breeding_status: payload.breeding_status || prev.breeding_status }))
    } catch (error) {
      console.error("Failed to update status", error)
      alert("Hindi na-update ang status ng hayop.")
    } finally {
      setStatusUpdating(false)
    }
  }

  const handleDeleteAnimal = async () => {
    setIsDeleting(true)
    try {
      await api.delete(`/livestock/${id}`)
      navigate("/livestock", { replace: true })
    } catch (error) {
      console.error("Failed to delete animal", error)
      alert("Hindi nabura ang hayop. Pakisubukang muli.")
      setIsDeleting(false)
    }
  }

  const downloadQrCard = async () => {
    if (!qrCardRef.current || !animal) return

    setIsDownloadingQr(true)
    try {
      const canvas = await html2canvas(qrCardRef.current, {
        backgroundColor: null,
        scale: 3,
        useCORS: true,
      })
      const link = document.createElement("a")
      link.download = `${animal.animal_code}-qr-tag.png`
      link.href = canvas.toDataURL("image/png")
      link.click()
    } catch (error) {
      console.error("Failed to download QR tag", error)
      alert("Failed to download the QR tag. Please try again.")
    } finally {
      setIsDownloadingQr(false)
    }
  }

  if (loading) return <div className="p-8 text-center text-slate-500">Loading animal profile...</div>
  if (!animal) return <div className="p-8 text-center text-slate-500">Animal not found.</div>

  const chartData = weightRecords.map(w => ({
    date: new Date(w.date).toLocaleDateString(),
    weight: w.weight_kg,
  }))

  return (
    <div className="space-y-6 w-full min-w-0 pb-12 relative">
      <div className="flex items-center gap-4">
        <Button variant="outline" size="icon" onClick={() => navigate("/livestock")}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div>
          <h2 className="text-2xl font-bold text-slate-800 dark:text-white">{animal.animal_code}</h2>
          <p className="text-slate-500 dark:text-slate-400">View detailed identity, health, breeding, and weight tracking.</p>
        </div>
      </div>

      {/* Hero Animal Card with Picture & Key Badges */}
      <Card className="border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
        <div className="p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-5">
          <div className="flex items-center gap-5">
            {animal.image_url ? (
              <img
                src={animal.image_url}
                alt={animal.animal_code}
                className="h-24 w-24 md:h-28 md:w-28 rounded-2xl object-cover border-2 border-emerald-500/40 shadow-md shrink-0"
              />
            ) : (
              <div className="h-24 w-24 md:h-28 md:w-28 rounded-2xl bg-emerald-100 dark:bg-emerald-950/50 border-2 border-dashed border-emerald-400/40 flex flex-col items-center justify-center text-emerald-700 dark:text-emerald-300 shrink-0">
                <Tractor className="h-10 w-10 mb-1" />
                <span className="text-[10px] font-semibold uppercase tracking-wider">No Photo</span>
              </div>
            )}
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-2xl font-bold text-slate-900 dark:text-white">{animal.animal_code}</h3>
                <div className="flex items-center gap-1.5">
                  <select
                    value={animal.health_status || "Healthy"}
                    disabled={statusUpdating}
                    onChange={(e) => handleQuickStatusChange(e.target.value)}
                    className={`rounded-full border px-3 py-1 text-xs font-bold shadow-sm cursor-pointer transition-all focus:outline-none focus:ring-2 focus:ring-emerald-500/50 ${getStatusBadgeClass(animal.health_status)}`}
                    title="I-click para baguhin ang status (e.g. Sold, Deceased, Healthy)"
                  >
                    {STATUS_OPTIONS.map((opt) => (
                      <option
                        key={opt.value}
                        value={opt.value}
                        className="bg-white text-slate-800 dark:bg-slate-900 dark:text-slate-100 font-medium"
                      >
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  {statusUpdating && (
                    <span className="text-[10px] text-emerald-500 animate-pulse font-medium">Updating...</span>
                  )}
                </div>
                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                  animal.gender === "Female"
                    ? "bg-pink-100 text-pink-700 dark:bg-pink-900/40 dark:text-pink-300"
                    : "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300"
                }`}>
                  {animal.gender === "Female" ? "♀ Female" : "♂ Male"}
                </span>
              </div>
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300 mt-1">
                {animal.species} • {animal.breed || "Standard Breed"}
              </p>
              <div className="flex items-center gap-4 mt-2 text-xs text-slate-500 dark:text-slate-400 flex-wrap">
                <span>Age: <strong className="text-emerald-600 dark:text-emerald-400 font-bold">{calculateAge(animal.birth_date)}</strong></span>
                <span>•</span>
                <span>Timbang: <strong className="text-slate-800 dark:text-slate-200">{animal.weight ? `${animal.weight.toFixed(1)} kg` : "Not weighed"}</strong></span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <Button
              onClick={() => navigate(`/vaccinations?animal_id=${animal.id}`)}
              className="bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm shrink-0"
            >
              <Syringe className="h-4 w-4 mr-2" /> Turukan / Bigyan ng Gamot
            </Button>
            <Button onClick={openEditModal} className="bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm shrink-0">
              <Pencil className="h-4 w-4 mr-2" /> Edit Details
            </Button>
            <Button
              variant="outline"
              onClick={() => setShowDeleteModal(true)}
              className="border-rose-300 text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:border-rose-800 dark:text-rose-400 dark:hover:bg-rose-950/40 shrink-0"
            >
              <Trash2 className="h-4 w-4 mr-2" /> Delete Record
            </Button>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6 min-w-0">
          {/* General Information */}
          <Card className="shadow-sm border-none dark:bg-slate-800">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="flex items-center gap-2">
                <Tractor className="text-emerald-500" />
                General Information
              </CardTitle>
              <Button size="sm" variant="ghost" onClick={openEditModal} className="text-slate-500 hover:text-emerald-600">
                <Pencil className="h-4 w-4" />
              </Button>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Species</p>
                  <p className="font-semibold text-slate-900 dark:text-white">{animal.species}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Breed</p>
                  <p className="font-semibold text-slate-900 dark:text-white">{animal.breed || "N/A"}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Gender</p>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {animal.gender === "Female" ? "Female (♀ Babae)" : "Male (♂ Lalaki)"}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Date of Birth</p>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {animal.birth_date ? new Date(animal.birth_date).toLocaleDateString() : "Not specified"}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Computed Age</p>
                  <p className="font-semibold text-emerald-600 dark:text-emerald-400">
                    {calculateAge(animal.birth_date)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Current Weight</p>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {animal.weight ? `${animal.weight.toFixed(1)} kg` : "—"}
                  </p>
                </div>
                <div className="col-span-2">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Status</p>
                  <span className={`mt-1 inline-block rounded-full border px-3 py-0.5 text-xs font-semibold ${getStatusBadgeClass(animal.health_status)}`}>
                    {animal.health_status || "Healthy"}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Mga Naiturok at Naipainom na Gamot (Per-Animal Medical & Injection Profile) */}
          {(() => {
            const medTypes = Array.from(
              new Set(vaccinations.map((v) => v.vaccine_type || "General").filter(Boolean))
            )
            const filteredMeds =
              medTypeFilter === "ALL"
                ? vaccinations
                : vaccinations.filter((v) => (v.vaccine_type || "General") === medTypeFilter)
            const lastGiven = vaccinations.length > 0 ? vaccinations[0] : null
            const upcomingList = vaccinations
              .filter((v) => v.next_due_date)
              .sort((a, b) => new Date(a.next_due_date).getTime() - new Date(b.next_due_date).getTime())
            const nextScheduled = upcomingList[0] || null
            const isOverdue =
              nextScheduled?.next_due_date && new Date(nextScheduled.next_due_date).getTime() < Date.now()

            return (
              <Card className="shadow-sm border border-emerald-200/80 dark:border-emerald-900/40 bg-white dark:bg-slate-800 overflow-hidden">
                <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-700/70 bg-emerald-50/40 dark:bg-emerald-950/20 pb-4">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 text-lg">
                      <Syringe className="h-5 w-5 text-emerald-500" />
                      Mga Naiturok at Naipainom na Gamot ({vaccinations.length})
                    </CardTitle>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Kumpletong talaan ng lahat ng bakuna, purga, vitamins, at antibiotics na naibigay kay{" "}
                      <strong>{animal.animal_code}</strong>.
                    </p>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap shrink-0">
                    {vaccinations.length > 0 && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={exportAnimalHealthCSV}
                        className="text-xs h-8"
                      >
                        <Download className="h-3.5 w-3.5 mr-1.5" /> Export CSV
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => navigate(`/vaccinations?animal_id=${animal.id}`)}
                      className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs h-8 font-semibold"
                    >
                      <Plus className="h-3.5 w-3.5 mr-1" /> Magtala ng Turok
                    </Button>
                  </div>
                </CardHeader>

                <CardContent className="p-5 space-y-4">
                  {/* Summary Strip */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-700/60">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Kabuuang Naiturok
                      </p>
                      <p className="text-xl font-extrabold text-slate-900 dark:text-white mt-0.5">
                        {vaccinations.length}{" "}
                        <span className="text-xs font-medium text-slate-500">
                          {vaccinations.length === 1 ? "beses" : "na beses"}
                        </span>
                      </p>
                    </div>

                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-700/60">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Huling Naiturok
                      </p>
                      {lastGiven ? (
                        <>
                          <p className="text-sm font-bold text-emerald-700 dark:text-emerald-300 truncate mt-0.5">
                            {lastGiven.vaccine_name}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {lastGiven.dose || 1} {lastGiven.dose_unit || "dose"} &bull;{" "}
                            {new Date(lastGiven.date_given).toLocaleDateString()}
                          </p>
                        </>
                      ) : (
                        <p className="text-sm font-semibold text-slate-400 mt-1">Wala pang naiturok</p>
                      )}
                    </div>

                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-700/60">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Susunod na Booster / Turok
                      </p>
                      {nextScheduled?.next_due_date ? (
                        <>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <p className="text-sm font-bold text-slate-900 dark:text-white">
                              {new Date(nextScheduled.next_due_date).toLocaleDateString()}
                            </p>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                isOverdue
                                  ? "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                                  : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                              }`}
                            >
                              {isOverdue ? "Overdue" : "Scheduled"}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {nextScheduled.vaccine_name}
                          </p>
                        </>
                      ) : (
                        <p className="text-sm font-semibold text-slate-400 mt-1">Walang naka-schedule</p>
                      )}
                    </div>
                  </div>

                  {/* Medicine Type Filter Pills */}
                  {medTypes.length > 1 && (
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setMedTypeFilter("ALL")}
                        className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors ${
                          medTypeFilter === "ALL"
                            ? "bg-emerald-600 text-white"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-700 dark:text-slate-300"
                        }`}
                      >
                        Lahat ({vaccinations.length})
                      </button>
                      {medTypes.map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setMedTypeFilter(t)}
                          className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors ${
                            medTypeFilter === t
                              ? "bg-emerald-600 text-white"
                              : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-700 dark:text-slate-300"
                          }`}
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Injection History List */}
                  {filteredMeds.length === 0 ? (
                    <div className="text-center py-8 px-4 rounded-xl border border-dashed border-slate-200 dark:border-slate-700">
                      <Syringe className="h-8 w-8 mx-auto text-slate-400 mb-2" />
                      <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                        Wala pang naitatalang naiturok kay {animal.animal_code}.
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        I-click ang &ldquo;Magtala ng Turok&rdquo; upang irekord ang unang bakuna o gamot nito.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {filteredMeds.map((v) => {
                        const dt = v.date_given ? new Date(v.date_given) : null
                        return (
                          <div
                            key={v.id}
                            className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-900/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="flex items-start gap-3 min-w-0">
                              <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5">
                                <Pill className="h-4 w-4" />
                              </div>
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-bold text-sm text-slate-900 dark:text-white">
                                    {v.vaccine_name}
                                  </span>
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300 border border-blue-200 dark:border-blue-800/50">
                                    {v.vaccine_type || "General"}
                                  </span>
                                  <span className="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                                    Dosis: {v.dose || 1} {v.dose_unit || "dose"}
                                  </span>
                                </div>
                                {v.notes && (
                                  <p className="text-xs text-slate-600 dark:text-slate-400 italic leading-relaxed">
                                    &ldquo;{v.notes}&rdquo;
                                  </p>
                                )}
                                {v.next_due_date && (
                                  <p className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 flex items-center gap-1">
                                    <Calendar className="h-3 w-3" />
                                    Next Booster / Due: {new Date(v.next_due_date).toLocaleDateString()}
                                  </p>
                                )}
                              </div>
                            </div>

                            {dt && (
                              <div className="sm:text-right text-xs text-slate-500 dark:text-slate-400 shrink-0 pl-10 sm:pl-0">
                                <div className="font-semibold text-slate-700 dark:text-slate-200 flex sm:justify-end items-center gap-1">
                                  <Calendar className="h-3.5 w-3.5 text-slate-400" />
                                  {dt.toLocaleDateString()}
                                </div>
                                <div className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400 flex sm:justify-end items-center gap-1 mt-0.5">
                                  <Clock className="h-3 w-3" />
                                  {dt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                                </div>
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>
            )
          })()}

          {/* Weight Monitoring */}
          <Card className="shadow-sm border-none dark:bg-slate-800">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="flex items-center gap-2 text-indigo-500">
                <Scale />
                Weight Monitoring (Timbang)
              </CardTitle>
              <Button size="sm" variant="outline" onClick={() => setShowWeightModal(true)}>
                <Plus className="h-4 w-4 mr-2" /> Log Weight
              </Button>
            </CardHeader>
            <CardContent>
              {weightRecords.length === 0 ? (
                <p className="text-slate-500 dark:text-slate-400 py-4 text-center">No weight records found.</p>
              ) : (
                <div className="h-64 mt-4">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                      <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{fill: '#64748b', fontSize: 12}} />
                      <YAxis axisLine={false} tickLine={false} tick={{fill: '#64748b', fontSize: 12}} domain={['auto', 'auto']} unit="kg" />
                      <Tooltip contentStyle={{borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)'}} />
                      <Line type="monotone" dataKey="weight" stroke="#6366f1" strokeWidth={3} dot={{r: 4, strokeWidth: 2}} activeDot={{r: 6}} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Activity & Scan Log */}
          <Card className="shadow-sm border-none dark:bg-slate-800">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-violet-500">
                <QrCode className="h-5 w-5" />
                Activity &amp; Scan Log
              </CardTitle>
            </CardHeader>
            <CardContent>
              {activities.length === 0 ? (
                <p className="text-slate-500 dark:text-slate-400 py-4 text-center">No activity records found.</p>
              ) : (
                <div className="space-y-4">
                  {activities.map((act) => (
                    <div key={act.id} className="flex justify-between items-center p-3 rounded-lg bg-slate-50 dark:bg-slate-700/50">
                      <div>
                        <p className="font-semibold text-slate-800 dark:text-slate-200">{act.activity_type}</p>
                        <p className="text-sm text-slate-500 dark:text-slate-400">Location: {act.location}</p>
                      </div>
                      <p className="text-sm text-slate-400">{new Date(act.timestamp).toLocaleString()}</p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* QR Code Printable Tag */}
        <div className="space-y-3">
          <div ref={qrCardRef} className="rounded-xl">
            <Card className="shadow-sm border-none h-fit dark:bg-slate-800">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-blue-600">
                  <QrCode />
                  QR Code Tag
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col items-center justify-center py-6">
                <div className="w-44 h-44 bg-white flex items-center justify-center rounded-xl mb-4 shadow-sm border border-slate-200 p-2">
                  <QRCodeSVG value={animal.animal_code} size={144} />
                </div>
                <p className="text-base font-bold text-center text-slate-800 dark:text-slate-100">{animal.animal_code}</p>
                <p className="text-xs text-center text-slate-500">{animal.species} • {animal.breed || "Livestock"}</p>
                <span className="mt-2 text-xs text-center text-slate-400">Printable tag for mobile scanner</span>
              </CardContent>
            </Card>
          </div>
          <Button
            type="button"
            variant="outline"
            className="w-full"
            onClick={downloadQrCard}
            disabled={isDownloadingQr}
          >
            <Download className="mr-2 h-4 w-4" />
            {isDownloadingQr ? "Preparing QR tag..." : "Download QR Tag (PNG)"}
          </Button>
        </div>
      </div>

      {/* Log Weight Modal */}
      {showWeightModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-800 rounded-2xl w-full max-w-sm p-6 shadow-xl relative animate-in fade-in zoom-in duration-200">
            <button
              onClick={() => setShowWeightModal(false)}
              title="Close"
              aria-label="Close modal"
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600"
            >
              <X size={20} />
            </button>
            <h3 className="text-xl font-bold text-slate-800 dark:text-white mb-4">Log Weight (Timbang)</h3>
            <form onSubmit={handleAddWeight} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="weightInput">Weight (kg)</Label>
                <div className="relative">
                  <Input
                    id="weightInput"
                    name="weightInput"
                    type="number"
                    step="0.1"
                    min="0"
                    value={weightInput}
                    onChange={(e) => setWeightInput(e.target.value)}
                    required
                    placeholder="e.g. 350.5"
                    className="dark:bg-slate-700 dark:border-slate-600 dark:text-white pr-10"
                    autoFocus
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">
                    kg
                  </span>
                </div>
              </div>
              <div className="pt-2">
                <Button type="submit" className="w-full bg-indigo-600 hover:bg-indigo-700">Save Weight</Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Animal Modal */}
      {showEditModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-lg p-6 shadow-2xl relative animate-in fade-in zoom-in duration-200 my-8">
            <button
              onClick={() => setShowEditModal(false)}
              title="Close"
              aria-label="Close modal"
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-200"
            >
              <X size={20} />
            </button>
            <h3 className="text-xl font-bold text-slate-100 mb-4">Edit Animal Details</h3>

            <form onSubmit={handleEditSubmit} className="space-y-4">
              {/* Picture Upload in Edit Modal */}
              <div className="space-y-2 border border-slate-700/80 rounded-xl p-3 bg-slate-950/40">
                <Label htmlFor="editAnimalPhoto" className="text-slate-200 font-medium text-sm flex items-center gap-1.5">
                  <Camera size={16} className="text-emerald-400" /> Animal Picture (Larawan)
                </Label>
                <div className="flex items-center gap-4">
                  {editFormData.image_url ? (
                    <div className="relative h-16 w-16 rounded-xl overflow-hidden border border-emerald-500/50 shrink-0">
                      <img src={editFormData.image_url} alt="Animal Preview" className="h-full w-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setEditFormData({ ...editFormData, image_url: "" })}
                        className="absolute top-1 right-1 bg-black/80 rounded-full p-1 text-white hover:bg-rose-600 transition-colors"
                        title="Remove photo"
                        aria-label="Remove photo"
                      >
                        <X size={12} />
                      </button>
                    </div>
                  ) : (
                    <div className="h-16 w-16 rounded-xl bg-slate-800 border-2 border-dashed border-slate-600 flex items-center justify-center text-slate-400 shrink-0">
                      <Camera size={22} />
                    </div>
                  )}
                  <div className="flex-1">
                    <input
                      id="editAnimalPhoto"
                      name="editAnimalPhoto"
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoUpload}
                      disabled={isCompressing}
                      className="text-xs text-slate-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-emerald-600 file:text-white hover:file:bg-emerald-500 cursor-pointer"
                    />
                    <p className="text-[11px] text-slate-400 mt-1">
                      {isCompressing ? "Optimizing image..." : "Upload new photo or take snapshot"}
                    </p>
                  </div>
                </div>
              </div>

              {/* Species & Breed */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="editSpecies" className="text-slate-200">Species</Label>
                  <select
                    id="editSpecies"
                    name="species"
                    value={editFormData.species}
                    onChange={(e) => setEditFormData({ ...editFormData, species: e.target.value })}
                    required
                    className="flex h-10 w-full rounded-md border border-slate-600 bg-slate-800 px-3 py-2 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                  >
                    <option value="Cattle">Cattle (Baka)</option>
                    <option value="Goat">Goat (Kambing)</option>
                    <option value="Pig">Pig (Baboy)</option>
                    <option value="Sheep">Sheep (Tupa)</option>
                    <option value="Horse">Horse (Kabayo)</option>
                    <option value="Chicken">Chicken (Manok)</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="editBreed" className="text-slate-200">Breed</Label>
                  <Input
                    id="editBreed"
                    name="breed"
                    value={editFormData.breed}
                    onChange={(e) => setEditFormData({ ...editFormData, breed: e.target.value })}
                    required
                    placeholder="e.g. Angus"
                    className="border-slate-600 bg-slate-800 text-white placeholder:text-slate-400"
                  />
                </div>
              </div>

              {/* Gender & Status */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="editGender" className="text-slate-200">Gender</Label>
                  <select
                    id="editGender"
                    name="gender"
                    value={editFormData.gender}
                    onChange={(e) => setEditFormData({ ...editFormData, gender: e.target.value })}
                    required
                    className="flex h-10 w-full rounded-md border border-slate-600 bg-slate-800 px-3 py-2 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                  >
                    <option value="Male">Male (♂ Lalaki / Toro / Barako)</option>
                    <option value="Female">Female (♀ Babae / Inahing)</option>
                  </select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="editHealthStatus" className="text-slate-200">Status</Label>
                  <select
                    id="editHealthStatus"
                    name="health_status"
                    value={editFormData.health_status}
                    onChange={(e) => setEditFormData({ ...editFormData, health_status: e.target.value })}
                    required
                    className="flex h-10 w-full rounded-md border border-slate-600 bg-slate-800 px-3 py-2 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                  >
                    {STATUS_OPTIONS.map(opt => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Date of Birth (with computed age) & Weight */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="editBirthDate" className="text-slate-200">Date of Birth</Label>
                    {editFormData.birth_date && (
                      <span className="text-xs text-emerald-400 font-semibold">
                        {calculateAge(editFormData.birth_date)}
                      </span>
                    )}
                  </div>
                  <Input
                    id="editBirthDate"
                    name="birth_date"
                    type="date"
                    value={editFormData.birth_date}
                    onChange={(e) => setEditFormData({ ...editFormData, birth_date: e.target.value })}
                    className="border-slate-600 bg-slate-800 text-white"
                  />
                  {editFormData.birth_date && (
                    <p className="text-[11px] text-emerald-400/90 font-medium">
                      Calculated Age: {calculateAge(editFormData.birth_date)}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="editWeight" className="text-slate-200">Weight (Timbang in kg)</Label>
                  <div className="relative">
                    <Input
                      id="editWeight"
                      name="weight"
                      type="number"
                      step="0.1"
                      min="0"
                      value={editFormData.weight}
                      onChange={(e) => setEditFormData({ ...editFormData, weight: e.target.value })}
                      placeholder="e.g. 350.5"
                      className="border-slate-600 bg-slate-800 text-white pr-10"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">
                      kg
                    </span>
                  </div>
                </div>
              </div>

              <div className="pt-4 flex justify-end gap-3 border-t border-slate-700/80">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowEditModal(false)}
                  className="border-slate-600 bg-slate-800 text-slate-100 hover:bg-slate-700"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isCompressing}
                  className="bg-emerald-600 hover:bg-emerald-500 font-semibold"
                >
                  Save Changes
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Animal Confirmation Modal */}
      {showDeleteModal && animal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-150">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl w-full max-w-md p-6 shadow-2xl relative">
            <div className="flex items-start gap-4">
              <div className="h-12 w-12 rounded-full bg-rose-100 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <div className="flex-1">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  Burahin ang Animal Record?
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                  Sigurado ka bang nais mong tanggalin si <strong className="text-slate-900 dark:text-white font-mono">{animal.animal_code}</strong> ({animal.species} - {animal.breed || "Standard"})?
                </p>
                <div className="mt-3 p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 text-xs text-amber-800 dark:text-amber-300 space-y-1">
                  <p className="font-semibold flex items-center gap-1.5">
                    💡 Paalala:
                  </p>
                  <p>
                    Kung ang hayop ay <strong>naibenta na</strong> o <strong>namatay na</strong>, maaari mo ring palitan ang Status nito sa <strong>"Sold"</strong> o <strong>"Deceased"</strong> sa halip na burahin upang hindi mawala ang talaan sa farm.
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
              <Button
                type="button"
                variant="outline"
                disabled={isDeleting}
                onClick={() => setShowDeleteModal(false)}
                className="border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Kanselahin
              </Button>
              <Button
                type="button"
                disabled={isDeleting}
                onClick={handleDeleteAnimal}
                className="bg-rose-600 hover:bg-rose-500 text-white font-semibold shadow-lg shadow-rose-900/20"
              >
                {isDeleting ? "Binubura..." : "Oo, Burahin"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
