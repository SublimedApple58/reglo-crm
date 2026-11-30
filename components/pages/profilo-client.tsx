"use client"

import { useState, useTransition, useRef } from "react"
import { changePassword, updateAvatar } from "@/lib/actions/users"

type UserInfo = {
  id: string
  name: string
  email: string
  role: string
  territory: string
  avatar: string | null
}

// Misure, colori e disposizione sono quelli del file di design (profilo.dc.html), 1:1.
// Unica differenza: «Salva password» sta in una barra fissa in basso, sempre visibile.
const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111]"

function LoadingDots({ className }: { className: string }) {
  return (
    <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center gap-0.5">
      {[0, 150, 300].map((delay) => (
        <span
          key={delay}
          className={`animate-pulse rounded-full bg-current ${className}`}
          style={{ animationDelay: `${delay}ms`, animationDuration: "900ms" }}
        />
      ))}
    </span>
  )
}

function InfoRow({ label, children, last = false }: { label: string; children: React.ReactNode; last?: boolean }) {
  return (
    <div
      className={`flex items-center justify-between gap-4 text-[15px] ${last ? "min-h-14" : "min-h-[57px] border-b border-[#efefef]"}`}
    >
      <span className="font-medium text-[#222222]">{label}</span>
      <span className="min-w-0 text-right break-words text-[#6a6a6a]">{children}</span>
    </div>
  )
}

