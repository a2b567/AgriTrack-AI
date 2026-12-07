import { useState, useRef, useEffect } from "react"
import api from "@/services/api"
import { useNavigate, Link } from "react-router-dom"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { ScanBarcode, Loader2, X, Activity, Zap, AlertCircle, CheckCircle2, Plus } from "lucide-react"
import { Html5Qrcode } from "html5-qrcode"
import {
  startBestCamera,
  playScanSuccessSound,
  triggerHapticFeedback,
  safeStopScanner,
} from "@/lib/scannerUtils"

function QRScannerCard({
  isCameraOpen,
  setIsCameraOpen,
  isScanning,
  torchSupported,
  isTorchOn,
  toggleTorch,
}: {
  isCameraOpen: boolean
  setIsCameraOpen: (value: boolean) => void
  isScanning: boolean
  torchSupported: boolean
  isTorchOn: boolean
  toggleTorch: () => void
}) {
  return (
    <Card className="relative overflow-hidden rounded-2xl border border-blue-200 bg-white shadow-[0_0_0_1px_rgba(59,130,246,0.06),0_18px_40px_rgba(15,23,42,0.08)] dark:border-blue-500/30 dark:bg-slate-900 dark:shadow-[0_0_0_1px_rgba(59,130,246,0.1),0_18px_40px_rgba(2,6,23,0.35)]">
      <div className="absolute top-0 right-0 p-4 opacity-10 text-blue-400">
        <ScanBarcode size={120} />
      </div>
      <CardHeader className="relative z-10 pb-3">
        <CardTitle className="flex items-center gap-2 text-lg text-blue-700 dark:text-blue-300">
          <ScanBarcode className="text-blue-500 dark:text-blue-400" />
          QR &amp; Barcode Scanner
        </CardTitle>
        <CardDescription className="text-slate-600 dark:text-slate-400">
          High-speed motion scanner for restless animals. Point your camera at the ear tag QR code or barcode.
        </CardDescription>
      </CardHeader>
      <CardContent className="relative z-10 flex flex-col items-center justify-center py-10 px-5">
        <div className="mb-6 flex h-36 w-36 items-center justify-center rounded-2xl border-4 border-dashed border-blue-300 bg-slate-100 text-blue-500 dark:border-blue-400/80 dark:bg-slate-950/60 dark:text-blue-300">
          {isScanning ? <Loader2 size={48} className="animate-spin" /> : <ScanBarcode size={52} />}
        </div>
        <Button
          className="w-full max-w-md h-12 bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-900/15 dark:shadow-blue-950/30 font-semibold text-base"
          onClick={() => setIsCameraOpen(true)}
          disabled={isScanning}
        >
          {isScanning ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Processing Scan...
            </>
          ) : (
            "Open High-Speed Camera"
          )}
        </Button>
      </CardContent>

      {isCameraOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-800 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl animate-in fade-in zoom-in duration-200 relative">
            <div className="flex justify-between items-center p-4 border-b dark:border-slate-700 bg-slate-50 dark:bg-slate-900">
              <div>
                <h3 className="font-bold text-slate-800 dark:text-white flex items-center gap-2 text-sm sm:text-base">
                  <ScanBarcode className="text-blue-600 h-5 w-5" />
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
                  onClick={() => setIsCameraOpen(false)}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 p-1.5 bg-white dark:bg-slate-800 rounded-lg shadow-sm border dark:border-slate-700 transition-colors"
                  title="Close"
                >
                  <X size={18} />
                </button>
              </div>
            </div>
            <div className="p-4 bg-black">
              <div id="reader" className="w-full rounded-xl overflow-hidden bg-black text-white"></div>
            </div>
            <div className="p-3 text-center text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900 border-t dark:border-slate-700">
              Mabilis na pag-scan kahit malikot ang hayop. Tutok lang sa ear tag (QR / Barcode).
            </div>
          </div>
        </div>
      )}
    </Card>
  )
}

