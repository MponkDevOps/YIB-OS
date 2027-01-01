// Cermin db/migrations/*.sql (sumber kebenaran). Baru tabel yang dipakai kode.
import { bigint, bigserial, boolean, date, foreignKey, index, integer, jsonb, pgEnum, pgTable, primaryKey, smallint, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

export const userRole = pgEnum("user_role", [
  "superadmin", "admin_all", "admin_cabang", "head_coach", "coach", "ortu_atlet", "atlet",
]);

export const trainingVenues = pgTable("training_venues", {
  id: uuid("id").primaryKey().defaultRandom(),
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
  address: text("address"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull(),
  fullName: text("full_name").notNull(),
  role: userRole("role").notNull(),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const userVenueScopes = pgTable(
  "user_venue_scopes",
  {
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    venueId: uuid("venue_id").notNull().references(() => trainingVenues.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.venueId] })],
);

const id = () => uuid("id").primaryKey().defaultRandom();
const athleteRef = () => uuid("athlete_id").notNull().references(() => athletes.id, { onDelete: "restrict" });
const venueRef = () => uuid("venue_id").notNull().references(() => trainingVenues.id, { onDelete: "restrict" });

export const athletes = pgTable("athletes", {
  id: id(),
  athleteCode: text("athlete_code").notNull().unique(),
  fullName: text("full_name").notNull(),
  birthDate: date("birth_date"),
  gender: text("gender", { enum: ["L", "P"] }),
  nik: text("nik").unique(),
  medicalNotes: text("medical_notes"),
  currentBelt: text("current_belt"),
  profileStatus: text("profile_status", { enum: ["incomplete", "complete"] }).notNull().default("complete"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const athleteUserLinks = pgTable(
  "athlete_user_links",
  {
    athleteId: athleteRef(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    relation: text("relation", { enum: ["self", "guardian"] }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.athleteId, t.userId] })],
);

export const athleteVenueAssignments = pgTable("athlete_venue_assignments", {
  id: id(),
  athleteId: athleteRef(),
  venueId: venueRef(),
  isPrimary: boolean("is_primary").notNull().default(true),
  startDate: date("start_date").notNull().defaultNow(),
  endDate: date("end_date"),
});

export const athletePbRegistrations = pgTable("athlete_pb_registrations", {
  id: id(),
  athleteId: athleteRef(),
  organization: text("organization").notNull().default("PBWI"),
  registrationNumber: text("registration_number").notNull(),
  periodYear: smallint("period_year").notNull(),
  registeredAt: date("registered_at"),
  validUntil: date("valid_until"),
});

const verification = () => ({
  verificationStatus: text("verification_status", { enum: ["draft", "verified"] }).notNull().default("draft"),
  verifiedBy: uuid("verified_by").references(() => users.id, { onDelete: "restrict" }),
  verifiedAt: timestamp("verified_at", { withTimezone: true }),
});

export const masterJurus = pgTable("master_jurus", {
  id: id(),
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
  category: text("category").notNull(),
  level: text("level"),
  isActive: boolean("is_active").notNull().default(true),
  ...verification(),
});

export const masterJibengong = pgTable("master_jibengong", {
  id: id(),
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
  category: text("category").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  isActive: boolean("is_active").notNull().default(true),
  ...verification(),
});

export const masterJurusJibengong = pgTable(
  "master_jurus_jibengong",
  {
    jurusId: uuid("jurus_id").notNull().references(() => masterJurus.id, { onDelete: "cascade" }),
    jibengongId: uuid("jibengong_id").notNull().references(() => masterJibengong.id, { onDelete: "cascade" }),
    ...verification(),
  },
  (t) => [primaryKey({ columns: [t.jurusId, t.jibengongId] })],
);

export const studentJibengongMastery = pgTable("student_jibengong_mastery", {
  id: id(),
  athleteId: athleteRef(),
  jibengongId: uuid("jibengong_id").notNull().references(() => masterJibengong.id, { onDelete: "restrict" }),
  venueId: venueRef(),
  masteryLevel: smallint("mastery_level").notNull(),
  assessedBy: uuid("assessed_by").references(() => users.id, { onDelete: "restrict" }),
  assessedAt: timestamp("assessed_at", { withTimezone: true }).notNull().defaultNow(),
  note: text("note"),
});

/** Diisi trigger DB (003); kode hanya membaca. */
export const studentJibengongMasteryHistory = pgTable("student_jibengong_mastery_history", {
  id: id(),
  athleteId: athleteRef(),
  jibengongId: uuid("jibengong_id").notNull().references(() => masterJibengong.id, { onDelete: "restrict" }),
  venueId: venueRef(),
  masteryLevel: smallint("mastery_level").notNull(),
  assessedBy: uuid("assessed_by").references(() => users.id, { onDelete: "restrict" }),
  assessedAt: timestamp("assessed_at", { withTimezone: true }).notNull(),
  note: text("note"),
});

export const athleteAuditLogs = pgTable("athlete_audit_logs", {
  id: id(),
  athleteId: athleteRef(),
  action: text("action").notNull(),
  fromVenueId: uuid("from_venue_id").references(() => trainingVenues.id),
  toVenueId: uuid("to_venue_id").references(() => trainingVenues.id),
  note: text("note"),
  changedBy: uuid("changed_by").notNull().references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const userCredentials = pgTable("user_credentials", {
  userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  passwordHash: text("password_hash").notNull(),
  failedAttempts: integer("failed_attempts").notNull().default(0),
  lockedUntil: timestamp("locked_until", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type LineItem = { description: string; qty: number; unit_price: number };
export const invoiceStatus = pgEnum("invoice_status", ["draft", "unpaid", "partial", "paid", "void"]);
export const paymentMethods = ["cash", "transfer", "qris", "other"] as const;

/** snapshot, locked_at, paid_at, status lunas diisi trigger DB (005). */
export const invoices = pgTable("invoices", {
  id: id(),
  invoiceNumber: text("invoice_number").notNull().unique(),
  athleteId: athleteRef(),
  venueId: venueRef(),
  issueDate: date("issue_date").notNull().defaultNow(),
  dueDate: date("due_date"),
  lineItems: jsonb("line_items").$type<LineItem[]>().notNull(),
  totalAmount: bigint("total_amount", { mode: "number" }).notNull(),
  status: invoiceStatus("status").notNull().default("draft"),
  paidAt: timestamp("paid_at", { withTimezone: true }),
  snapshot: jsonb("snapshot"),
  lockedAt: timestamp("locked_at", { withTimezone: true }),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "restrict" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const invoicePayments = pgTable("invoice_payments", {
  id: id(),
  invoiceId: uuid("invoice_id").notNull().references(() => invoices.id, { onDelete: "restrict" }),
  athleteId: athleteRef(),
  venueId: venueRef(),
  amount: bigint("amount", { mode: "number" }).notNull(),
  method: text("method", { enum: paymentMethods }).notNull(),
  paidOn: date("paid_on").notNull(),
  reference: text("reference"),
  note: text("note"),
  recordedBy: uuid("recorded_by").notNull().references(() => users.id, { onDelete: "restrict" }),
  requestId: uuid("request_id").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const masterJurusSessions = pgTable(
  "master_jurus_sessions",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    jurusId: uuid("jurus_id").notNull().references(() => masterJurus.id, { onDelete: "cascade" }),
    sessionNo: integer("session_no").notNull(),
    title: text("title"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_master_jurus_sessions_jurus_no").on(table.jurusId, table.sessionNo),
    index("idx_master_jurus_sessions_jurus_id").on(table.jurusId, table.sessionNo),
  ]
);

export const studentJurusSessionProgress = pgTable(
  "student_jurus_session_progress",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    athleteId: uuid("athlete_id").notNull().references(() => athletes.id, { onDelete: "cascade" }),
    jurusId: uuid("jurus_id").notNull().references(() => masterJurus.id, { onDelete: "cascade" }),
    sessionNo: integer("session_no").notNull(),
    venueId: uuid("venue_id").notNull().references(() => trainingVenues.id, { onDelete: "restrict" }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    recordedBy: uuid("recorded_by").references(() => users.id, { onDelete: "set null" }),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_student_jurus_session_progress").on(table.athleteId, table.jurusId, table.sessionNo),
    index("idx_student_jurus_progress_athlete_venue").on(table.athleteId, table.venueId),
    index("idx_student_jurus_progress_jurus_athlete").on(table.jurusId, table.athleteId),
    foreignKey({
      columns: [table.jurusId, table.sessionNo],
      foreignColumns: [masterJurusSessions.jurusId, masterJurusSessions.sessionNo],
      name: "fk_student_jurus_session_def",
    }).onDelete("restrict"),
  ]
);

export const studentJurusSessionProgressHistory = pgTable(
  "student_jurus_session_progress_history",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    progressId: bigint("progress_id", { mode: "number" }),
    athleteId: uuid("athlete_id").notNull(),
    jurusId: uuid("jurus_id").notNull(),
    sessionNo: integer("session_no").notNull(),
    venueId: uuid("venue_id").notNull(),
    action: text("action").notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    recordedBy: uuid("recorded_by"),
    note: text("note"),
    requestId: text("request_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_jurus_progress_history_athlete_time").on(table.athleteId, table.createdAt),
    index("idx_jurus_progress_history_jurus_athlete").on(table.jurusId, table.athleteId, table.createdAt),
  ]
);

export const staffProfiles = pgTable("staff_profiles", {
  userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  nikKtp: text("nik_ktp"),
  phone: text("phone"),
  address: text("address"),
  bankName: text("bank_name"),
  bankAccountNo: text("bank_account_no"),
  bankAccountHolder: text("bank_account_holder"),
  notes: text("notes"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const docTypes = ["kk", "birth_cert", "ktp", "bpjs_tk", "insurance", "photo"] as const;

export const athleteDocuments = pgTable("athlete_documents", {
  id: id(),
  athleteId: athleteRef(),
  docType: text("doc_type", { enum: docTypes }).notNull(),
  providerName: text("provider_name"),
  storageKey: text("storage_key").notNull().unique(),
  fileName: text("file_name").notNull(),
  mimeType: text("mime_type").notNull(),
  fileSize: integer("file_size").notNull(),
  uploadedBy: uuid("uploaded_by").notNull().references(() => users.id, { onDelete: "restrict" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("athlete_documents_athlete_idx").on(t.athleteId)]);
