import { Html5Qrcode } from "html5-qrcode"

// Audio chime feedback using Web Audio API
export function playScanSuccessSound() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return
    const audioCtx = new AudioCtx()
    const osc = audioCtx.createOscillator()
    const gain = audioCtx.createGain()

    osc.type = "sine"
    // Two-tone cheerful beep: A5 -> E6
    osc.frequency.setValueAtTime(880, audioCtx.currentTime)
    osc.frequency.exponentialRampToValueAtTime(1320, audioCtx.currentTime + 0.1)

    gain.gain.setValueAtTime(0.25, audioCtx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.12)

    osc.connect(gain)
    gain.connect(audioCtx.destination)

    osc.start()
    osc.stop(audioCtx.currentTime + 0.12)
  } catch {
    // Silently ignore if audio context is blocked
  }
}

// Haptic vibration feedback for mobile devices
export function triggerHapticFeedback() {
  if (typeof navigator !== "undefined" && navigator.vibrate) {
    try {
      navigator.vibrate([70, 35, 70])
    } catch {
      // Ignore vibration error
    }
  }
}

// High-speed motion camera configuration for restless animals
export const FAST_SCAN_CONFIG = {
  fps: 25, // 25 frames per second for high-motion capture
  qrbox: (viewfinderWidth: number, viewfinderHeight: number) => {
    // Wide detection area (85% of screen) so moving tags anywhere in view are caught instantly
    const minEdge = Math.min(viewfinderWidth, viewfinderHeight)
    const size = Math.max(260, Math.floor(minEdge * 0.85))
    return { width: size, height: size }
  },
  aspectRatio: 1.0,
  disableFlip: false,
}

// Smart multi-tier camera starter that works seamlessly across mobile back cameras and desktop webcams
export async function startBestCamera(
  html5QrCode: Html5Qrcode,
  onSuccess: (decodedText: string) => void,
  onError?: (errorMessage: string) => void
): Promise<void> {
  const errHandler = onError || (() => {})

  // Tier 1: Check available cameras through getCameras()
  try {
    const cameras = await Html5Qrcode.getCameras()
    if (cameras && cameras.length > 0) {
      // Prefer rear/environment camera on phones, or default webcam on laptops/PCs
      const backCam = cameras.find((c) =>
        /back|rear|environment|likod|secondary/i.test(c.label)
      )
      const targetCam = backCam || cameras[0]
      await html5QrCode.start(
        targetCam.id,
        FAST_SCAN_CONFIG,
        onSuccess,
        errHandler
      )
      return
    }
  } catch (err) {
    console.warn("Html5Qrcode.getCameras() unavailable or restricted, proceeding to constraints:", err)
  }

  // Tier 2: Try facingMode: "environment" (standard for mobile devices)
  try {
    await html5QrCode.start(
      { facingMode: "environment" },
      FAST_SCAN_CONFIG,
      onSuccess,
      errHandler
    )
    return
  } catch (envErr) {
    console.warn("facingMode: environment failed, falling back to user/webcam:", envErr)
  }

  // Tier 3: Try facingMode: "user" (standard for laptop/desktop webcams)
  await html5QrCode.start(
    { facingMode: "user" },
    FAST_SCAN_CONFIG,
    onSuccess,
    errHandler
  )
}

// Safely stops and clears an Html5Qrcode instance without throwing exceptions
export async function safeStopScanner(scanner: any): Promise<void> {
  if (!scanner) return
  try {
    const isScanning = typeof scanner.isScanning === "boolean" ? scanner.isScanning : false
    if (isScanning) {
      await scanner.stop()
    }
  } catch (err) {
    // Gracefully ignore "Cannot stop, scanner is not running or paused." or aborted streams
    console.warn("safeStopScanner suppressed stop error:", err)
  }
  try {
    scanner.clear()
  } catch {
    // Gracefully ignore clear errors
  }
}
