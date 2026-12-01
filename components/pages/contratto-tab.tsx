"use client"

// Sezione «Contratto», tolta dalla scheda il 30/11/2026 (richiesta founder) ma conservata.
// Per riattivarla: passa getContractRequest(id) da app/(dashboard)/autoscuola/[id]/page.tsx
// e mostra <ContrattoTab /> nella scheda.

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Building, MapPin, Clock, Check, Send, FileText, StickyNote, Download, DollarSign, AlertTriangle, Copy } from "lucide-react"
import { createContractRequest, updateContractRequest, resubmitContractRequest, getContractFileUrl } from "@/lib/actions/contracts"
import { Linkify } from "@/components/ui/linkify"
import type { ContractRequest } from "@/lib/db/schema"

type ContractRequestWithRelations = {
  request: ContractRequest
  user: { id: string; name: string }
  autoscuola: { id: string; name: string }
} | null

const REGLO_COMPANY_DATA = {
  ragioneSociale: "–",
  partitaIva: "–",
  codiceFiscale: "–",
  codiceSDI: "–",
  indirizzo: "–",
  cap: "–",
  citta: "–",
  provincia: "–",
} as const

const REGLO_FIELDS = [
  { label: "Ragione sociale", key: "ragioneSociale" },
  { label: "Partita IVA", key: "partitaIva" },
  { label: "Codice fiscale", key: "codiceFiscale" },
  { label: "Codice SDI / PEC", key: "codiceSDI" },
  { label: "Indirizzo", key: "indirizzo" },
  { label: "CAP", key: "cap" },
  { label: "Citta", key: "citta" },
  { label: "Provincia", key: "provincia" },
] as const

const CONTRACT_SECTIONS = [
  {
    title: "Dati aziendali",
    icon: Building,
    fields: [
      { key: "ragioneSociale", label: "Ragione sociale", span: 2 },
      { key: "partitaIva", label: "Partita IVA", span: 1 },
      { key: "codiceFiscale", label: "Codice fiscale", span: 1 },
      { key: "pecEmail", label: "PEC", span: 1 },
      { key: "codiceSDI", label: "Codice SDI", span: 1 },
    ],
  },
  {
    title: "Indirizzo di fatturazione",
    icon: MapPin,
    cols: 3,
    fields: [
      { key: "indirizzoFatturazione", label: "Via e civico", span: 3 },
      { key: "cittaFatturazione", label: "Città", span: 1 },
      { key: "capFatturazione", label: "CAP", span: 1 },
      { key: "provinciaFatturazione", label: "Provincia", span: 1 },
    ],
  },
] as const

const ALL_CONTRACT_KEYS = CONTRACT_SECTIONS.flatMap((s) => s.fields.map((f) => f.key))

type ContractFormData = Record<(typeof ALL_CONTRACT_KEYS)[number], string>

const STATUS_LABELS: Record<string, { label: string; color: string; bg: string; icon: typeof Clock }> = {
  pending: { label: "In attesa", color: "#F59E0B", bg: "#FEF3C7", icon: Clock },
  in_progress: { label: "In lavorazione", color: "#3B82F6", bg: "#DBEAFE", icon: Clock },
  done: { label: "Completato", color: "#22C55E", bg: "#D1FAE5", icon: Check },
  rejected: { label: "Rimandato", color: "#c13515", bg: "#FEE2E2", icon: AlertTriangle },
}

