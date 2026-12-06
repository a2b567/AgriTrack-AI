import { useState, useEffect, useRef, useCallback } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { useNavigate, useSearchParams } from "react-router-dom"
import { initializeApp, getApps } from "firebase/app"
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from "firebase/auth"
import api from "@/services/api"
import { SYSTEM_VERSION } from "@/config/version"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Tractor,
  ArrowRight,
  Leaf,
  Eye,
  EyeOff,
  ShieldCheck,
  X,
  Loader2,
  CheckCircle2,
  AlertCircle,
  KeyRound,
  Mail,
  Send,
} from "lucide-react"

declare global {
  interface Window {
    grecaptcha?: {
      ready: (cb: () => void) => void
      render: (
        container: HTMLElement,
        parameters: {
          sitekey: string
          theme?: "light" | "dark"
          size?: "normal" | "compact"
          callback?: (token: string) => void
          "expired-callback"?: () => void
          "error-callback"?: () => void
        }
      ) => number
      reset: (widgetId?: number) => void
    }
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string
            scope: string
            callback: (response: { access_token?: string; error?: string; error_description?: string }) => void
            error_callback?: (err: { type?: string; message?: string }) => void
          }) => {
            requestAccessToken: (overrideConfig?: { prompt?: string }) => void
          }
        }
      }
    }
  }
}

const DEFAULT_RECAPTCHA_TEST_SITE_KEY = "6LeIxAcTAAAAAJcZVRqyHh71UMIEGNQ_MXjiZKhI"

const loginSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
})

type LoginFormValues = z.infer<typeof loginSchema>

interface FirebasePublicConfig {
  api_key: string
  auth_domain: string
  project_id: string
  app_id: string
}

interface AuthConfig {
  google_client_id: string
  google_enabled: boolean
  firebase_enabled: boolean
  firebase_config?: FirebasePublicConfig
  recaptcha_site_key: string
  recaptcha_is_test_key: boolean
}

interface PendingGoogleAuth {
  firebaseIdToken?: string
  accessToken?: string
  email?: string
  name?: string
  picture?: string
}

function getFirebaseAuthInstance(cfg: FirebasePublicConfig) {
  const appName = "agritrack-google-auth"
  const existing = getApps().find((a) => a.name === appName)
  const app =
    existing ||
    initializeApp(
      {
        apiKey: cfg.api_key,
        authDomain: cfg.auth_domain,
        projectId: cfg.project_id,
        appId: cfg.app_id,
      },
      appName
    )
  return getAuth(app)
}

function loadExternalScript(src: string, id: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.getElementById(id) as HTMLScriptElement | null
    if (existing) {
      if (existing.getAttribute("data-loaded") === "true") {
        resolve()
        return
      }
      existing.addEventListener("load", () => resolve(), { once: true })
      existing.addEventListener("error", () => reject(new Error(`Failed to load ${src}`)), { once: true })
      return
    }
    const script = document.createElement("script")
    script.id = id
    script.src = src
    script.async = true
    script.defer = true
    script.onload = () => {
      script.setAttribute("data-loaded", "true")
      resolve()
    }
    script.onerror = () => reject(new Error(`Failed to load ${src}`))
    document.head.appendChild(script)
  })
}

function GoogleLogo({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
      />
    </svg>
  )
}