export default function Scanner() {
  const navigate = useNavigate()
  const [actionType, setActionType] = useState("profile")
  const [location, setLocation] = useState("Main Gate")

  const [isScanning, setIsScanning] = useState(false)
  const [isCameraOpen, setIsCameraOpen] = useState(false)
  const [isTorchOn, setIsTorchOn] = useState(false)
  const [torchSupported, setTorchSupported] = useState(false)
  const [scanFeedback, setScanFeedback] = useState<{
    type: "success" | "error"
    message: string
    code?: string
  } | null>(null)
  const scannerRef = useRef<Html5Qrcode | null>(null)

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
    const html5QrCode = new Html5Qrcode("reader", {
      experimentalFeatures: {
        useBarCodeDetectorIfSupported: true,
      },
      verbose: false,
    })
    scannerRef.current = html5QrCode

    const onScanSuccess = (decodedText: string) => {
      playScanSuccessSound()
      triggerHapticFeedback()
      safeStopScanner(html5QrCode).then(() => {
        scannerRef.current = null
        setIsTorchOn(false)
        setTorchSupported(false)
        setIsCameraOpen(false)
        processScan(decodedText)
      })
    }

    const startCamera = async () => {
      try {
        await startBestCamera(html5QrCode, onScanSuccess)
      } catch (err) {
        console.error("Camera start completely failed:", err)
        if (!isCancelled) {
          setScanFeedback({
            type: "error",
            message:
              "Hindi mabuksan ang camera. Pakitiyak na pinayagan ang camera access sa iyong browser (pindutin ang lock icon sa browser URL bar).",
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

  const processScan = async (scannedValue: string) => {
    const cleanCode = scannedValue.trim()
    if (!cleanCode) return

    setIsScanning(true)
    setScanFeedback(null)

    try {
      const res = await api.get(`/livestock/rfid/${encodeURIComponent(cleanCode)}`)
      if (res.data && res.data.id) {
        setScanFeedback({
          type: "success",
          message: `Nahanap ang hayop: Code ${res.data.animal_code} (${res.data.species})`,
          code: cleanCode,
        })
        if (actionType === "profile") {
          navigate(`/livestock/${res.data.id}`)
        } else if (actionType === "medicine") {
          navigate(`/vaccinations?animal_id=${res.data.id}`)
        } else {
          await api.post("/activities/", {
            animal_id: res.data.id,
            rfid_number: cleanCode,
            activity_type: actionType,
            location: location,
          })
          setScanFeedback({
            type: "success",
            message: `Matagumpay na naitala ang activity '${actionType}' para kay ${res.data.animal_code} sa ${location}.`,
            code: cleanCode,
          })
        }
      }
    } catch {
      setScanFeedback({
        type: "error",
        message: `Hindi nahanap ang Ear Tag / Code "${cleanCode}" sa talaan ng livestock.`,
        code: cleanCode,
      })
    } finally {
      setIsScanning(false)
    }
  }

  return (
    <div className="space-y-6 w-full min-w-0 pb-12 relative">
      <div className="pb-1">
        <h2 className="text-2xl font-bold text-slate-900 dark:text-white">QR &amp; Barcode Activity Scanner</h2>
        <p className="text-slate-600 dark:text-slate-400">
          Scan animal ear tag QR codes or barcodes using your camera to log activities or view profiles.
        </p>
      </div>

      <Card className="rounded-2xl border border-indigo-200 bg-white shadow-[0_0_0_1px_rgba(99,102,241,0.06),0_18px_40px_rgba(15,23,42,0.08)] dark:border-indigo-500/30 dark:bg-slate-900 dark:shadow-[0_0_0_1px_rgba(99,102,241,0.1),0_18px_40px_rgba(2,6,23,0.35)]">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg text-indigo-700 dark:text-indigo-300">
            <Activity className="text-indigo-500 dark:text-indigo-400" />
            Scan Action Configuration
          </CardTitle>
          <CardDescription className="text-slate-600 dark:text-slate-400">
            Select what should happen when an ear tag QR code or barcode is scanned.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4 p-5">
          <div className="space-y-2">
            <Label htmlFor="actionType" className="text-slate-700 dark:text-slate-300">
              Action on Scan
            </Label>
            <select
              id="actionType"
              name="actionType"
              value={actionType}
              onChange={(e) => setActionType(e.target.value)}
              className="flex h-10 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-50"
              aria-label="Action on scan"
              title="Action on scan"
            >
              <option value="profile" className="bg-white text-slate-900 dark:bg-slate-800 dark:text-slate-50">
                View Animal Profile
              </option>
              <option value="medicine" className="bg-white text-slate-900 dark:bg-slate-800 dark:text-slate-50">
                Give Medicine / Health Treatment
              </option>
              <option value="Feeding" className="bg-white text-slate-900 dark:bg-slate-800 dark:text-slate-50">
                Log: Feeding
              </option>
              <option value="Vaccination" className="bg-white text-slate-900 dark:bg-slate-800 dark:text-slate-50">
                Log: Vaccination
              </option>
              <option value="Health Checkup" className="bg-white text-slate-900 dark:bg-slate-800 dark:text-slate-50">
                Log: Health Checkup
              </option>
              <option value="Barn Entry" className="bg-white text-slate-900 dark:bg-slate-800 dark:text-slate-50">
                Log: Barn Entry
              </option>
              <option value="Barn Exit" className="bg-white text-slate-900 dark:bg-slate-800 dark:text-slate-50">
                Log: Barn Exit
              </option>
            </select>
          </div>
          {actionType !== "profile" && actionType !== "medicine" && (
            <div className="space-y-2">
              <Label htmlFor="location" className="text-slate-700 dark:text-slate-300">
                Location
              </Label>
              <select
                id="location"
                name="location"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="flex h-10 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-50"
                aria-label="Location"
                title="Location"
              >
                <option value="Main Gate" className="bg-white text-slate-900 dark:bg-slate-800 dark:text-slate-50">
                  Main Gate
                </option>
                <option value="Barn A" className="bg-white text-slate-900 dark:bg-slate-800 dark:text-slate-50">
                  Barn A
                </option>
                <option value="Barn B" className="bg-white text-slate-900 dark:bg-slate-800 dark:text-slate-50">
                  Barn B
                </option>
                <option value="Feeding Area" className="bg-white text-slate-900 dark:bg-slate-800 dark:text-slate-50">
                  Feeding Area
                </option>
                <option value="Clinic" className="bg-white text-slate-900 dark:bg-slate-800 dark:text-slate-50">
                  Clinic
                </option>
              </select>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Live Scan Result Banner */}
      {scanFeedback && (
        <div
          className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-in fade-in duration-200 shadow-sm ${
            scanFeedback.type === "success"
              ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-200"
              : "bg-rose-500/10 border-rose-500/30 text-rose-800 dark:text-rose-200"
          }`}
        >
          <div className="flex items-start sm:items-center gap-3">
            {scanFeedback.type === "success" ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-500 shrink-0 mt-0.5 sm:mt-0" />
            ) : (
              <AlertCircle className="h-5 w-5 text-rose-500 shrink-0 mt-0.5 sm:mt-0" />
            )}
            <div>
              <p className="text-sm font-semibold">{scanFeedback.message}</p>
              {scanFeedback.type === "error" && (
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Wala pang nakarehistrong hayop sa sistemang ito na may ganitong ear tag code.
                </p>
              )}
            </div>
          </div>
          {scanFeedback.type === "error" && scanFeedback.code && (
            <Link
              to={`/livestock?code=${encodeURIComponent(scanFeedback.code)}`}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold shrink-0 shadow-md transition-colors"
            >
              <Plus className="h-4 w-4" /> Irehistro si Tag {scanFeedback.code} &rarr;
            </Link>
          )}
        </div>
      )}

      <QRScannerCard
        isCameraOpen={isCameraOpen}
        setIsCameraOpen={setIsCameraOpen}
        isScanning={isScanning}
        torchSupported={torchSupported}
        isTorchOn={isTorchOn}
        toggleTorch={toggleTorch}
      />
    </div>
  )
}
