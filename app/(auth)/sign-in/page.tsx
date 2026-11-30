"use client"

import { Suspense, useEffect, useState } from "react"
import { signIn } from "next-auth/react"
import { useRouter, useSearchParams } from "next/navigation"

// Misure, colori e disposizione sono quelli del file di design (accesso.dc.html), 1:1.
const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111]"
const INPUT =
  "h-11 w-full rounded-[14px] bg-white px-4 text-[15px] font-normal text-[#222222] shadow-[inset_0_0_0_1px_#dddddd] outline-none transition-shadow duration-150 placeholder:text-[#9a9a9a] hover:shadow-[inset_0_0_0_1px_#b5b5b5] focus:shadow-[inset_0_0_0_1.5px_#111111]"

function LoadingDots() {
  return (
    <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center gap-1">
      {[0, 150, 300].map((delay) => (
        <span
          key={delay}
          className="h-1.5 w-1.5 animate-pulse rounded-full bg-current"
          style={{ animationDelay: `${delay}ms`, animationDuration: "900ms" }}
        />
      ))}
    </span>
  )
}

function SignInForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)
  const [googleLoading, setGoogleLoading] = useState(false)

  const urlError = searchParams.get("error")

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError("")

    const result = await signIn("credentials", {
      email,
      password,
      redirect: false,
    })

    if (result?.error) {
      setError("Credenziali non valide")
      setLoading(false)
    } else {
      router.push("/pipeline")
      router.refresh()
    }
  }

  function handleGoogleSignIn() {
    setGoogleLoading(true)
    signIn("google", { callbackUrl: "/pipeline" })
  }

  // Tornando indietro da Google il browser può ripristinare la pagina com'era:
  // il pulsante deve tornare cliccabile.
  useEffect(() => {
    function onPageShow(e: PageTransitionEvent) {
      if (e.persisted) setGoogleLoading(false)
    }
    window.addEventListener("pageshow", onPageShow)
    return () => window.removeEventListener("pageshow", onPageShow)
  }, [])

  return (
    <div className="mt-8 w-full">
      {(error || urlError) && (
        <p
          role="alert"
          className="mb-4 rounded-[14px] bg-[#fde8e8] px-4 py-3 text-[14px] font-medium text-[#c11a1a] duration-150 animate-in fade-in"
        >
          {error || "Account Google non autorizzato. Contatta l'admin."}
        </p>
      )}

      {/* Google SSO */}
      <button
        type="button"
        onClick={handleGoogleSignIn}
        disabled={googleLoading}
        aria-busy={googleLoading}
        className={`relative flex h-12 w-full cursor-pointer items-center justify-center rounded-full bg-white text-[15px] font-semibold text-[#222222] shadow-[inset_0_0_0_1px_#dddddd] transition-colors duration-150 enabled:hover:bg-[#f7f7f7] enabled:active:bg-[#ebebeb] disabled:cursor-default ${FOCUS}`}
      >
        {googleLoading && <LoadingDots />}
        <span className={`flex items-center gap-2.5 ${googleLoading ? "opacity-0" : ""}`}>
          <svg className="h-[18px] w-[18px] overflow-visible" viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.2-2.1 3.5-5.1 3.5-8.7z" />
            <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24z" />
            <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8z" />
            <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9z" />
          </svg>
          Accedi con Google
        </span>
      </button>

      {/* Separator */}
      <div className="my-6 flex items-center gap-3">
        <span className="h-px flex-1 bg-[#efefef]" />
        <span className="text-[13px] text-[#6a6a6a]">oppure</span>
        <span className="h-px flex-1 bg-[#efefef]" />
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <label className="flex flex-col gap-2 text-[14px] font-semibold text-[#222222]">
          Email
          <input
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="nome@reglo.it"
            className={INPUT}
            required
          />
        </label>
        <label className="flex flex-col gap-2 text-[14px] font-semibold text-[#222222]">
          Password
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={INPUT}
            required
          />
        </label>

        <button
          type="submit"
          disabled={loading}
          aria-busy={loading}
          className={`relative mt-2 h-12 cursor-pointer rounded-full bg-[#111111] text-[15px] font-semibold text-white transition-colors duration-150 enabled:hover:bg-[#2b2b2b] enabled:active:bg-[#444444] disabled:cursor-default disabled:bg-[#6a6a6a] ${FOCUS}`}
        >
          {loading && <LoadingDots />}
          <span className={loading ? "opacity-0" : ""}>Accedi</span>
        </button>
      </form>
    </div>
  )
}

export default function SignInPage() {
  return (
    <div className="flex w-full flex-col items-center px-4 py-8 leading-[normal]">
      <div className="flex w-full max-w-[380px] flex-col items-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-[16px] bg-[#111111]">
          <img src="/reglo-logo.png" alt="Reglo" className="h-10 w-10 object-contain invert" />
        </div>
        <h1 className="mt-5 text-center text-[28px] font-bold tracking-[-0.3px] text-[#111111]">Accedi al CRM Sales</h1>
        <p className="mt-1.5 text-center text-[15px] text-[#6a6a6a]">Usa il tuo account Reglo</p>

        <Suspense>
          <SignInForm />
        </Suspense>
      </div>

      <p className="mt-12 text-[13px] text-[#6a6a6a]">© 2026 Reglo</p>
    </div>
  )
}
