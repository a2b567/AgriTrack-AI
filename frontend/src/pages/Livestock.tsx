import { useState, useEffect } from "react"
import api from "@/services/api"
import { useNavigate, useSearchParams } from "react-router-dom"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Search, Plus, X, Camera, Tractor, Trash2, AlertTriangle, Syringe } from "lucide-react"
import { Label } from "@/components/ui/label"
import {
  calculateAge,
  STATUS_OPTIONS,
  getStatusBadgeClass,
  compressImageFile,
} from "@/lib/livestockUtils"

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
  health_status: string
  breeding_status?: string
  image_url?: string
}

export default function LivestockPage() {
  const navigate = useNavigate()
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
      return !sessionStorage.getItem("agritrack_livestock_cache")
    } catch {
      return true
    }
  })
  const [showAddModal, setShowAddModal] = useState(false)
  const [searchQuery, setSearchQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [isCompressing, setIsCompressing] = useState(false)
  const [deletingAnimal, setDeletingAnimal] = useState<Livestock | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [statusUpdatingId, setStatusUpdatingId] = useState<number | null>(null)
  const [injectionsByAnimal, setInjectionsByAnimal] = useState<
    Record<number, { count: number; latestName: string }>
  >({})

  const [formData, setFormData] = useState({
    animal_code: "",
    rfid_number: "",
    species: "Cattle",
    breed: "",
    gender: "Male",
    birth_date: "",
    weight: "",
    health_status: "Healthy",
    image_url: "",
  })
  const [searchParams] = useSearchParams()

  useEffect(() => {
    fetchAnimals()
  }, [])

  useEffect(() => {
    const codeParam = searchParams.get("code") || searchParams.get("rfid")
    if (codeParam) {
      const clean = codeParam.trim()
      setFormData(prev => ({
        ...prev,
        animal_code: clean,
      }))
      setShowAddModal(true)
    }
  }, [searchParams])

  const fetchAnimals = async () => {
    try {
      const [response, vacRes] = await Promise.all([
        api.get("/livestock/"),
        api.get("/vaccinations/").catch(() => ({ data: [] })),
      ])
      if (Array.isArray(response.data)) {
        setAnimals(response.data)
        try {
          sessionStorage.setItem("agritrack_livestock_cache", JSON.stringify(response.data))
        } catch {}
      }
      if (Array.isArray(vacRes.data)) {
        const map: Record<number, { count: number; latestName: string }> = {}
        for (const v of vacRes.data) {
          const aid = Number(v.animal_id)
          if (!aid) continue
          if (!map[aid]) {
            map[aid] = { count: 1, latestName: v.vaccine_name || "Gamot" }
          } else {
            map[aid].count += 1
          }
        }
        setInjectionsByAnimal(map)
      }
    } catch (error) {
      console.error("Failed to fetch livestock", error)
    } finally {
      setLoading(false)
    }
  }

  const handleQuickStatusChange = async (animal: Livestock, newStatus: string) => {
    if (animal.health_status === newStatus) return
    setStatusUpdatingId(animal.id)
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

      await api.put(`/livestock/${animal.id}`, payload)
      setAnimals(prev =>
        prev.map(a => (a.id === animal.id ? { ...a, health_status: newStatus, breeding_status: payload.breeding_status || a.breeding_status } : a))
      )
    } catch (error) {
      console.error("Failed to update animal status", error)
      alert("Hindi na-update ang status ng hayop. Pakisubukang muli.")
    } finally {
      setStatusUpdatingId(null)
    }
  }

  const handleConfirmDelete = async () => {
    if (!deletingAnimal) return
    setIsDeleting(true)
    try {
      await api.delete(`/livestock/${deletingAnimal.id}`)
      setAnimals(prev => prev.filter(a => a.id !== deletingAnimal.id))
      setDeletingAnimal(null)
    } catch (error) {
      console.error("Failed to delete animal", error)
      alert("Hindi nabura ang hayop. Pakisubukang muli.")
    } finally {
      setIsDeleting(false)
    }
  }

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setFormData({ ...formData, [e.target.id || e.target.name]: e.target.value })
  }

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    try {
      setIsCompressing(true)
      const compressedDataUrl = await compressImageFile(file)
      setFormData(prev => ({ ...prev, image_url: compressedDataUrl }))
    } catch (error) {
      console.error("Failed to process image", error)
      alert("Failed to process image. Please try a different photo.")
    } finally {
      setIsCompressing(false)
    }
  }

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      const payload = {
        animal_code: formData.animal_code.trim(),
        rfid_number: formData.rfid_number.trim() || undefined,
        barcode_number: formData.animal_code.trim(),
        species: formData.species,
        breed: formData.breed.trim(),
        gender: formData.gender,
        birth_date: formData.birth_date ? new Date(formData.birth_date).toISOString() : null,
        weight: formData.weight ? parseFloat(formData.weight) : 0,
        health_status: formData.health_status,
        breeding_status: formData.health_status === "Pregnant" ? "Pregnant" : formData.health_status === "For Breeding" ? "For Breeding" : "Open",
        image_url: formData.image_url,
      }

      await api.post("/livestock/", payload)
      setShowAddModal(false)
      fetchAnimals()
      setFormData({
        animal_code: "",
        rfid_number: "",
        species: "Cattle",
        breed: "",
        gender: "Male",
        birth_date: "",
        weight: "",
        health_status: "Healthy",
        image_url: "",
      })
    } catch (error: any) {
      console.error("Failed to add animal", error)
      const errDetail = error.response?.data?.details || error.response?.data?.error
      if (errDetail && errDetail.toLowerCase().includes("code")) {
        alert("Error: The Animal Code is already in use. Please use a unique Code.")
      } else if (errDetail) {
        alert(`Error adding animal: ${errDetail}`)
      } else {
        alert("Error adding animal. Make sure the Animal Code is unique.")
      }
    }
  }

  const exportToCSV = () => {
    const headers = ["ID", "Animal Code", "Species", "Breed", "Gender", "Birth Date", "Age", "Weight (kg)", "Status"]
    const csvContent = [
      headers.join(","),
      ...animals.map(a =>
        [
          a.id,
          `"${a.animal_code || ""}"`,
          `"${a.species || ""}"`,
          `"${a.breed || ""}"`,
          `"${a.gender || ""}"`,
          `"${a.birth_date ? new Date(a.birth_date).toLocaleDateString() : ""}"`,
          `"${calculateAge(a.birth_date)}"`,
          a.weight || 0,
          `"${a.health_status || "Healthy"}"`,
        ].join(",")
      ),
    ].join("\n")

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" })
    const link = document.createElement("a")
    const url = URL.createObjectURL(blob)
    link.setAttribute("href", url)
    link.setAttribute("download", "livestock_export.csv")
    link.style.visibility = "hidden"
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  const filteredAnimals = animals.filter(animal => {
    const q = searchQuery.toLowerCase().trim()
    const matchesSearch =
      !q ||
      animal.animal_code?.toLowerCase().includes(q) ||
      animal.rfid_number?.toLowerCase().includes(q) ||
      animal.species?.toLowerCase().includes(q) ||
      animal.breed?.toLowerCase().includes(q) ||
      animal.gender?.toLowerCase().includes(q) ||
      animal.health_status?.toLowerCase().includes(q)

    const matchesStatus =
      statusFilter === "ALL" ||
      animal.health_status?.toLowerCase() === statusFilter.toLowerCase()

    return matchesSearch && matchesStatus
  })

  return (
    <div className="space-y-6 w-full min-w-0 pb-12 relative">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-slate-100">Livestock Management</h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">Track and manage animals, weights, ages, and health status.</p>
        </div>
        <div className="flex gap-3 w-full sm:w-auto">
          <Button variant="outline" onClick={exportToCSV} className="flex-1 sm:flex-none border-slate-300 bg-white text-slate-800 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700">
            Export CSV
          </Button>
          <Button onClick={() => setShowAddModal(true)} className="flex-1 sm:flex-none bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-900/20">
            <Plus className="mr-2 h-4 w-4" /> Add Animal
          </Button>
        </div>
      </div>

      <Card className="border border-slate-200 bg-white/90 shadow-[0_20px_40px_rgba(15,23,42,0.08)] dark:border-slate-700/80 dark:bg-slate-900/80 dark:shadow-[0_20px_40px_rgba(2,6,23,0.28)] overflow-hidden">
        <CardHeader className="px-4 sm:px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
              <Input
                id="searchAnimals"
                name="searchAnimals"
                autoComplete="off"
                aria-label="Search by code, species, breed, or status"
                placeholder="Search by animal code, species, breed..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 border-slate-300 bg-slate-50 text-slate-800 placeholder:text-slate-500 focus-visible:ring-emerald-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-400"
              />
            </div>

            <div className="flex items-center gap-2">
              <Label htmlFor="statusFilter" className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">Filter Status:</Label>
              <select
                id="statusFilter"
                name="statusFilter"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="flex h-9 rounded-md border border-slate-300 bg-white px-3 py-1 text-sm text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <option value="ALL">All Statuses</option>
                {STATUS_OPTIONS.map(opt => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0 w-full min-w-0">
          {loading ? (
            <p className="text-center py-12 text-slate-400">Loading animals...</p>
          ) : filteredAnimals.length === 0 ? (
            <div className="m-5 text-center py-12 border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-xl bg-slate-50/50 dark:bg-slate-950/30">
              <h3 className="text-lg font-medium text-slate-800 dark:text-slate-100">
                {animals.length === 0 ? "No animals found" : "No matching animals"}
              </h3>
              <p className="text-slate-500 dark:text-slate-400 mt-1 text-sm">
                {animals.length === 0 ? "Get started by creating a new animal record." : "Try adjusting your search query or status filter."}
              </p>
              {animals.length === 0 && (
                <Button onClick={() => setShowAddModal(true)} className="mt-4 bg-emerald-600 hover:bg-emerald-500 text-white">
                  <Plus className="mr-2 h-4 w-4" /> Add Animal
                </Button>
              )}
            </div>
          ) : (
            <>
              {/* Mobile / Small Screen Card View */}
              <div className="divide-y divide-slate-200 dark:divide-slate-800 md:hidden">
                {filteredAnimals.map((animal) => (
                  <div key={animal.id} className="p-4 space-y-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {animal.image_url ? (
                          <img
                            src={animal.image_url}
                            alt={animal.animal_code}
                            className="h-12 w-12 rounded-xl object-cover border border-slate-300 dark:border-slate-700 shrink-0"
                          />
                        ) : (
                          <div className="h-12 w-12 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 flex items-center justify-center font-bold text-xs shrink-0 border border-emerald-300/40">
                            <Tractor className="h-6 w-6" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-extrabold text-base text-slate-900 dark:text-white">
                              Tag: {animal.animal_code}
                            </span>
                            <span className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold ${
                              animal.gender === "Female"
                                ? "bg-pink-100 text-pink-700 dark:bg-pink-900/40 dark:text-pink-300"
                                : "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300"
                            }`}>
                              {animal.gender === "Female" ? "♀ Female" : "♂ Male"}
                            </span>
                          </div>
                          <div className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                            {animal.species} • {animal.breed || "Standard"}
                          </div>
                          <button
                            type="button"
                            onClick={() => navigate(`/livestock/${animal.id}`)}
                            className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:underline"
                          >
                            <Syringe className="h-3 w-3" />
                            {injectionsByAnimal[animal.id]
                              ? `${injectionsByAnimal[animal.id].count} Naiturok • Huli: ${injectionsByAnimal[animal.id].latestName}`
                              : "Tingnan ang Profile / Mga Naiturok"}
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-8 px-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
                          onClick={() => navigate(`/livestock/${animal.id}`)}
                        >
                          Profile
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-rose-500"
                          onClick={() => setDeletingAnimal(animal)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                      <div className="flex items-center gap-3 text-slate-600 dark:text-slate-300">
                        <span>Age: <strong>{calculateAge(animal.birth_date)}</strong></span>
                        <span>•</span>
                        <span>Weight: <strong>{animal.weight ? `${animal.weight.toFixed(1)} kg` : "—"}</strong></span>
                      </div>

                      <select
                        value={animal.health_status || "Healthy"}
                        disabled={statusUpdatingId === animal.id}
                        onChange={(e) => handleQuickStatusChange(animal, e.target.value)}
                        className={`rounded-full border px-2.5 py-1 text-xs font-bold shadow-sm cursor-pointer focus:outline-none focus:ring-2 focus:ring-emerald-500/50 ${getStatusBadgeClass(animal.health_status)}`}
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
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Spacious 6-Column Table (100% visible without clipping) */}
              <div className="hidden md:block w-full overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs uppercase border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-300">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Animal Tag / Code</th>
                      <th className="px-4 py-3 font-semibold">Species, Breed &amp; Gender</th>
                      <th className="px-4 py-3 font-semibold">Age (DOB)</th>
                      <th className="px-4 py-3 font-semibold">Weight</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 text-right font-semibold">Action</th>
                    </tr>
                  </thead>
                  <tbody className="bg-white dark:bg-slate-900/80 divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredAnimals.map((animal) => (
                      <tr key={animal.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors">
                        <td className="px-4 py-3.5 font-semibold text-slate-900 dark:text-slate-100">
                          <div className="flex items-center gap-3">
                            {animal.image_url ? (
                              <img
                                src={animal.image_url}
                                alt={animal.animal_code}
                                className="h-10 w-10 rounded-lg object-cover border border-slate-300 dark:border-slate-700 shrink-0"
                              />
                            ) : (
                              <div className="h-10 w-10 rounded-lg bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 flex items-center justify-center font-bold text-xs shrink-0 border border-emerald-300/40">
                                <Tractor className="h-5 w-5" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <button
                                type="button"
                                onClick={() => navigate(`/livestock/${animal.id}`)}
                                className="font-bold text-slate-900 dark:text-white hover:text-emerald-600 dark:hover:text-emerald-400 text-left block"
                              >
                                {animal.animal_code}
                                {animal.animal_name && (
                                  <span className="ml-1.5 text-xs font-normal text-slate-500 dark:text-slate-400">
                                    ({animal.animal_name})
                                  </span>
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => navigate(`/livestock/${animal.id}`)}
                                className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline truncate max-w-[220px]"
                              >
                                <Syringe className="h-3 w-3 shrink-0" />
                                <span className="truncate">
                                  {injectionsByAnimal[animal.id]
                                    ? `${injectionsByAnimal[animal.id].count} Naiturok (${injectionsByAnimal[animal.id].latestName})`
                                    : "0 Naiturok • Buksan Profile"}
                                </span>
                              </button>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-slate-700 dark:text-slate-300">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-slate-900 dark:text-slate-100">{animal.species}</span>
                            <span className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold ${
                              animal.gender === "Female"
                                ? "bg-pink-100 text-pink-700 dark:bg-pink-900/40 dark:text-pink-300"
                                : "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300"
                            }`}>
                              {animal.gender === "Female" ? "♀ Female" : "♂ Male"}
                            </span>
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            {animal.breed || "Standard"}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap text-slate-700 dark:text-slate-300">
                          <div className="font-medium text-slate-900 dark:text-slate-100">
                            {calculateAge(animal.birth_date)}
                          </div>
                          {animal.birth_date && (
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              DOB: {new Date(animal.birth_date).toLocaleDateString()}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap font-semibold text-slate-800 dark:text-slate-200">
                          {animal.weight ? `${animal.weight.toFixed(1)} kg` : "—"}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <select
                              value={animal.health_status || "Healthy"}
                              disabled={statusUpdatingId === animal.id}
                              onChange={(e) => handleQuickStatusChange(animal, e.target.value)}
                              className={`rounded-full border px-2.5 py-1 text-xs font-bold shadow-sm cursor-pointer transition-all focus:outline-none focus:ring-2 focus:ring-emerald-500/50 ${getStatusBadgeClass(animal.health_status)}`}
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
                            {statusUpdatingId === animal.id && (
                              <span className="text-[10px] text-emerald-500 animate-pulse font-medium">Updating...</span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-8 px-2.5 font-semibold text-emerald-700 hover:text-emerald-900 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:text-white dark:hover:bg-slate-700"
                              onClick={() => navigate(`/livestock/${animal.id}`)}
                            >
                              Profile
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-rose-500 hover:text-rose-700 hover:bg-rose-50 dark:text-rose-400 dark:hover:text-rose-300 dark:hover:bg-rose-950/40"
                              title="Burahin ang animal record"
                              onClick={() => setDeletingAnimal(animal)}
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

      {/* Add Animal Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-lg p-6 shadow-2xl relative animate-in fade-in zoom-in duration-200 my-8">
            <button
              onClick={() => setShowAddModal(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-200"
              title="Close"
              aria-label="Close modal"
            >
              <X size={20} />
            </button>
            <h3 className="text-xl font-bold text-slate-100 mb-4">Add New Animal</h3>

            <form onSubmit={handleAddSubmit} className="space-y-4">
              {/* Picture Upload Field */}
              <div className="space-y-2 border border-slate-700/80 rounded-xl p-3 bg-slate-950/40">
                <Label htmlFor="animalPhoto" className="text-slate-200 font-medium text-sm flex items-center gap-1.5">
                  <Camera size={16} className="text-emerald-400" /> Animal Picture (Larawan)
                </Label>
                <div className="flex items-center gap-4">
                  {formData.image_url ? (
                    <div className="relative h-16 w-16 rounded-xl overflow-hidden border border-emerald-500/50 shrink-0">
                      <img src={formData.image_url} alt="Animal Preview" className="h-full w-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setFormData({ ...formData, image_url: "" })}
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
                      id="animalPhoto"
                      name="animalPhoto"
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoUpload}
                      disabled={isCompressing}
                      className="text-xs text-slate-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-emerald-600 file:text-white hover:file:bg-emerald-500 cursor-pointer"
                    />
                    <p className="text-[11px] text-slate-400 mt-1">
                      {isCompressing ? "Optimizing image..." : "Take photo or upload JPEG/PNG"}
                    </p>
                  </div>
                </div>
              </div>

              {/* Animal Code */}
              <div className="space-y-2">
                <Label htmlFor="animal_code" className="text-slate-200">Animal Code / Ear Tag *</Label>
                <Input
                  id="animal_code"
                  name="animal_code"
                  value={formData.animal_code}
                  onChange={handleInputChange}
                  required
                  placeholder="e.g. COW-001"
                  className="border-slate-600 bg-slate-800 text-white placeholder:text-slate-400"
                />
              </div>

              {/* Species & Breed */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="species" className="text-slate-200">Species *</Label>
                  <select
                    id="species"
                    name="species"
                    value={formData.species}
                    onChange={handleInputChange}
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
                  <Label htmlFor="breed" className="text-slate-200">Breed *</Label>
                  <Input
                    id="breed"
                    name="breed"
                    value={formData.breed}
                    onChange={handleInputChange}
                    required
                    placeholder="e.g. Angus, Boer, Duroc"
                    className="border-slate-600 bg-slate-800 text-white placeholder:text-slate-400"
                  />
                </div>
              </div>

              {/* Gender & Status */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="gender" className="text-slate-200">Gender *</Label>
                  <select
                    id="gender"
                    name="gender"
                    value={formData.gender}
                    onChange={handleInputChange}
                    required
                    className="flex h-10 w-full rounded-md border border-slate-600 bg-slate-800 px-3 py-2 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                  >
                    <option value="Male">Male (♂ Lalaki / Toro / Barako)</option>
                    <option value="Female">Female (♀ Babae / Inahing)</option>
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="health_status" className="text-slate-200">Status *</Label>
                  <select
                    id="health_status"
                    name="health_status"
                    value={formData.health_status}
                    onChange={handleInputChange}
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
                    <Label htmlFor="birth_date" className="text-slate-200">Date of Birth</Label>
                    {formData.birth_date && (
                      <span className="text-xs text-emerald-400 font-semibold">
                        {calculateAge(formData.birth_date)}
                      </span>
                    )}
                  </div>
                  <Input
                    id="birth_date"
                    name="birth_date"
                    type="date"
                    value={formData.birth_date}
                    onChange={handleInputChange}
                    className="border-slate-600 bg-slate-800 text-white"
                  />
                  {formData.birth_date && (
                    <p className="text-[11px] text-emerald-400/90 font-medium">
                      Calculated Age: {calculateAge(formData.birth_date)}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="weight" className="text-slate-200">Weight (Timbang in kg)</Label>
                  <div className="relative">
                    <Input
                      id="weight"
                      name="weight"
                      type="number"
                      step="0.1"
                      min="0"
                      value={formData.weight}
                      onChange={handleInputChange}
                      placeholder="e.g. 250.5"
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
                  onClick={() => setShowAddModal(false)}
                  className="border-slate-600 bg-slate-800 text-slate-100 hover:bg-slate-700"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isCompressing}
                  className="bg-emerald-600 hover:bg-emerald-500 font-semibold"
                >
                  Save Animal
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletingAnimal && (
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
                  Sigurado ka bang nais mong tanggalin si <strong className="text-slate-900 dark:text-white font-mono">{deletingAnimal.animal_code}</strong> ({deletingAnimal.species} - {deletingAnimal.breed || "Standard"})?
                </p>
                <div className="mt-3 p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 text-xs text-amber-800 dark:text-amber-300 space-y-1">
                  <p className="font-semibold flex items-center gap-1.5">
                    💡 Paalala:
                  </p>
                  <p>
                    Kung ang hayop ay <strong>naibenta na</strong> o <strong>namatay na</strong>, maaari mo ring palitan ang Status sa <strong>"Sold"</strong> o <strong>"Deceased"</strong> upang manatili ang kasaysayan nito sa database.
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
              <Button
                type="button"
                variant="outline"
                disabled={isDeleting}
                onClick={() => setDeletingAnimal(null)}
                className="border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Kanselahin
              </Button>
              <Button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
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