function PasswordField({
  label,
  autoComplete,
  value,
  onChange,
}: {
  label: string
  autoComplete: string
  value: string
  onChange: (value: string) => void
}) {
  return (
    <label className="flex flex-col gap-2 text-[14px] font-semibold text-[#222222]">
      {label}
      <input
        type="password"
        autoComplete={autoComplete}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-11 w-full rounded-[14px] bg-white px-4 text-[15px] font-normal text-[#222222] shadow-[inset_0_0_0_1px_#dddddd] outline-none transition-shadow duration-150 hover:shadow-[inset_0_0_0_1px_#b5b5b5] focus:shadow-[inset_0_0_0_1.5px_#111111]"
      />
    </label>
  )
}

export function ProfiloClient({ user }: { user: UserInfo }) {
  const [currentPassword, setCurrentPassword] = useState("")
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [isPending, startTransition] = useTransition()
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null)
  const [avatarUrl, setAvatarUrl] = useState(user.avatar)
  const [uploadingAvatar, setUploadingAvatar] = useState(false)
  const avatarInputRef = useRef<HTMLInputElement>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const saveBarRef = useRef<HTMLDivElement>(null)

  const initials = user.name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2)

  // Il pulsante si può premere anche con i campi fuori schermo: porta a quello da correggere
  function showFieldError(field: number, text: string) {
    setMessage({ type: "error", text })
    formRef.current?.querySelectorAll("input")[field]?.focus()
  }

  function handleChangePassword() {
    setMessage(null)

    if (password.length < 8) {
      showFieldError(1, "La password deve essere di almeno 8 caratteri")
      return
    }
    if (password !== confirmPassword) {
      showFieldError(2, "Le password non coincidono")
      return
    }
    if (!currentPassword) {
      showFieldError(0, "Inserisci la password corrente")
      return
    }

    startTransition(async () => {
      try {
        await changePassword(currentPassword, password)
        setMessage({ type: "success", text: "Password aggiornata con successo" })
        setCurrentPassword("")
        setPassword("")
        setConfirmPassword("")
      } catch (err) {
        setMessage({ type: "error", text: err instanceof Error ? err.message : "Errore durante il cambio password" })
      }
    })
  }

  return (
    <div className="flex min-h-[calc(100dvh-3rem)] flex-col leading-[normal] md:min-h-dvh">
      <div className="mx-auto w-full max-w-[720px] flex-1 px-7 pt-7 pb-12">
        <h1 className="text-[28px] font-bold tracking-[-0.3px] text-[#111111]">Profilo</h1>

        <div className="mt-7 flex flex-col items-center text-center">
          <div className="relative h-28 w-28">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt=""
                className={`h-28 w-28 rounded-full object-cover transition-opacity duration-150 ${uploadingAvatar ? "opacity-50" : ""}`}
              />
            ) : (
              <div
                aria-hidden="true"
                className={`flex h-28 w-28 items-center justify-center rounded-full bg-[#111111] text-[36px] font-semibold text-white transition-opacity duration-150 ${uploadingAvatar ? "opacity-50" : ""}`}
              >
                {initials}
              </div>
            )}
            <button
              type="button"
              aria-label="Cambia foto"
              title="Cambia foto"
              aria-busy={uploadingAvatar}
              onClick={() => avatarInputRef.current?.click()}
              disabled={uploadingAvatar}
              className={`absolute right-0 bottom-0 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-white text-[#222222] shadow-[inset_0_0_0_1px_#dddddd,0_0_0_3px_#ffffff] transition-colors duration-150 enabled:hover:bg-[#f0f0f0] enabled:active:bg-[#e0e0e0] disabled:cursor-default ${FOCUS}`}
            >
              {uploadingAvatar ? (
                <LoadingDots className="h-1 w-1" />
              ) : (
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M5 7h1a2 2 0 0 0 2 -2a1 1 0 0 1 1 -1h6a1 1 0 0 1 1 1a2 2 0 0 0 2 2h1a2 2 0 0 1 2 2v9a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-9a2 2 0 0 1 2 -2" />
                  <path d="M9 13a3 3 0 1 0 6 0a3 3 0 0 0 -6 0" />
                </svg>
              )}
            </button>
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0]
                if (!file || !file.type.startsWith("image/")) return
                e.target.value = ""
                setUploadingAvatar(true)
                try {
                  const formData = new FormData()
                  formData.append("file", file)
                  const res = await fetch("/api/upload", { method: "POST", body: formData })
                  if (!res.ok) throw new Error("Upload fallito")
                  const { url } = await res.json()
                  await updateAvatar(url)
                  setAvatarUrl(url)
                } catch {
                  alert("Errore durante il caricamento della foto")
                } finally {
                  setUploadingAvatar(false)
                }
              }}
            />
          </div>
          <div className="mt-4 max-w-full text-[22px] font-semibold break-words text-[#111111]">{user.name}</div>
          <div className="mt-1 max-w-full text-[15px] break-words text-[#6a6a6a]">{user.email}</div>
        </div>

        <div className="-mx-7 mt-7 h-2 bg-[#f7f7f7]" />

        <section className="pt-6">
          <h2 className="mb-2 text-[17px] font-semibold text-[#111111]">Informazioni</h2>
          <InfoRow label="Nome">{user.name}</InfoRow>
          <InfoRow label="Email">{user.email}</InfoRow>
          <InfoRow label="Territorio">{user.territory || "Non assegnato"}</InfoRow>
          <InfoRow label="Ruolo" last>
            <span className="capitalize">{user.role}</span>
          </InfoRow>
        </section>

        <div className="-mx-7 mt-4 h-2 bg-[#f7f7f7]" />

        <section className="pt-6">
          <h2 className="mb-5 text-[17px] font-semibold text-[#111111]">Cambio password</h2>
          <form
            ref={formRef}
            id="cambio-password"
            onFocus={(e) => {
              // Per il browser un campo sotto la barra è già visibile: va spostato a mano
              const barTop = saveBarRef.current?.getBoundingClientRect().top ?? Infinity
              if (e.target.getBoundingClientRect().bottom > barTop - 8) e.target.scrollIntoView({ block: "center" })
            }}
            onSubmit={(e) => {
              e.preventDefault()
              if (!isPending) handleChangePassword()
            }}
          >
            <div className="flex flex-col gap-4">
              <PasswordField
                label="Password corrente"
                autoComplete="current-password"
                value={currentPassword}
                onChange={setCurrentPassword}
              />
              <PasswordField label="Nuova password" autoComplete="new-password" value={password} onChange={setPassword} />
              <PasswordField
                label="Conferma nuova password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={setConfirmPassword}
              />
            </div>
          </form>
        </section>
      </div>

      {/* Alta 61px come il piede della sidebar: le due linee sono allineate */}
      <div ref={saveBarRef} className="sticky bottom-0 z-10 border-t border-[#efefef] bg-white">
        <div className="mx-auto flex max-w-[720px] items-center justify-end gap-4 px-7 py-2">
          {message && (
            <p
              role={message.type === "error" ? "alert" : "status"}
              className={`min-w-0 flex-1 text-[14px] font-medium duration-150 animate-in fade-in ${message.type === "success" ? "text-[#15803d]" : "text-[#c11a1a]"}`}
            >
              {message.text}
            </p>
          )}
          <button
            type="submit"
            form="cambio-password"
            disabled={isPending}
            aria-busy={isPending}
            className={`relative h-11 shrink-0 cursor-pointer rounded-full bg-[#111111] px-6 text-[14px] font-semibold text-white transition-colors duration-150 enabled:hover:bg-[#2b2b2b] enabled:active:bg-[#444444] disabled:cursor-default disabled:bg-[#6a6a6a] ${FOCUS}`}
          >
            {isPending && <LoadingDots className="h-1.5 w-1.5" />}
            <span className={isPending ? "opacity-0" : ""}>Salva password</span>
          </button>
        </div>
      </div>
    </div>
  )
}
