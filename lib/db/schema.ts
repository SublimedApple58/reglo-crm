import {
  pgTable,
  text,
  varchar,
  integer,
  boolean,
  timestamp,
  real,
  serial,
  jsonb,
  primaryKey,
  uniqueIndex,
  date,
} from "drizzle-orm/pg-core"
import type { Availability } from "@/lib/availability"
import type { PersonWeek } from "@/lib/report"
import type { ScriptState } from "@/lib/script"

export const users = pgTable("users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  password: text("password"),
  phone: text("phone"),
  role: text("role", { enum: ["sales", "admin", "both"] }).notNull().default("sales"),
  territory: text("territory"),
  color: text("color").notNull().default("#1a1a2e"),
  avatar: text("avatar"),
  active: boolean("active").notNull().default(true),
  quota: real("quota").default(5750),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  /** Ultimo popup «Novità» chiuso (NOVITA_ID in lib/novita.ts). */
  novitaSeen: text("novita_seen"),
})

export const pipelineStages = pgTable("pipeline_stages", {
  id: text("id").primaryKey(),
  label: text("label").notNull(),
  color: text("color").notNull(),
  tone: text("tone").notNull(),
  order: integer("order").notNull(),
})

export const autoscuole = pgTable("autoscuole", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  owner: text("owner"),
  province: varchar("province", { length: 2 }).notNull(),
  town: text("town").notNull(),
  phone: text("phone"),
  email: text("email"),
  stageId: text("stage_id").notNull().references(() => pipelineStages.id),
  pipelineValue: real("pipeline_value").default(0),
  assignedTo: text("assigned_to").references(() => users.id),
  students: integer("students").default(0),
  lastContact: integer("last_contact").default(0), // days ago
  notes: text("notes"),
  lat: real("lat"),
  lng: real("lng"),
  address: text("address"),
  package: text("package"), // e.g. "Starter", "Professional", "Enterprise"
  closeProbability: real("close_probability"), // 0-100
  commissionRate: real("commission_rate"), // 0-1
  expectedCloseDate: timestamp("expected_close_date"),
  info: jsonb("info").$type<Record<string, string>>(),
  /** Prossimo richiamo: ora italiana scritta come UTC (lib/rome-time.ts). */
  followUpAt: timestamp("follow_up_at"),
  /** Con chi riparlare al richiamo: «titolare» (vuoto = titolare) o «receptionist». */
  callbackContact: text("callback_contact"),
  interesseQuiz: boolean("interesse_quiz"),
  interesseRinnovo: boolean("interesse_rinnovo"),
  lostReason: text("lost_reason"),
  trialStartAt: timestamp("trial_start_at"),
  /** Durata della prova scelta quando si sposta in «In prova» (vuoto = TRIAL_DAYS). */
  trialDays: integer("trial_days"),
  /** «Da risentire più avanti»: primo giorno del mese in cui ricontattarli (mezzanotte italiana come UTC). */
  recontactAt: timestamp("recontact_at"),
  groupId: text("group_id"),
  isGroupPrimary: boolean("is_group_primary").notNull().default(false),
  setter: text("setter").references(() => users.id),
  closer: text("closer").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow().notNull(),
})

export const activities = pgTable("activities", {
  id: serial("id").primaryKey(),
  autoscuolaId: text("autoscuola_id").notNull().references(() => autoscuole.id),
  userId: text("user_id").notNull().references(() => users.id),
  type: text("type", { enum: ["call", "email", "meeting", "note", "stage_change"] }).notNull(),
  title: text("title").notNull(),
  body: text("body"),
  meetLink: text("meet_link"),
  calendarEventId: text("calendar_event_id"),
  status: text("status", { enum: ["scheduled", "completed", "cancelled"] }).notNull().default("scheduled"),
  scheduledAt: timestamp("scheduled_at"),
  /** Da dove è stato fatto uno spostamento, per lo Storico (lib/history.ts, drizzle/0024). Vuoto = righe di prima. */
  source: text("source"),
  /** Demo e incontri (drizzle/0027): durata prevista, esito (lib/demo-outcome.ts) e durata vera in minuti. */
  plannedMinutes: integer("planned_minutes"),
  outcome: text("outcome"),
  outcomeMinutes: integer("outcome_minutes"),
  /** L'orario (scheduled_at) a cui si riferisce l'esito: spostata la demo, l'esito si richiede. */
  outcomeFor: timestamp("outcome_for"),
  outcomeAt: timestamp("outcome_at"),
  outcomeBy: text("outcome_by").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow().notNull(),
})