export function ContrattoTab({
  autoscuolaId,
  contractRequest,
}: {
  autoscuolaId: string
  contractRequest: ContractRequestWithRelations
}) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [editing, setEditing] = useState(false)
  const [isResubmit, setIsResubmit] = useState(false)
  const [form, setForm] = useState<ContractFormData & { notes: string; importoPreventivo: string; descrizioneServizio: string }>(() => {
    const r = contractRequest?.request
    return {
      ragioneSociale: r?.ragioneSociale ?? "",
      partitaIva: r?.partitaIva ?? "",
      codiceFiscale: r?.codiceFiscale ?? "",
      pecEmail: r?.pecEmail ?? "",
      codiceSDI: r?.codiceSDI ?? "",
      indirizzoFatturazione: r?.indirizzoFatturazione ?? "",
      capFatturazione: r?.capFatturazione ?? "",
      cittaFatturazione: r?.cittaFatturazione ?? "",
      provinciaFatturazione: r?.provinciaFatturazione ?? "",
      notes: r?.notes ?? "",
      importoPreventivo: r?.importoPreventivo != null ? String(r.importoPreventivo) : "",
      descrizioneServizio: r?.descrizioneServizio ?? "",
    }
  })

  function handleSubmit() {
    const payload = {
      ...form,
      importoPreventivo: form.importoPreventivo ? parseFloat(form.importoPreventivo) : undefined,
      descrizioneServizio: form.descrizioneServizio || undefined,
    }

    startTransition(async () => {
      if (isResubmit && contractRequest) {
        await resubmitContractRequest(contractRequest.request.id, payload)
        setEditing(false)
        setIsResubmit(false)
      } else if (contractRequest && editing) {
        await updateContractRequest(contractRequest.request.id, payload)
        setEditing(false)
      } else {
        await createContractRequest({ autoscuolaId, ...payload })
      }
      router.refresh()
    })
  }

  // State: no request yet OR editing → show form
  if (!contractRequest || editing) {
    return (
      <div>
        {editing && (
          <button
            onClick={() => { setEditing(false); setIsResubmit(false) }}
            className="mb-4 flex items-center gap-1 text-[12.5px] font-medium text-ink-500 transition-colors hover:text-ink-700"
          >
            <span className="text-[14px]">&larr;</span> Torna al riepilogo
          </button>
        )}

        <div className="mb-6">
          <div className="mb-1 flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-brand/10">
              <FileText className="h-4 w-4 text-brand" />
            </div>
            <h3 className="text-[17px] font-bold text-ink-900">
              {isResubmit ? "Correggi e reinvia" : editing ? "Correggi dati fiscali" : "Richiesta contratto"}
            </h3>
          </div>
          <p className="ml-[42px] text-[13px] text-ink-500">
            {isResubmit
              ? "Correggi i dati e reinvia la richiesta all'admin."
              : "Compila i dati fiscali dell'autoscuola per richiedere la generazione del contratto."}
          </p>
        </div>

        {/* Da inviare al cliente — dati Reglo */}
        <div className="mb-5 rounded-[14px] border border-border-1 bg-surface p-5">
          <div className="mb-3 flex items-center justify-between">
            <h4 className="text-[15px] font-bold text-ink-900">Da inviare al cliente</h4>
            <button
              type="button"
              onClick={() => {
                const text = `RICHIESTA DATI FATTURA\n\n${REGLO_FIELDS.map((f) => `${f.label}: ${REGLO_COMPANY_DATA[f.key]}`).join("\n")}`
                navigator.clipboard.writeText(text)
              }}
              className="flex items-center gap-1.5 rounded-[999px] border border-brand/30 px-3 py-1.5 text-[12px] font-semibold text-brand transition-colors hover:bg-brand/5"
            >
              <Copy className="h-3 w-3" />
              Copia testo
            </button>
          </div>
          <div className="rounded-[10px] border border-border-2 bg-surface-2/40 p-4">
            <p className="mb-3 text-[12.5px] font-bold tracking-wide text-ink-700 uppercase">
              Richiesta dati fattura
            </p>
            <div className="space-y-1.5">
              {REGLO_FIELDS.map((f) => (
                <div key={f.key} className="flex items-baseline gap-2 text-[13px]">
                  <span className="text-ink-500">{f.label}:</span>
                  <span className="font-medium text-ink-900">{REGLO_COMPANY_DATA[f.key]}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-5">
          {/* Dettagli preventivo section */}
          <div className="rounded-[14px] border border-border-1 bg-surface p-5">
            <div className="mb-4 flex items-center gap-2">
              <DollarSign className="h-4 w-4 text-ink-400" />
              <h4 className="text-[12.5px] font-semibold tracking-wide text-ink-500 uppercase">
                Dettagli preventivo
              </h4>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1.5 block text-[12px] font-medium text-ink-600">
                  Importo preventivo (&euro;)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={form.importoPreventivo}
                  onChange={(e) => setForm({ ...form, importoPreventivo: e.target.value })}
                  placeholder="0.00"
                  className="h-[38px] w-full rounded-[10px] border border-border-1 bg-surface-2/50 px-3 text-[13px] text-ink-900 outline-none transition-colors focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand/20"
                />
              </div>
              <div className="col-span-2">
                <label className="mb-1.5 block text-[12px] font-medium text-ink-600">
                  Descrizione servizio offerto
                </label>
                <textarea
                  value={form.descrizioneServizio}
                  onChange={(e) => setForm({ ...form, descrizioneServizio: e.target.value })}
                  placeholder="Descrivi brevemente il servizio offerto..."
                  className="w-full resize-none rounded-[10px] border border-border-1 bg-surface-2/50 p-3 text-[13px] text-ink-900 outline-none transition-colors placeholder:text-ink-400 focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand/20"
                  rows={2}
                />
              </div>
            </div>
          </div>

          {CONTRACT_SECTIONS.map((section) => {
            const SectionIcon = section.icon
            return (
              <div key={section.title} className="rounded-[14px] border border-border-1 bg-surface p-5">
                <div className="mb-4 flex items-center gap-2">
                  <SectionIcon className="h-4 w-4 text-ink-400" />
                  <h4 className="text-[12.5px] font-semibold tracking-wide text-ink-500 uppercase">
                    {section.title}
                  </h4>
                </div>
                <div className={`grid gap-3 ${("cols" in section && section.cols === 3) ? "grid-cols-3" : "grid-cols-2"}`}>
                  {section.fields.map((field) => (
                    <div key={field.key} className={field.span >= 3 ? "col-span-3" : field.span === 2 ? "col-span-2" : ""}>
                      <label className="mb-1.5 block text-[12px] font-medium text-ink-600">
                        {field.label}
                      </label>
                      <input
                        value={form[field.key as keyof ContractFormData]}
                        onChange={(e) => setForm({ ...form, [field.key]: e.target.value })}
                        className="h-[38px] w-full rounded-[10px] border border-border-1 bg-surface-2/50 px-3 text-[13px] text-ink-900 outline-none transition-colors focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand/20"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )
          })}

          {/* Notes */}
          <div className="rounded-[14px] border border-border-1 bg-surface p-5">
            <div className="mb-4 flex items-center gap-2">
              <StickyNote className="h-4 w-4 text-ink-400" />
              <h4 className="text-[12.5px] font-semibold tracking-wide text-ink-500 uppercase">
                Note aggiuntive
              </h4>
            </div>
            <textarea
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Note per l'admin (facoltativo)..."
              className="w-full resize-none rounded-[10px] border border-border-1 bg-surface-2/50 p-3 text-[13px] text-ink-900 outline-none transition-colors placeholder:text-ink-400 focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand/20"
              rows={3}
            />
          </div>
        </div>

        <div className="mt-6 flex items-center gap-3">
          <button
            onClick={handleSubmit}
            disabled={isPending}
            className="flex items-center gap-2 rounded-[999px] bg-brand px-6 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-brand/90 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            {isPending
              ? "Invio in corso..."
              : isResubmit
              ? "Correggi e reinvia"
              : editing
              ? "Salva modifiche"
              : "Invia richiesta"}
          </button>
          {(editing || isResubmit) && (
            <button
              onClick={() => { setEditing(false); setIsResubmit(false) }}
              className="rounded-[999px] border border-border-1 px-5 py-2.5 text-[13px] font-medium text-ink-600 transition-colors hover:bg-surface-2"
            >
              Annulla
            </button>
          )}
        </div>
      </div>
    )
  }

  // State: request exists → show status + summary
  const req = contractRequest.request
  const statusInfo = STATUS_LABELS[req.status] ?? STATUS_LABELS.pending

  if (req.status === "done") {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <div className="relative mb-5">
          <div className="flex h-[72px] w-[72px] items-center justify-center rounded-full bg-gradient-to-br from-green-100 to-green-200">
            <Check className="h-8 w-8 text-green-600" />
          </div>
          <div className="absolute -right-1 -bottom-1 flex h-6 w-6 items-center justify-center rounded-full bg-green-500 shadow-sm">
            <Check className="h-3 w-3 text-white" />
          </div>
        </div>
        <h3 className="mb-1.5 text-[18px] font-bold text-ink-900">Contratto completato</h3>
        <p className="max-w-[320px] text-[13px] leading-relaxed text-ink-500">
          La richiesta contratto è stata elaborata con successo dall&apos;admin.
        </p>
        <p className="mt-3 text-[12px] text-ink-400">
          Completato il{" "}
          {new Date(req.updatedAt).toLocaleDateString("it-IT", {
            day: "numeric",
            month: "long",
            year: "numeric",
          })}
        </p>

        {/* Download links for uploaded PDFs */}
        {(req.contractPdfKey || req.invoicePdfKey) && (
          <div className="mt-6 space-y-2">
            {req.contractPdfKey && (
              <ContractDownloadLink
                label="Contratto Firmato"
                fileName={req.contractPdfName ?? "contratto.pdf"}
                fileKey={req.contractPdfKey}
              />
            )}
            {req.invoicePdfKey && (
              <ContractDownloadLink
                label="Fattura Emessa"
                fileName={req.invoicePdfName ?? "fattura.pdf"}
                fileKey={req.invoicePdfKey}
              />
            )}
          </div>
        )}
      </div>
    )
  }

  // Rejected state
  if (req.status === "rejected") {
    return (
      <div>
        {/* Status header */}
        <div className="mb-6 flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-red-100">
              <AlertTriangle className="h-5 w-5 text-red-500" />
            </div>
            <div>
              <h3 className="text-[17px] font-bold text-ink-900">Richiesta rimandato</h3>
              <p className="text-[12px] text-ink-400">
                La richiesta è stata rimandato indietro dall&apos;admin
              </p>
            </div>
          </div>
          <span
            className="flex items-center gap-1.5 rounded-[999px] px-3 py-1.5 text-[11.5px] font-semibold"
            style={{ backgroundColor: statusInfo.bg, color: statusInfo.color }}
          >
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: statusInfo.color }}
            />
            {statusInfo.label}
          </span>
        </div>

        {/* Progress bar showing rejected state */}
        <div className="mb-6 flex gap-1.5">
          {(["pending", "rejected"] as const).map((step) => {
            const info = STATUS_LABELS[step]
            return (
              <div key={step} className="flex-1">
                <div
                  className="mb-1.5 h-[3px] rounded-full"
                  style={{ backgroundColor: info.color }}
                />
                <p className="text-[10.5px] font-medium" style={{ color: info.color }}>
                  {info.label}
                </p>
              </div>
            )
          })}
        </div>

        {/* Rejection reason alert */}
        {req.rejectionReason && (
          <div className="mb-5 rounded-[12px] border border-red-200 bg-red-50 p-4">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
              <div>
                <p className="mb-0.5 text-[12.5px] font-semibold text-red-700">Motivo del rifiuto</p>
                <p className="text-[13px] leading-relaxed text-red-600">{req.rejectionReason}</p>
              </div>
            </div>
          </div>
        )}

        {/* Fiscal data sections (read-only summary) */}
        <div className="space-y-4">
          {CONTRACT_SECTIONS.map((section) => {
            const SectionIcon = section.icon
            const hasData = section.fields.some((f) => req[f.key as keyof typeof req])
            if (!hasData) return null
            return (
              <div key={section.title} className="rounded-[14px] border border-border-1 bg-surface-2/30 p-4">
                <div className="mb-3 flex items-center gap-2">
                  <SectionIcon className="h-3.5 w-3.5 text-ink-400" />
                  <h4 className="text-[11.5px] font-semibold tracking-wider text-ink-400 uppercase">
                    {section.title}
                  </h4>
                </div>
                <div className="grid grid-cols-2 gap-x-6 gap-y-1.5">
                  {section.fields.map((field) => {
                    const value = req[field.key as keyof typeof req] as string | null
                    if (!value) return null
                    return (
                      <div key={field.key} className={`flex justify-between py-1 text-[13px] ${field.span === 2 ? "col-span-2" : ""}`}>
                        <span className="text-ink-500">{field.label}</span>
                        <span className="font-medium text-ink-900">{value}</span>
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>

        <button
          onClick={() => {
            setEditing(true)
            setIsResubmit(true)
            // Reset form with current values
            setForm({
              ragioneSociale: req.ragioneSociale ?? "",
              partitaIva: req.partitaIva ?? "",
              codiceFiscale: req.codiceFiscale ?? "",
              pecEmail: req.pecEmail ?? "",
              codiceSDI: req.codiceSDI ?? "",
              indirizzoFatturazione: req.indirizzoFatturazione ?? "",
              capFatturazione: req.capFatturazione ?? "",
              cittaFatturazione: req.cittaFatturazione ?? "",
              provinciaFatturazione: req.provinciaFatturazione ?? "",
              notes: req.notes ?? "",
              importoPreventivo: req.importoPreventivo != null ? String(req.importoPreventivo) : "",
              descrizioneServizio: req.descrizioneServizio ?? "",
            })
          }}
          className="mt-5 flex items-center gap-2 rounded-[999px] bg-brand px-5 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-brand/90"
        >
          <Send className="h-3.5 w-3.5" />
          Correggi e reinvia
        </button>
      </div>
    )
  }

  // Pending / In progress → summary view
  return (
    <div>
      {/* Status header */}
      <div className="mb-6 flex items-start justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-brand/10">
            <FileText className="h-5 w-5 text-brand" />
          </div>
          <div>
            <h3 className="text-[17px] font-bold text-ink-900">Richiesta contratto</h3>
            <p className="text-[12px] text-ink-400">
              Inviata il{" "}
              {new Date(req.createdAt).toLocaleDateString("it-IT", {
                day: "numeric",
                month: "long",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}
              {contractRequest.user ? ` da ${contractRequest.user.name}` : ""}
            </p>
          </div>
        </div>
        <span
          className="flex items-center gap-1.5 rounded-[999px] px-3 py-1.5 text-[11.5px] font-semibold"
          style={{ backgroundColor: statusInfo.bg, color: statusInfo.color }}
        >
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: statusInfo.color }}
          />
          {statusInfo.label}
        </span>
      </div>

      {/* Status progress bar */}
      <div className="mb-6 flex gap-1.5">
        {(["pending", "in_progress", "done"] as const).map((step) => {
          const stepOrder = { pending: 0, in_progress: 1, done: 2 }
          const currentOrder = stepOrder[req.status as keyof typeof stepOrder] ?? 0
          const thisOrder = stepOrder[step]
          const isActive = thisOrder <= currentOrder
          const info = STATUS_LABELS[step]
          return (
            <div key={step} className="flex-1">
              <div
                className="mb-1.5 h-[3px] rounded-full transition-colors"
                style={{ backgroundColor: isActive ? info.color : "#dddddd" }}
              />
              <p className="text-[10.5px] font-medium" style={{ color: isActive ? info.color : "#929292" }}>
                {info.label}
              </p>
            </div>
          )
        })}
      </div>

      {/* Importo + descrizione servizio */}
      {(req.importoPreventivo || req.descrizioneServizio) && (
        <div className="mb-4 rounded-[14px] border border-amber-200/60 bg-amber-50/40 p-4">
          <div className="mb-2 flex items-center gap-2">
            <DollarSign className="h-3.5 w-3.5 text-amber-600" />
            <h4 className="text-[11.5px] font-semibold tracking-wider text-amber-600 uppercase">
              Dettagli preventivo
            </h4>
          </div>
          <div className="space-y-1.5">
            {req.importoPreventivo != null && (
              <div className="flex justify-between text-[13px]">
                <span className="text-ink-500">Importo</span>
                <span className="font-semibold text-ink-900">
                  {new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" }).format(req.importoPreventivo)}
                </span>
              </div>
            )}
            {req.descrizioneServizio && (
              <div className="text-[13px]">
                <span className="text-ink-500">Servizio: </span>
                <span className="text-ink-700">{req.descrizioneServizio}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Fiscal data sections */}
      <div className="space-y-4">
        {CONTRACT_SECTIONS.map((section) => {
          const SectionIcon = section.icon
          const hasData = section.fields.some((f) => req[f.key as keyof typeof req])
          if (!hasData) return null
          return (
            <div key={section.title} className="rounded-[14px] border border-border-1 bg-surface-2/30 p-4">
              <div className="mb-3 flex items-center gap-2">
                <SectionIcon className="h-3.5 w-3.5 text-ink-400" />
                <h4 className="text-[11.5px] font-semibold tracking-wider text-ink-400 uppercase">
                  {section.title}
                </h4>
              </div>
              <div className="grid grid-cols-2 gap-x-6 gap-y-1.5">
                {section.fields.map((field) => {
                  const value = req[field.key as keyof typeof req] as string | null
                  if (!value) return null
                  return (
                    <div key={field.key} className={`flex justify-between py-1 text-[13px] ${field.span === 2 ? "col-span-2" : ""}`}>
                      <span className="text-ink-500">{field.label}</span>
                      <span className="font-medium text-ink-900">{value}</span>
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })}

        {req.notes && (
          <div className="rounded-[14px] border border-border-1 bg-surface-2/30 p-4">
            <div className="mb-2 flex items-center gap-2">
              <StickyNote className="h-3.5 w-3.5 text-ink-400" />
              <h4 className="text-[11.5px] font-semibold tracking-wider text-ink-400 uppercase">
                Note
              </h4>
            </div>
            <p className="text-[13px] leading-relaxed whitespace-pre-wrap text-ink-700"><Linkify text={req.notes} /></p>
          </div>
        )}
      </div>

      <button
        onClick={() => setEditing(true)}
        className="mt-5 flex items-center gap-2 rounded-[999px] border border-border-1 px-5 py-2 text-[13px] font-medium text-ink-600 transition-colors hover:border-brand hover:bg-brand/5 hover:text-brand"
      >
        <FileText className="h-3.5 w-3.5" />
        Correggi dati
      </button>
    </div>
  )
}

function ContractDownloadLink({
  label,
  fileName,
  fileKey,
}: {
  label: string
  fileName: string
  fileKey: string
}) {
  const [downloading, setDownloading] = useState(false)

  async function handleDownload() {
    setDownloading(true)
    try {
      const url = await getContractFileUrl(fileKey)
      const a = document.createElement("a")
      a.href = url
      a.download = fileName
      a.target = "_blank"
      a.rel = "noopener noreferrer"
      a.click()
    } catch {
      alert("Errore nel download del file")
    } finally {
      setDownloading(false)
    }
  }

  return (
    <button
      onClick={handleDownload}
      disabled={downloading}
      className="flex items-center gap-2 rounded-[10px] border border-border-1 bg-surface px-4 py-2.5 text-[13px] font-medium text-ink-700 transition-colors hover:bg-surface-2 disabled:opacity-50"
    >
      <Download className="h-4 w-4 text-ink-400" />
      <span>{label}</span>
      <span className="text-[11.5px] text-ink-400">({fileName})</span>
    </button>
  )
}