export default function Login() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [showPassword, setShowPassword] = useState(false)
  const [authError, setAuthError] = useState<string | null>(null)
  const [authSuccess, setAuthSuccess] = useState<string | null>(null)
  const [isAuthenticating, setIsAuthenticating] = useState(false)

  // Runtime config from /api/v1/auth/config
  const [configLoaded, setConfigLoaded] = useState(false)
  const [authConfig, setAuthConfig] = useState<AuthConfig>({
    google_client_id: import.meta.env.VITE_GOOGLE_CLIENT_ID || "",
    google_enabled: Boolean(import.meta.env.VITE_GOOGLE_CLIENT_ID || import.meta.env.VITE_FIREBASE_API_KEY),
    firebase_enabled: Boolean(
      import.meta.env.VITE_FIREBASE_API_KEY &&
        import.meta.env.VITE_FIREBASE_AUTH_DOMAIN &&
        import.meta.env.VITE_FIREBASE_PROJECT_ID
    ),
    firebase_config: import.meta.env.VITE_FIREBASE_API_KEY
      ? {
          api_key: import.meta.env.VITE_FIREBASE_API_KEY || "",
          auth_domain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "",
          project_id: import.meta.env.VITE_FIREBASE_PROJECT_ID || "",
          app_id: import.meta.env.VITE_FIREBASE_APP_ID || "",
        }
      : undefined,
    recaptcha_site_key: import.meta.env.VITE_RECAPTCHA_SITE_KEY || DEFAULT_RECAPTCHA_TEST_SITE_KEY,
    recaptcha_is_test_key: !import.meta.env.VITE_RECAPTCHA_SITE_KEY,
  })

  // reCAPTCHA v2 Popup Modal State (Popup 2 — strictly separate from Google Account popup)
  const [isGooglePopupOpen, setIsGooglePopupOpen] = useState(false)
  const [showCaptchaModal, setShowCaptchaModal] = useState(false)
  const [pendingAction, setPendingAction] = useState<"email" | "google" | "forgot" | null>(null)
  const [pendingCredentials, setPendingCredentials] = useState<LoginFormValues | null>(null)
  const [pendingGoogleAuth, setPendingGoogleAuth] = useState<PendingGoogleAuth | null>(null)
  const [captchaToken, setCaptchaToken] = useState<string>("")
  const [captchaLoading, setCaptchaLoading] = useState<boolean>(false)
  const [captchaError, setCaptchaError] = useState<string | null>(null)

  // Forgot Password SMTP Modal State
  const [showForgotModal, setShowForgotModal] = useState(false)
  const [forgotStep, setForgotStep] = useState<"request" | "reset">("request")
  const [forgotEmail, setForgotEmail] = useState("")
  const [resetCode, setResetCode] = useState("")
  const [resetNewPassword, setResetNewPassword] = useState("")
  const [resetConfirmPassword, setResetConfirmPassword] = useState("")
  const [showResetPassword, setShowResetPassword] = useState(false)
  const [forgotLoading, setForgotLoading] = useState(false)
  const [forgotError, setForgotError] = useState<string | null>(null)
  const [forgotSuccess, setForgotSuccess] = useState<string | null>(null)

  const captchaContainerRef = useRef<HTMLDivElement | null>(null)
  const captchaWidgetIdRef = useRef<number | null>(null)
  const submittingCaptchaRef = useRef<boolean>(false)

  const {
    register,
    handleSubmit,
    getValues,
    setValue,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
  })

  // Auto-open Reset Password modal when arriving from email link (?reset_email=...&reset_code=...)
  useEffect(() => {
    const emailParam = searchParams.get("reset_email")
    const codeParam = searchParams.get("reset_code")
    if (emailParam) {
      setForgotEmail(emailParam)
      setResetCode(codeParam || "")
      setForgotStep("reset")
      setForgotError(null)
      setForgotSuccess("Ilagay ang iyong bagong password sa ibaba upang tapusin ang pag-reset.")
      setShowForgotModal(true)
      setSearchParams({}, { replace: true })
    }
  }, [searchParams, setSearchParams])

  // Fetch public auth config & preload Google scripts
  useEffect(() => {
    let active = true
    api
      .get("/auth/config")
      .then((res) => {
        if (!active || !res.data) return
        const fbCfg: FirebasePublicConfig | undefined =
          res.data.firebase_config && res.data.firebase_config.api_key
            ? {
                api_key: res.data.firebase_config.api_key,
                auth_domain: res.data.firebase_config.auth_domain,
                project_id: res.data.firebase_config.project_id,
                app_id: res.data.firebase_config.app_id || "",
              }
            : undefined
        const fbEnabled = Boolean(res.data.firebase_enabled && fbCfg?.api_key)
        setAuthConfig({
          google_client_id: res.data.google_client_id || import.meta.env.VITE_GOOGLE_CLIENT_ID || "",
          google_enabled: Boolean(res.data.google_enabled || fbEnabled || import.meta.env.VITE_GOOGLE_CLIENT_ID),
          firebase_enabled: fbEnabled,
          firebase_config: fbCfg,
          recaptcha_site_key:
            res.data.recaptcha_site_key || import.meta.env.VITE_RECAPTCHA_SITE_KEY || DEFAULT_RECAPTCHA_TEST_SITE_KEY,
          recaptcha_is_test_key: Boolean(res.data.recaptcha_is_test_key),
        })
        if (fbEnabled && fbCfg) {
          // Pre-initialize Firebase Auth app cleanly so popup click is 100% synchronous
          try {
            getFirebaseAuthInstance(fbCfg)
          } catch {
            // Ignore preload errors; handled on user click
          }
        }
      })
      .catch(() => {
        // Fallback to default config silently
      })
      .finally(() => {
        if (active) setConfigLoaded(true)
      })

    loadExternalScript("https://www.google.com/recaptcha/api.js?render=explicit", "google-recaptcha-v2-script").catch(
      () => {}
    )
    loadExternalScript("https://accounts.google.com/gsi/client", "google-gsi-client-script").catch(() => {})

    return () => {
      active = false
    }
  }, [])

  const completeEmailLogin = useCallback(
    async (creds: LoginFormValues, token: string) => {
      if (submittingCaptchaRef.current) return
      submittingCaptchaRef.current = true
      setIsAuthenticating(true)
      setAuthError(null)
      setCaptchaError(null)
      try {
        const response = await api.post("/auth/login", {
          email: creds.email,
          password: creds.password,
          recaptcha_token: token,
        })
        localStorage.setItem("token", response.data.token)
        localStorage.setItem("user", JSON.stringify(response.data.user))
        setShowCaptchaModal(false)
        navigate("/dashboard")
      } catch (error: any) {
        console.error("Login failed", error)
        const msg =
          error.response?.data?.error ||
          (error.response?.status === 401
            ? "Invalid email or password"
            : "Failed to connect to the server. Please try again.")
        setAuthError(msg)
        setShowCaptchaModal(false)
      } finally {
        submittingCaptchaRef.current = false
        setIsAuthenticating(false)
      }
    },
    [navigate]
  )

  const completeGoogleLogin = useCallback(
    async (googleAuth: PendingGoogleAuth, token: string) => {
      if (submittingCaptchaRef.current) return
      submittingCaptchaRef.current = true
      setIsAuthenticating(true)
      setAuthError(null)
      setCaptchaError(null)
      try {
        const response = await api.post("/auth/google", {
          firebase_id_token: googleAuth.firebaseIdToken || undefined,
          access_token: googleAuth.accessToken || undefined,
          recaptcha_token: token,
        })
        localStorage.setItem("token", response.data.token)
        localStorage.setItem("user", JSON.stringify(response.data.user))
        if (authConfig.firebase_enabled && authConfig.firebase_config?.api_key) {
          try {
            signOut(getFirebaseAuthInstance(authConfig.firebase_config)).catch(() => {})
          } catch {
            // Ignore cleanup error
          }
        }
        setShowCaptchaModal(false)
        setPendingGoogleAuth(null)
        navigate("/dashboard")
      } catch (err: any) {
        console.error("Google sign-in backend verification failed", err)
        const msg = err.response?.data?.error || "Failed to sign in with Google account."
        setAuthError(msg)
        setShowCaptchaModal(false)
        setPendingGoogleAuth(null)
      } finally {
        submittingCaptchaRef.current = false
        setIsAuthenticating(false)
      }
    },
    [authConfig.firebase_config, authConfig.firebase_enabled, navigate]
  )

  const completeForgotPasswordRequest = useCallback(async (emailAddr: string, token: string) => {
    if (submittingCaptchaRef.current) return
    submittingCaptchaRef.current = true
    setIsAuthenticating(true)
    setForgotLoading(true)
    setForgotError(null)
    setForgotSuccess(null)
    setCaptchaError(null)
    try {
      const response = await api.post("/auth/forgot-password", {
        email: emailAddr.trim(),
        recaptcha_token: token,
      })
      setShowCaptchaModal(false)
      setForgotStep("reset")
      setForgotSuccess(
        response.data?.message ||
          "Naipadala na ang 6-digit verification code sa iyong email! Pakisuri ang iyong Inbox o Spam folder."
      )
    } catch (err: any) {
      console.error("Forgot password request failed", err)
      const msg =
        err.response?.data?.error || "Hindi maipadala ang reset email ngayon. Pakisubukang muli."
      setShowCaptchaModal(false)
      setForgotError(msg)
    } finally {
      submittingCaptchaRef.current = false
      setIsAuthenticating(false)
      setForgotLoading(false)
    }
  }, [])

  // Render Google reCAPTCHA v2 Checkbox widget whenever the popup modal opens
  useEffect(() => {
    if (!showCaptchaModal) {
      captchaWidgetIdRef.current = null
      submittingCaptchaRef.current = false
      return
    }

    let cancelled = false
    setCaptchaToken("")
    setCaptchaError(null)
    setCaptchaLoading(true)

    const mountWidget = () => {
      if (cancelled || !captchaContainerRef.current) return
      if (!window.grecaptcha || typeof window.grecaptcha.ready !== "function") {
        setCaptchaLoading(false)
        setCaptchaError("Hindi ma-load ang Google reCAPTCHA v2. Pakisuri ang iyong internet connection at subukang muli.")
        return
      }

      window.grecaptcha.ready(() => {
        if (cancelled || !captchaContainerRef.current || !window.grecaptcha) return
        // Clear any old rendered iframe inside container
        captchaContainerRef.current.innerHTML = ""
        try {
          const widgetId = window.grecaptcha.render(captchaContainerRef.current, {
            sitekey: authConfig.recaptcha_site_key || DEFAULT_RECAPTCHA_TEST_SITE_KEY,
            theme: "dark",
            callback: (token: string) => {
              if (cancelled) return
              setCaptchaToken(token)
              setCaptchaError(null)
              // Automatically complete login once reCAPTCHA v2 is verified!
              if (pendingAction === "email" && pendingCredentials) {
                setTimeout(() => {
                  if (!cancelled) {
                    completeEmailLogin(pendingCredentials, token)
                  }
                }, 350)
              } else if (pendingAction === "google" && pendingGoogleAuth) {
                setTimeout(() => {
                  if (!cancelled) {
                    completeGoogleLogin(pendingGoogleAuth, token)
                  }
                }, 350)
              } else if (pendingAction === "forgot" && forgotEmail) {
                setTimeout(() => {
                  if (!cancelled) {
                    completeForgotPasswordRequest(forgotEmail, token)
                  }
                }, 350)
              }
            },
            "expired-callback": () => {
              if (cancelled) return
              setCaptchaToken("")
              setCaptchaError("Nag-expire na ang reCAPTCHA. Paki-check muli ang kahon.")
            },
            "error-callback": () => {
              if (cancelled) return
              setCaptchaToken("")
              setCaptchaError("Nagkaroon ng error sa Google reCAPTCHA. Pakisubukang muli.")
            },
          })
          captchaWidgetIdRef.current = widgetId
          setCaptchaLoading(false)
        } catch (err) {
          console.error("reCAPTCHA render error:", err)
          setCaptchaLoading(false)
          setCaptchaError("Hindi maipakita ang reCAPTCHA widget. Paki-refresh ang pahina.")
        }
      })
    }

    loadExternalScript("https://www.google.com/recaptcha/api.js?render=explicit", "google-recaptcha-v2-script")
      .then(() => {
        // Poll briefly for grecaptcha object readiness
        let attempts = 0
        const waitForGrecaptcha = () => {
          if (cancelled) return
          if (window.grecaptcha && typeof window.grecaptcha.ready === "function") {
            mountWidget()
          } else if (attempts < 30) {
            attempts++
            setTimeout(waitForGrecaptcha, 150)
          } else {
            setCaptchaLoading(false)
            setCaptchaError("Hindi nag-respond ang Google reCAPTCHA script.")
          }
        }
        waitForGrecaptcha()
      })
      .catch(() => {
        if (!cancelled) {
          setCaptchaLoading(false)
          setCaptchaError("Hindi ma-load ang Google reCAPTCHA v2 script. Pakisuri ang iyong internet connection.")
        }
      })

    return () => {
      cancelled = true
    }
  }, [
    showCaptchaModal,
    authConfig.recaptcha_site_key,
    pendingAction,
    pendingCredentials,
    pendingGoogleAuth,
    forgotEmail,
    completeEmailLogin,
    completeGoogleLogin,
    completeForgotPasswordRequest,
  ])

  // Step 1 (Email Login): Validate fields -> open separate reCAPTCHA v2 popup
  const onSubmit = (data: LoginFormValues) => {
    setAuthError(null)
    setAuthSuccess(null)
    setPendingGoogleAuth(null)
    setPendingCredentials(data)
    setPendingAction("email")
    setShowCaptchaModal(true)
  }

  // Open Forgot Password Modal
  const handleOpenForgotModal = (e: React.MouseEvent) => {
    e.preventDefault()
    setAuthError(null)
    setAuthSuccess(null)
    const typedEmail = (getValues("email") || "").trim()
    if (typedEmail && !forgotEmail) {
      setForgotEmail(typedEmail)
    }
    setForgotStep("request")
    setForgotError(null)
    setForgotSuccess(null)
    setResetCode("")
    setResetNewPassword("")
    setResetConfirmPassword("")
    setShowForgotModal(true)
  }

  // Step 1 of Forgot Password -> Validate email, then open reCAPTCHA v2 popup
  const handleRequestResetCode = (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    setForgotError(null)
    setForgotSuccess(null)
    const cleanEmail = forgotEmail.trim()
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setForgotError("Pakilagay ang tamang email address ng iyong AgriTrack account.")
      return
    }
    setPendingCredentials(null)
    setPendingGoogleAuth(null)
    setPendingAction("forgot")
    setShowCaptchaModal(true)
  }

  // Step 2 of Forgot Password -> Submit 6-digit OTP + new password
  const handleConfirmResetPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setForgotError(null)
    setForgotSuccess(null)

    const cleanCode = resetCode.trim()
    if (!/^\d{6}$/.test(cleanCode)) {
      setForgotError("Pakilagay ang eksaktong 6-digit verification code mula sa iyong email.")
      return
    }
    if (resetNewPassword.length < 6) {
      setForgotError("Dapat ay hindi bababa sa 6 characters ang iyong bagong password.")
      return
    }
    if (resetNewPassword !== resetConfirmPassword) {
      setForgotError("Hindi magkatugma ang Bagong Password at Confirm Password.")
      return
    }

    setForgotLoading(true)
    try {
      const response = await api.post("/auth/reset-password", {
        email: forgotEmail.trim(),
        code: cleanCode,
        new_password: resetNewPassword,
      })
      setValue("email", forgotEmail.trim())
      setValue("password", "")
      setShowForgotModal(false)
      setAuthSuccess(
        response.data?.message || "Matagumpay na nabago ang iyong password! Maaari ka nang mag-sign in."
      )
    } catch (err: any) {
      console.error("Reset password failed", err)
      setForgotError(
        err.response?.data?.error || "Hindi ma-reset ang password. Pakisuri ang 6-digit code at subukang muli."
      )
    } finally {
      setForgotLoading(false)
    }
  }

  // Step 1 (Google Account): Open Google Account Picker popup FIRST, then open separate reCAPTCHA v2 popup in Step 2
  const handleStartGoogleLogin = () => {
    setAuthError(null)

    if (!configLoaded && !authConfig.firebase_enabled && !authConfig.google_client_id) {
      setAuthError("Naglo-load pa ang Google Sign-In configuration. Pakisubukan muli pagkalipas ng 1 segundo.")
      return
    }

    // Path A: Isolated Firebase Google Sign-In (agritrack-ai-2026)
    if (authConfig.firebase_enabled && authConfig.firebase_config?.api_key) {
      setIsGooglePopupOpen(true)
      try {
        const fbAuth = getFirebaseAuthInstance(authConfig.firebase_config)
        const provider = new GoogleAuthProvider()
        provider.addScope("email")
        provider.addScope("profile")
        provider.setCustomParameters({ prompt: "select_account" })

        // Invoked synchronously on button click so browser never blocks the Google Account popup
        signInWithPopup(fbAuth, provider)
          .then(async (result) => {
            try {
              const firebaseIdToken = await result.user.getIdToken()
              setIsGooglePopupOpen(false)
              setPendingCredentials(null)
              setPendingGoogleAuth({
                firebaseIdToken,
                email: result.user.email || "",
                name: result.user.displayName || "",
                picture: result.user.photoURL || "",
              })
              setPendingAction("google")
              // Step 2: Open separate Security Verification (reCAPTCHA v2) popup
              setShowCaptchaModal(true)
            } catch (err) {
              console.error("Failed to read Firebase ID token:", err)
              setIsGooglePopupOpen(false)
              setAuthError("Hindi makuha ang Google session token. Pakisubukang muli.")
            }
          })
          .catch((err: any) => {
            console.error("Firebase Google popup error:", err)
            setIsGooglePopupOpen(false)
            const code = err?.code || ""
            if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
              setAuthError("Isinara ang Google Account popup bago matapos. Pakisubukang muli.")
            } else if (code === "auth/popup-blocked") {
              setAuthError(
                "Na-block ng browser ang Google popup. Paki-allow ang popups para sa site na ito at subukang muli."
              )
            } else if (code === "auth/unauthorized-domain") {
              setAuthError(
                "Hindi pa authorized ang domain na ito sa Firebase Auth. Idagdag ang domain sa Firebase Console."
              )
            } else {
              setAuthError(err?.message || "Hindi matapos ang Google Sign-In. Pakisubukang muli.")
            }
          })
      } catch (err) {
        console.error("Firebase init error:", err)
        setIsGooglePopupOpen(false)
        setAuthError("Hindi ma-initialize ang Google Sign-In. Pakisubukang i-refresh ang pahina.")
      }
      return
    }

    // Path B: Direct Google Identity Services OAuth Client ID fallback
    const clientId = authConfig.google_client_id
    if (!clientId) {
      setAuthError("Hindi pa naka-configure ang Google Sign-In sa server. Paki-refresh o makipag-ugnayan sa admin.")
      return
    }

    const oauth2 = window.google?.accounts?.oauth2
    if (!oauth2) {
      setAuthError("Naglo-load pa ang Google Sign-In. Pakisubukan muli pagkalipas ng 2 segundo.")
      loadExternalScript("https://accounts.google.com/gsi/client", "google-gsi-client-script").catch(() => {})
      return
    }

    setIsGooglePopupOpen(true)
    try {
      const tokenClient = oauth2.initTokenClient({
        client_id: clientId,
        scope: "openid email profile",
        callback: (tokenResponse) => {
          setIsGooglePopupOpen(false)
          if (tokenResponse.error || !tokenResponse.access_token) {
            setAuthError(tokenResponse.error_description || "Kinansela o hindi natapos ang Google Sign-In.")
            return
          }
          setPendingCredentials(null)
          setPendingGoogleAuth({ accessToken: tokenResponse.access_token })
          setPendingAction("google")
          setShowCaptchaModal(true)
        },
        error_callback: () => {
          setIsGooglePopupOpen(false)
          setAuthError("Isinara o na-block ang Google Sign-In popup. Pakisubukang muli.")
        },
      })

      tokenClient.requestAccessToken({ prompt: "select_account" })
    } catch (err) {
      console.error("Google OAuth init error:", err)
      setIsGooglePopupOpen(false)
      setAuthError("Hindi mabuksan ang Google Sign-In popup. Pakisubukang muli.")
    }
  }

  const handleCloseCaptchaModal = () => {
    if (isAuthenticating) return
    if (pendingAction === "google" && authConfig.firebase_enabled && authConfig.firebase_config?.api_key) {
      try {
        signOut(getFirebaseAuthInstance(authConfig.firebase_config)).catch(() => {})
      } catch {
        // Ignore cleanup error
      }
    }
    setShowCaptchaModal(false)
    setPendingGoogleAuth(null)
    setCaptchaToken("")
    setCaptchaError(null)
  }

  return (
    <div className="relative min-h-screen w-full flex items-center justify-center overflow-hidden py-8">
      {/* Background Image with Overlay */}
      <div className="absolute inset-0 z-0 bg-[url('/farm_bg.png')] bg-cover bg-center bg-no-repeat" />
      <div className="absolute inset-0 z-0 bg-emerald-950/60 backdrop-blur-sm mix-blend-multiply" />
      <div className="absolute inset-0 z-0 bg-gradient-to-t from-emerald-950/80 to-transparent" />

      {/* Decorative Elements */}
      <div className="absolute top-6 left-6 sm:top-10 sm:left-10 z-10 flex items-center gap-2 text-white/80 font-medium tracking-wider text-sm">
        <Leaf size={22} className="text-emerald-400" />
        <span>POWERED BY AI</span>
      </div>

      {/* Login Card */}
      <div className="relative z-10 w-full max-w-[430px] p-7 sm:p-8 mx-4 rounded-3xl bg-white/10 backdrop-blur-xl border border-white/20 shadow-[0_8px_32px_0_rgba(0,0,0,0.36)]">
        <div className="flex flex-col items-center mb-6">
          <div className="h-16 w-16 bg-gradient-to-br from-emerald-400 to-emerald-600 rounded-2xl flex items-center justify-center shadow-lg shadow-emerald-500/30 mb-5 transform transition-transform hover:scale-105 duration-300">
            <Tractor size={32} className="text-white" />
          </div>
          <h1 className="text-3xl font-extrabold text-white tracking-tight mb-1.5">AgriTrack AI</h1>
          <p className="text-emerald-100/70 text-center text-sm font-medium">
            Next-generation livestock monitoring and health analytics
          </p>
        </div>

        {/* Inline Success Banner */}
        {authSuccess && (
          <div className="mb-5 p-3.5 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-100 text-xs sm:text-sm flex items-start gap-2.5 animate-in fade-in duration-150">
            <CheckCircle2 className="h-4 w-4 text-emerald-300 shrink-0 mt-0.5" />
            <span className="leading-snug">{authSuccess}</span>
          </div>
        )}

        {/* Inline Error Banner */}
        {authError && (
          <div className="mb-5 p-3.5 rounded-xl bg-rose-500/20 border border-rose-400/40 text-rose-100 text-xs sm:text-sm flex items-start gap-2.5 animate-in fade-in duration-150">
            <AlertCircle className="h-4 w-4 text-rose-300 shrink-0 mt-0.5" />
            <span className="leading-snug">{authError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-2 group">
            <Label htmlFor="email" className="text-emerald-100 font-medium ml-1">
              Email Address
            </Label>
            <div className="relative">
              <Input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="farmer@agritrack.ai"
                className="h-12 bg-white/5 border-white/10 text-white placeholder:text-emerald-100/30 focus-visible:ring-emerald-500 focus-visible:border-emerald-500 transition-all rounded-xl pl-4"
                {...register("email")}
              />
            </div>
            {errors.email && <p className="text-xs text-red-300 ml-1 font-medium">{errors.email.message}</p>}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between ml-1">
              <Label htmlFor="password" className="text-emerald-100 font-medium">
                Password
              </Label>
              <a
                href="#forgot"
                onClick={handleOpenForgotModal}
                className="text-xs font-medium text-emerald-400 hover:text-emerald-300 transition-colors"
              >
                Forgot password?
              </a>
            </div>
            <div className="relative">
              <Input
                id="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="••••••••"
                className={`h-12 bg-white/5 border-white/10 text-white placeholder:text-emerald-100/30 focus-visible:ring-emerald-500 focus-visible:border-emerald-500 transition-all rounded-xl pl-4 pr-11 ${
                  !showPassword ? "tracking-widest" : ""
                }`}
                {...register("password")}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-emerald-100/50 hover:text-emerald-200 focus:outline-none transition-colors p-1"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            {errors.password && <p className="text-xs text-red-300 ml-1 font-medium">{errors.password.message}</p>}
          </div>

          <Button
            type="submit"
            className="w-full h-12 bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 text-white font-bold rounded-xl shadow-lg shadow-emerald-600/20 transition-all duration-300 hover:shadow-emerald-500/40 hover:-translate-y-0.5 group mt-2"
            disabled={isAuthenticating || isGooglePopupOpen}
          >
            {isAuthenticating ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Authenticating...
              </>
            ) : (
              <>
                Sign into platform
                <ArrowRight size={18} className="ml-2 group-hover:translate-x-1 transition-transform" />
              </>
            )}
          </Button>
        </form>

        {/* Divider */}
        <div className="relative my-5 flex items-center">
          <div className="flex-grow border-t border-white/15" />
          <span className="mx-3 text-[11px] font-semibold uppercase tracking-widest text-emerald-100/60">
            or continue with
          </span>
          <div className="flex-grow border-t border-white/15" />
        </div>

        {/* Continue with Google Button (Step 1: opens Google Account popup directly) */}
        <Button
          type="button"
          onClick={handleStartGoogleLogin}
          disabled={isAuthenticating || isGooglePopupOpen}
          className="w-full h-12 bg-white hover:bg-slate-100 text-slate-800 font-bold rounded-xl shadow-md hover:shadow-lg transition-all duration-200 flex items-center justify-center gap-3 border border-white/40"
        >
          {isGooglePopupOpen ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin text-emerald-600 shrink-0" />
              <span>Opening Google Account...</span>
            </>
          ) : (
            <>
              <GoogleLogo className="h-5 w-5 shrink-0" />
              <span>Continue with Google</span>
            </>
          )}
        </Button>

        {/* Security indicator */}
        <div className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-emerald-200/70">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
          <span>Protected by Google reCAPTCHA v2 verification</span>
        </div>

        <div className="mt-6 pt-5 border-t border-white/10 text-center">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-emerald-100/75">
              DEV: {SYSTEM_VERSION.developer}
            </p>
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-200 border border-emerald-400/30">
              {SYSTEM_VERSION.tag}
            </span>
          </div>
          <p className="mt-3 text-xs text-emerald-100/50">
            &copy; 2026 {SYSTEM_VERSION.name} &bull; System {SYSTEM_VERSION.tag} ({SYSTEM_VERSION.channel})
          </p>
        </div>
      </div>

      {/* FORGOT PASSWORD / SMTP OTP MODAL */}
      {showForgotModal && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 backdrop-blur-md p-4 animate-in fade-in duration-200">
          <div className="relative w-full max-w-md rounded-3xl bg-slate-900 border border-emerald-500/30 p-6 shadow-2xl shadow-black/60 text-white animate-in zoom-in-95 duration-200">
            <button
              type="button"
              onClick={() => {
                if (!forgotLoading && !isAuthenticating) setShowForgotModal(false)
              }}
              disabled={forgotLoading || isAuthenticating}
              className="absolute top-4 right-4 p-1.5 rounded-full text-slate-400 hover:text-white hover:bg-slate-800 transition-colors disabled:opacity-40"
              aria-label="Close forgot password modal"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="flex items-center gap-3 mb-4 pr-6">
              <div className="h-11 w-11 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
                <KeyRound className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-lg font-extrabold tracking-tight text-white">
                  {forgotStep === "request" ? "Forgot Password" : "Reset Your Password"}
                </h2>
                <p className="text-xs text-slate-400">
                  {forgotStep === "request"
                    ? "Padadalhan ka ng 6-digit verification code via Email"
                    : "Ilagay ang 6-digit code at ang iyong bagong password"}
                </p>
              </div>
            </div>

            {forgotSuccess && (
              <div className="mb-4 p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                <span className="leading-relaxed">{forgotSuccess}</span>
              </div>
            )}

            {forgotError && (
              <div className="mb-4 p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-2">
                <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                <span className="leading-relaxed">{forgotError}</span>
              </div>
            )}

            {forgotStep === "request" ? (
              <form onSubmit={handleRequestResetCode} className="space-y-4">
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  Ilagay ang email address ng iyong AgriTrack AI account. Magpapadala ang{" "}
                  <span className="font-mono text-emerald-300">agritrackai@gmail.com</span> ng 6-digit reset code.
                </p>

                <div className="space-y-1.5">
                  <Label htmlFor="forgot-email" className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                    <Mail className="h-3.5 w-3.5 text-emerald-400" />
                    Account Email Address
                  </Label>
                  <Input
                    id="forgot-email"
                    type="email"
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder="farmer@agritrack.ai"
                    className="h-11 bg-slate-950 border-slate-700 text-white placeholder:text-slate-500 rounded-xl"
                    required
                  />
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-800 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setForgotStep("reset")
                      setForgotError(null)
                    }}
                    className="text-xs font-medium text-emerald-400 hover:text-emerald-300 transition-colors"
                  >
                    May 6-digit code na ako
                  </button>

                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setShowForgotModal(false)}
                      disabled={forgotLoading}
                      className="border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white rounded-xl"
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      disabled={forgotLoading}
                      className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl px-4 flex items-center gap-2"
                    >
                      {forgotLoading ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" /> Sending...
                        </>
                      ) : (
                        <>
                          <Send className="h-4 w-4" /> Send Code
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              </form>
            ) : (
              <form onSubmit={handleConfirmResetPassword} className="space-y-4">
                <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-800/70 border border-slate-700/80 text-xs">
                  <span className="text-slate-300 truncate">
                    Email: <strong className="text-white">{forgotEmail}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setForgotStep("request")
                      setForgotError(null)
                      setForgotSuccess(null)
                    }}
                    className="text-emerald-400 hover:text-emerald-300 font-semibold ml-2 shrink-0"
                  >
                    Baguhin / Resend
                  </button>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="reset-code" className="text-xs font-semibold text-slate-300">
                    6-Digit Verification Code
                  </Label>
                  <Input
                    id="reset-code"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={resetCode}
                    onChange={(e) => setResetCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder="000000"
                    className="h-12 bg-slate-950 border-slate-700 text-center font-mono text-xl font-extrabold tracking-[0.4em] text-emerald-300 placeholder:text-slate-600 rounded-xl"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="reset-new-password" className="text-xs font-semibold text-slate-300">
                    Bagong Password (min. 6 characters)
                  </Label>
                  <div className="relative">
                    <Input
                      id="reset-new-password"
                      type={showResetPassword ? "text" : "password"}
                      value={resetNewPassword}
                      onChange={(e) => setResetNewPassword(e.target.value)}
                      placeholder="••••••••"
                      className="h-11 bg-slate-950 border-slate-700 text-white placeholder:text-slate-500 rounded-xl pr-10"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowResetPassword(!showResetPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                    >
                      {showResetPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="reset-confirm-password" className="text-xs font-semibold text-slate-300">
                    Kumpirmahin ang Bagong Password
                  </Label>
                  <Input
                    id="reset-confirm-password"
                    type={showResetPassword ? "text" : "password"}
                    value={resetConfirmPassword}
                    onChange={(e) => setResetConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className="h-11 bg-slate-950 border-slate-700 text-white placeholder:text-slate-500 rounded-xl"
                    required
                  />
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-800">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setShowForgotModal(false)}
                    disabled={forgotLoading}
                    className="border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white rounded-xl"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={forgotLoading}
                    className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl px-5"
                  >
                    {forgotLoading ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Updating...
                      </>
                    ) : (
                      "Reset Password"
                    )}
                  </Button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* GOOGLE reCAPTCHA v2 POPUP MODAL */}
      {showCaptchaModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4 animate-in fade-in duration-200">
          <div className="relative w-full max-w-md rounded-3xl bg-slate-900 border border-emerald-500/30 p-6 shadow-2xl shadow-black/60 text-white animate-in zoom-in-95 duration-200">
            <button
              type="button"
              onClick={handleCloseCaptchaModal}
              disabled={isAuthenticating}
              className="absolute top-4 right-4 p-1.5 rounded-full text-slate-400 hover:text-white hover:bg-slate-800 transition-colors disabled:opacity-40"
              aria-label="Close verification popup"
            >
              <X className="h-5 w-5" />
            </button>

            {/* Popup Header */}
            <div className="flex items-center gap-3 mb-4 pr-6">
              <div className="h-11 w-11 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-lg font-extrabold tracking-tight text-white">Security Verification</h2>
                <p className="text-xs text-slate-400">
                  {pendingAction === "google"
                    ? "Google reCAPTCHA v2 • Step 2 of 2"
                    : pendingAction === "forgot"
                    ? "Google reCAPTCHA v2 • Password Reset Verification"
                    : "Google reCAPTCHA v2 • Sign in Verification"}
                </p>
              </div>
            </div>

            {/* Compact Selected Google Account Pill (when coming from Step 1 Google popup) */}
            {pendingAction === "google" && pendingGoogleAuth?.email && (
              <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-slate-800/80 border border-slate-700/80 flex items-center gap-3">
                {pendingGoogleAuth.picture ? (
                  <img
                    src={pendingGoogleAuth.picture}
                    alt={pendingGoogleAuth.name || "Google account"}
                    referrerPolicy="no-referrer"
                    className="h-8 w-8 rounded-full object-cover border border-emerald-500/40 shrink-0"
                  />
                ) : (
                  <div className="h-8 w-8 rounded-full bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-xs font-bold text-emerald-300 shrink-0">
                    {(pendingGoogleAuth.name || pendingGoogleAuth.email).charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  {pendingGoogleAuth.name && (
                    <p className="text-xs font-bold text-white truncate">{pendingGoogleAuth.name}</p>
                  )}
                  <p className="text-[11px] text-slate-400 truncate">{pendingGoogleAuth.email}</p>
                </div>
                <GoogleLogo className="h-4 w-4 shrink-0" />
              </div>
            )}

            <p className="text-xs sm:text-sm text-slate-300 mb-5 leading-relaxed">
              Pakikumpleto ang 'I'm not a robot' verification sa ibaba upang ligtas na makapag-sign in sa AgriTrack AI.
            </p>

            {/* reCAPTCHA v2 Widget Container */}
            <div className="flex flex-col items-center justify-center min-h-[96px] rounded-2xl bg-slate-950/80 border border-slate-800 p-4 mb-4">
              {captchaLoading && (
                <div className="flex items-center gap-2 text-xs text-slate-400 py-4">
                  <Loader2 className="h-4 w-4 animate-spin text-emerald-400" />
                  <span>Loading Google reCAPTCHA v2...</span>
                </div>
              )}
              <div ref={captchaContainerRef} className="flex justify-center" />
            </div>

            {/* Verified Banner */}
            {captchaToken && !captchaError && (
              <div className="mb-4 p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-semibold flex items-center gap-2 animate-in fade-in duration-150">
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                <span>
                  {isAuthenticating
                    ? "Verified! Signing you into AgriTrack AI..."
                    : "reCAPTCHA v2 Verified! Maaari ka nang magpatuloy."}
                </span>
              </div>
            )}

            {/* Error Banner */}
            {captchaError && (
              <div className="mb-4 p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-2">
                <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{captchaError}</span>
              </div>
            )}

            {/* Popup Action Buttons */}
            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-800">
              <Button
                type="button"
                variant="outline"
                onClick={handleCloseCaptchaModal}
                disabled={isAuthenticating}
                className="border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white rounded-xl"
              >
                Cancel
              </Button>

              <Button
                type="button"
                onClick={() => {
                  if (!captchaToken) return
                  if (pendingAction === "google" && pendingGoogleAuth) {
                    completeGoogleLogin(pendingGoogleAuth, captchaToken)
                  } else if (pendingAction === "email" && pendingCredentials) {
                    completeEmailLogin(pendingCredentials, captchaToken)
                  } else if (pendingAction === "forgot" && forgotEmail) {
                    completeForgotPasswordRequest(forgotEmail, captchaToken)
                  }
                }}
                disabled={!captchaToken || isAuthenticating}
                className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl px-5 disabled:opacity-40"
              >
                {isAuthenticating ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />{" "}
                    {pendingAction === "forgot" ? "Sending code..." : "Signing in..."}
                  </>
                ) : pendingAction === "forgot" ? (
                  "Verify & Send Code"
                ) : (
                  "Verify & Sign In"
                )}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