export const news = pgTable("news", {
  id: serial("id").primaryKey(),
  category: text("category").notNull(),
  title: text("title").notNull(),
  excerpt: text("excerpt"),
  body: text("body"),
  pinned: boolean("pinned").default(false),
  icon: text("icon"),
  coverImage: text("cover_image"),
  authorId: text("author_id").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow().notNull(),
})

export const commissions = pgTable("commissions", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id),
  month: integer("month").notNull(),
  year: integer("year").notNull(),
  gross: real("gross").default(0),
  contracts: integer("contracts").default(0),
})

export const commissionLines = pgTable("commission_lines", {
  id: serial("id").primaryKey(),
  commissionId: integer("commission_id").notNull().references(() => commissions.id),
  autoscuolaId: text("autoscuola_id").references(() => autoscuole.id),
  contractValue: real("contract_value").notNull(),
  commissionRate: real("commission_rate").notNull(),
  commissionAmount: real("commission_amount").notNull(),
  date: timestamp("date").notNull(),
})

export const documents = pgTable("documents", {
  id: serial("id").primaryKey(),
  autoscuolaId: text("autoscuola_id").notNull().references(() => autoscuole.id),
  userId: text("user_id").notNull().references(() => users.id),
  name: text("name").notNull(),
  key: text("key").notNull(), // R2 object key
  size: integer("size").notNull(),
  contentType: text("content_type").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
})

export const resources = pgTable("resources", {
  id: serial("id").primaryKey(),
  category: text("category").notNull(),
  title: text("title").notNull(),
  excerpt: text("excerpt"),
  html: text("html"),
  authorId: text("author_id").references(() => users.id),
  tags: text("tags").array(),
  pinned: boolean("pinned").default(false),
  icon: text("icon"),
  color: text("color"),
  coverImage: text("cover_image"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
})

// Script di chiamata per autoscuola (specifiche sezione 8): fasi barrate, note e problema scelto.
// activity_id = la voce «Chiamata con lo script» dello storico che si aggiorna mentre si scrive.
export const scriptNotes = pgTable("script_notes", {
  autoscuolaId: text("autoscuola_id").primaryKey().references(() => autoscuole.id),
  state: jsonb("state").$type<ScriptState>().notNull(),
  activityId: integer("activity_id"),
  updatedBy: text("updated_by").references(() => users.id),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
})

// Esiti delle chiamate in Focus (specifiche sezione 10): punti per la Classifica e appuntamenti
// del giorno. autoscuola_id senza vincolo: i punti restano anche se l'autoscuola viene cancellata.
export const focusOutcomes = pgTable("focus_outcomes", {
  id: serial("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id),
  autoscuolaId: text("autoscuola_id"),
  outcome: text("outcome").notNull(),
  points: integer("points").notNull(),
  /** Appuntamento: la Demo su Google che l'ha prodotto. Eliminando la Demo dal CRM la riga se ne va (drizzle/0023). */
  calendarEventId: text("calendar_event_id"),
  /** Durata vera della chiamata, da «Chiama» all'esito (drizzle/0027). Vuoto = prima dell'1/1/2027. */
  seconds: integer("seconds"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
})

// Campanella (drizzle/0024): oggi solo le richieste di demo fuori orario (kind «richiesta», data = RequestData
// di lib/notifications.ts). status «aperta» = riquadro giallo in Pipeline, poi «confermata» o «spostata».
export const notifications = pgTable("notifications", {
  id: serial("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id),
  kind: text("kind").notNull(),
  autoscuolaId: text("autoscuola_id"),
  data: jsonb("data").$type<Record<string, unknown>>().notNull().default({}),
  status: text("status").notNull().default("aperta"),
  readAt: timestamp("read_at"),
  handledAt: timestamp("handled_at"),
  handledBy: text("handled_by"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
})

// Preferenze del venditore: tema e Non disturbare del Focus, obiettivo e giorni del Calcolatore
export const userSettings = pgTable("user_settings", {
  userId: text("user_id")
    .primaryKey()
    .references(() => users.id),
  focusTheme: text("focus_theme").notNull().default("dark"),
  focusDnd: boolean("focus_dnd").notNull().default(false),
  calcGoal: integer("calc_goal"),
  /** Giorni lavorativi scelti nel Calcolatore, es. "12345" (lunedì = 1). */
  calcDays: text("calc_days"),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
})

// Cerchi «fatto» della Home: per venditore, giorno (YYYY-MM-DD, ora italiana) e riga
export const homeDone = pgTable(
  "home_done",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    day: text("day").notNull(),
    itemId: text("item_id").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.day, t.itemId] })]
)

// Cestino (drizzle/0026, lib/trash.ts): copia completa delle autoscuole eliminate, tabella per tabella
export const autoscuoleCestino = pgTable("autoscuole_cestino", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  town: text("town"),
  province: varchar("province", { length: 2 }),
  assignedTo: text("assigned_to").references(() => users.id),
  deletedBy: text("deleted_by").notNull().references(() => users.id),
  deletedAt: timestamp("deleted_at").defaultNow().notNull(),
  data: jsonb("data")
    .$type<{ autoscuole: { group_id: string | null } & Record<string, unknown>; sedi: string[] } & Record<string, unknown>>()
    .notNull(),
})

