export function calculateAge(birthDateStr?: string | null): string {
  if (!birthDateStr) return "N/A"
  const birthDate = new Date(birthDateStr)
  if (isNaN(birthDate.getTime())) return "N/A"

  const now = new Date()
  let years = now.getFullYear() - birthDate.getFullYear()
  let months = now.getMonth() - birthDate.getMonth()
  let days = now.getDate() - birthDate.getDate()

  if (days < 0) {
    months--
    const prevMonthLastDay = new Date(now.getFullYear(), now.getMonth(), 0).getDate()
    days += prevMonthLastDay
  }
  if (months < 0) {
    years--
    months += 12
  }

  if (years < 0) return "Just born"

  if (years === 0 && months === 0) {
    const diffTime = Math.max(0, now.getTime() - birthDate.getTime())
    const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24))
    if (diffDays <= 0) return "Just born"
    return diffDays === 1 ? "1 day old" : `${diffDays} days old`
  }

  if (years === 0) {
    const monthText = months === 1 ? "1 mo" : `${months} mos`
    return days > 0 ? `${monthText} ${days}d old` : `${monthText} old`
  }

  if (months === 0) {
    return years === 1 ? "1 yr old" : `${years} yrs old`
  }

  return `${years} ${years === 1 ? "yr" : "yrs"} ${months} ${months === 1 ? "mo" : "mos"} old`
}

export const STATUS_OPTIONS = [
  { value: "Healthy", label: "Healthy (Malusog)" },
  { value: "For Breeding", label: "For Breeding (Palahian)" },
  { value: "Pregnant", label: "Pregnant (Buntis)" },
  { value: "Barako", label: "Barako (Breeding Male / Sire)" },
  { value: "Bisiro", label: "Bisiro (Young / Calf)" },
  { value: "Nagpapasuso", label: "Nagpapasuso (Lactating / Nursing)" },
  { value: "Pambenta", label: "Pambenta (For Sale / Market)" },
  { value: "Sick", label: "Sick (May Sakit)" },
  { value: "Under Treatment", label: "Under Treatment (Ginagamot)" },
  { value: "Sold", label: "Sold (Naibenta na)" },
  { value: "Deceased", label: "Deceased (Dead / Namatay na)" },
] as const

export function getStatusBadgeClass(status?: string): string {
  switch (status?.toLowerCase()) {
    case "for breeding":
      return "border-blue-500/40 bg-blue-100 text-blue-800 dark:border-blue-500/50 dark:bg-blue-500/20 dark:text-blue-200"
    case "pregnant":
      return "border-purple-500/40 bg-purple-100 text-purple-800 dark:border-purple-500/50 dark:bg-purple-500/20 dark:text-purple-200"
    case "barako":
      return "border-amber-500/40 bg-amber-100 text-amber-800 dark:border-amber-500/50 dark:bg-amber-500/20 dark:text-amber-200"
    case "bisiro":
      return "border-cyan-500/40 bg-cyan-100 text-cyan-800 dark:border-cyan-500/50 dark:bg-cyan-500/20 dark:text-cyan-200"
    case "nagpapasuso":
      return "border-pink-500/40 bg-pink-100 text-pink-800 dark:border-pink-500/50 dark:bg-pink-500/20 dark:text-pink-200"
    case "pambenta":
      return "border-yellow-500/40 bg-yellow-100 text-yellow-800 dark:border-yellow-500/50 dark:bg-yellow-500/20 dark:text-yellow-200"
    case "sick":
      return "border-rose-500/40 bg-rose-100 text-rose-800 dark:border-rose-500/50 dark:bg-rose-500/20 dark:text-rose-200"
    case "under treatment":
      return "border-orange-500/40 bg-orange-100 text-orange-800 dark:border-orange-500/50 dark:bg-orange-500/20 dark:text-orange-200"
    case "sold":
      return "border-indigo-500/40 bg-indigo-100 text-indigo-800 dark:border-indigo-500/50 dark:bg-indigo-500/20 dark:text-indigo-200 font-bold"
    case "deceased":
    case "dead":
    case "namatay":
      return "border-slate-400 bg-slate-200 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 font-medium"
    default:
      return "border-emerald-500/40 bg-emerald-100 text-emerald-800 dark:border-emerald-500/50 dark:bg-emerald-500/20 dark:text-emerald-200"
  }
}

export function compressImageFile(file: File, maxWidth = 800, maxHeight = 800, quality = 0.8): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = (e) => {
      const img = new Image()
      img.onload = () => {
        let width = img.width
        let height = img.height

        if (width > height) {
          if (width > maxWidth) {
            height = Math.round((height * maxWidth) / width)
            width = maxWidth
          }
        } else {
          if (height > maxHeight) {
            width = Math.round((width * maxHeight) / height)
            height = maxHeight
          }
        }

        const canvas = document.createElement("canvas")
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext("2d")
        if (!ctx) {
          resolve(e.target?.result as string)
          return
        }

        ctx.drawImage(img, 0, 0, width, height)
        const compressedDataUrl = canvas.toDataURL("image/jpeg", quality)
        resolve(compressedDataUrl)
      }
      img.onerror = () => reject(new Error("Failed to load image"))
      img.src = e.target?.result as string
    }
    reader.onerror = () => reject(new Error("Failed to read image file"))
    reader.readAsDataURL(file)
  })
}