// Sales territory assignments (region → sales)
export const salesTerritories = pgTable("sales_territories", {
  userId: text("user_id").notNull().references(() => users.id),
  region: text("region").notNull(),
}, (t) => [
  primaryKey({ columns: [t.userId, t.region] }),
  uniqueIndex("sales_territories_region_unique").on(t.region),
])

// Passaggi di regione: in previous c'è l'assegnazione precedente di ogni autoscuola cambiata
export const regionAssignmentLog = pgTable("region_assignment_log", {
  id: serial("id").primaryKey(),
  region: text("region").notNull(),
  fromUserId: text("from_user_id"),
  toUserId: text("to_user_id"),
  previous: jsonb("previous").$type<Record<string, string | null>>().notNull(),
  changedBy: text("changed_by").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
})

// Quando i clienti possono prenotare: ripetizione da una settimana in poi (regole in lib/availability.ts)
export const availabilityRecurring = pgTable("availability_recurring", {
  userId: text("user_id").notNull().references(() => users.id),
  fromWeek: date("from_week").notNull(),
  slots: integer("slots").array().notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (t) => [primaryKey({ columns: [t.userId, t.fromWeek] })])

// Quando i clienti possono prenotare: eccezioni per una sola settimana
export const availabilityWeeks = pgTable("availability_weeks", {
  userId: text("user_id").notNull().references(() => users.id),
  week: date("week").notNull(),
  slots: integer("slots").array().notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (t) => [primaryKey({ columns: [t.userId, t.week] })])

// Quando si lavora (drizzle/0025): stessa forma, non tocca le prenotazioni
export const workRecurring = pgTable("work_recurring", {
  userId: text("user_id").notNull().references(() => users.id),
  fromWeek: date("from_week").notNull(),
  slots: integer("slots").array().notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (t) => [primaryKey({ columns: [t.userId, t.fromWeek] })])

export const workWeeks = pgTable("work_weeks", {
  userId: text("user_id").notNull().references(() => users.id),
  week: date("week").notNull(),
  slots: integer("slots").array().notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (t) => [primaryKey({ columns: [t.userId, t.week] })])

// Report settimanale (drizzle/0027, lib/report.ts)
export const timeOff = pgTable("time_off", {
  userId: text("user_id").notNull().references(() => users.id),
  day: date("day").notNull(),
  createdBy: text("created_by").notNull().references(() => users.id),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (t) => [primaryKey({ columns: [t.userId, t.day] })])

/** Ogni salvataggio che cambia «Quando lavoro»: com'era, com'è e quando. */
export const workChanges = pgTable("work_changes", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id),
  before: jsonb("before").$type<Availability>().notNull(),
  after: jsonb("after").$type<Availability>().notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
})

/** Settimane chiuse dal cron: non cambiano più da sole. */
export const weeklyReports = pgTable("weekly_reports", {
  week: date("week").notNull(),
  userId: text("user_id").notNull().references(() => users.id),
  data: jsonb("data").$type<PersonWeek>().notNull(),
  closedAt: timestamp("closed_at").defaultNow().notNull(),
}, (t) => [primaryKey({ columns: [t.week, t.userId] })])

// The Office Gallery: foto su R2, mai cancellate (removed_at nasconde la polaroid)
export const galleryItems = pgTable("gallery_items", {
  id: text("id").primaryKey(),
  imageKey: text("image_key"),
  caption: text("caption").notNull().default(""),
  position: integer("position").notNull(),
  createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
  removedAt: timestamp("removed_at"),
  removedBy: text("removed_by").references(() => users.id, { onDelete: "set null" }),
})

// Blocked provinces for territory management
export const blockedProvinces = pgTable("blocked_provinces", {
  province: varchar("province", { length: 2 }).primaryKey(),
})

// Resource categories (dynamic CRUD)
export const resourceCategories = pgTable("resource_categories", {
  id: serial("id").primaryKey(),
  label: text("label").notNull(),
  color: text("color"),
  icon: text("icon"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
})

// News categories (dynamic CRUD)
export const newsCategories = pgTable("news_categories", {
  id: serial("id").primaryKey(),
  label: text("label").notNull(),
  color: text("color"),
  icon: text("icon"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
})

// News read tracking
export const newsReads = pgTable("news_reads", {
  userId: text("user_id").notNull().references(() => users.id),
  newsId: integer("news_id").notNull().references(() => news.id),
  readAt: timestamp("read_at").defaultNow().notNull(),
}, (t) => [primaryKey({ columns: [t.userId, t.newsId] })])

// Comments on news and resources
export const comments = pgTable("comments", {
  id: serial("id").primaryKey(),
  targetType: text("target_type", { enum: ["news", "resource"] }).notNull(),
  targetId: integer("target_id").notNull(),
  userId: text("user_id").notNull().references(() => users.id),
  body: text("body").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
})

// Home cards (dynamic CRUD)
export const homeCards = pgTable("home_cards", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  description: text("description"),
  icon: text("icon"),
  color: text("color"),
  link: text("link"),
  order: integer("order").default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
})

// OAuth tokens for Google Calendar etc.
export const oauthTokens = pgTable("oauth_tokens", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id),
  provider: text("provider").notNull(),
  accessToken: text("access_token").notNull(),
  refreshToken: text("refresh_token"),
  expiresAt: timestamp("expires_at"),
  scope: text("scope"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
})

// Contract requests (Sales → Admin)
export const contractRequests = pgTable("contract_requests", {
  id: serial("id").primaryKey(),
  autoscuolaId: text("autoscuola_id").notNull().references(() => autoscuole.id),
  requestedBy: text("requested_by").notNull().references(() => users.id),
  status: text("status", { enum: ["pending", "in_progress", "done", "rejected"] }).notNull().default("pending"),
  importoPreventivo: real("importo_preventivo"),
  descrizioneServizio: text("descrizione_servizio"),
  rejectionReason: text("rejection_reason"),
  contractPdfKey: text("contract_pdf_key"),
  contractPdfName: text("contract_pdf_name"),
  invoicePdfKey: text("invoice_pdf_key"),
  invoicePdfName: text("invoice_pdf_name"),
  ragioneSociale: text("ragione_sociale"),
  partitaIva: text("partita_iva"),
  codiceFiscale: text("codice_fiscale"),
  pecEmail: text("pec_email"),
  codiceSDI: text("codice_sdi"),
  indirizzoFatturazione: text("indirizzo_fatturazione"),
  capFatturazione: text("cap_fatturazione"),
  cittaFatturazione: text("citta_fatturazione"),
  provinciaFatturazione: text("provincia_fatturazione"),
  nomeLegale: text("nome_legale"),
  cognomeLegale: text("cognome_legale"),
  telefonoLegale: text("telefono_legale"),
  emailLegale: text("email_legale"),
  iban: text("iban"),
  notes: text("notes"),
  adminNotes: text("admin_notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
})

// Type exports
export type User = typeof users.$inferSelect
export type Autoscuola = typeof autoscuole.$inferSelect
export type PipelineStage = typeof pipelineStages.$inferSelect
export type Activity = typeof activities.$inferSelect
export type News = typeof news.$inferSelect
export type Commission = typeof commissions.$inferSelect
export type CommissionLine = typeof commissionLines.$inferSelect
export type Resource = typeof resources.$inferSelect
export type Document = typeof documents.$inferSelect
export type BlockedProvince = typeof blockedProvinces.$inferSelect
export type NewsCategory = typeof newsCategories.$inferSelect
export type ResourceCategory = typeof resourceCategories.$inferSelect
export type NewsRead = typeof newsReads.$inferSelect
export type Comment = typeof comments.$inferSelect
export type HomeCard = typeof homeCards.$inferSelect
export type OAuthToken = typeof oauthTokens.$inferSelect
export type SalesTerritory = typeof salesTerritories.$inferSelect
export type ContractRequest = typeof contractRequests.$inferSelect
