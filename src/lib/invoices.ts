import "server-only";
import { randomBytes } from "node:crypto";
import { and, asc, desc, eq, inArray, isNull, sql, type SQL } from "drizzle-orm";
import { getDb } from "@/db";
import {
  athletes, athleteVenueAssignments as ava, invoicePayments as pay, invoices, invoiceStatus,
  paymentMethods, trainingVenues, users, type LineItem,
} from "@/db/schema";
import { ApiError, notFound, uuidOr404 } from "@/lib/api";
import { assertVenueScope } from "@/lib/auth/guard";
import { ALL_SCOPE_ROLES, type Role } from "@/lib/auth/roles";
import type { SessionUser } from "@/lib/auth/session";

/** Kelola invoice (docs/ROLES.md). Akses baca ortu/atlet (OWN) belum dibuka. */
export const INVOICE_ROLES: readonly Role[] = ["superadmin", "admin_all", "admin_cabang"];
export type InvoiceStatus = (typeof invoiceStatus.enumValues)[number];
export const STATUS_LABEL: Record<InvoiceStatus, string> = {
  draft: "Draf", unpaid: "Belum dibayar", partial: "Dibayar sebagian", paid: "Lunas, terkunci", void: "Dibatalkan",
};

const MAX_MONEY = 1_000_000_000_000;
const bad = (message: string) => new ApiError(400, message);

/** Semua query invoice WAJIB lewat filter ini. */
function scope(user: SessionUser): SQL | undefined {
  if (!INVOICE_ROLES.includes(user.role)) throw new ApiError(403, "Akses ditolak");
  return ALL_SCOPE_ROLES.includes(user.role) ? undefined : inArray(invoices.venueId, user.venueIds);
}

const columns = {
  id: invoices.id, invoice_number: invoices.invoiceNumber, athlete_id: invoices.athleteId,
  athlete_code: athletes.athleteCode, athlete_name: athletes.fullName,
  venue_id: invoices.venueId, venue_name: trainingVenues.name,
  issue_date: invoices.issueDate, due_date: invoices.dueDate, total_amount: invoices.totalAmount,
  paid_amount: sql<number>`(select coalesce(sum(p.amount), 0) from invoice_payments p where p.invoice_id = invoices.id)`.mapWith(Number),
  status: invoices.status, paid_at: invoices.paidAt, locked_at: invoices.lockedAt,
};

function select() {
  return getDb().select(columns).from(invoices)
    .innerJoin(athletes, eq(athletes.id, invoices.athleteId))
    .innerJoin(trainingVenues, eq(trainingVenues.id, invoices.venueId));
}

export async function listInvoices(
  user: SessionUser, filter: { venueId?: string | null; status?: string | null }, limit = 50, offset = 0,
) {
  const { venueId, status } = filter;
  if (venueId) assertVenueScope(user, venueId);
  if (status && !(invoiceStatus.enumValues as string[]).includes(status)) throw bad("status tidak valid");
  return select().where(and(scope(user),
    venueId ? eq(invoices.venueId, venueId) : undefined,
    status ? eq(invoices.status, status as InvoiceStatus) : undefined,
  )).orderBy(desc(invoices.createdAt), desc(invoices.id)).limit(limit).offset(offset);
}

/** 404 jika tidak ada atau di luar scope. */
export async function getInvoice(user: SessionUser, rawId: string) {
  const id = uuidOr404(rawId);
  const [row] = await select().where(and(scope(user), eq(invoices.id, id)));
  if (!row) throw notFound();
  const db = getDb();
  const [[extra], payments] = await Promise.all([
    db.select({ line_items: invoices.lineItems, snapshot: invoices.snapshot }).from(invoices).where(eq(invoices.id, id)),
    db.select({
      id: pay.id, amount: pay.amount, method: pay.method, paid_on: pay.paidOn,
      reference: pay.reference, note: pay.note, recorded_by: users.fullName, created_at: pay.createdAt,
    }).from(pay).innerJoin(users, eq(users.id, pay.recordedBy))
      .where(eq(pay.invoiceId, id)).orderBy(asc(pay.createdAt), asc(pay.id)),
  ]);
  return { ...row, ...extra, payments };
}

/** Atlet aktif dengan penempatan aktif di venue (venue harus sudah dicek scope-nya). */
export function billableAthletes(venueId: string, athleteId?: string) {
  return getDb().select({ id: athletes.id, code: athletes.athleteCode, name: athletes.fullName })
    .from(athletes).innerJoin(ava, eq(ava.athleteId, athletes.id))
    .where(and(eq(ava.venueId, venueId), isNull(ava.endDate), eq(athletes.isActive, true),
      athleteId ? eq(athletes.id, athleteId) : undefined))
    .orderBy(asc(athletes.fullName));
}

function money(value: unknown, field: string, min = 1): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < min || value > MAX_MONEY) {
    throw bad(`${field} harus bilangan bulat rupiah`);
  }
  return value;
}

function isoDate(value: unknown, field: string): string {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const t = new Date(`${value}T00:00:00Z`);
    if (!Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === value) return value;
  }
  throw bad(`${field} tidak valid`);
}

function text(value: unknown, field: string, max: number): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string" || value.length > max) throw bad(`${field} tidak valid`);
  return value.trim() || null;
}

const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());

function lineItems(value: unknown): LineItem[] {
  if (!Array.isArray(value) || !value.length || value.length > 50) throw bad("items wajib 1-50 baris");
  return value.map((raw) => {
    const item = (raw ?? {}) as Record<string, unknown>;
    const description = text(item.description, "description", 200);
    if (!description) throw bad("description wajib diisi");
    const qty = money(item.qty, "qty");
    if (qty > 1000) throw bad("qty maksimal 1000");
    return { description, qty, unit_price: money(item.unit_price, "unit_price", 0) };
  });
}

export async function createInvoice(user: SessionUser, body: Record<string, unknown>) {
  scope(user);
  const venueId = uuidOr404(body.venue_id);
  assertVenueScope(user, venueId);
  const athleteId = uuidOr404(body.athlete_id);
  const [venue] = await getDb().select({ code: trainingVenues.code }).from(trainingVenues)
    .where(and(eq(trainingVenues.id, venueId), eq(trainingVenues.isActive, true)));
  if (!venue) throw notFound();
  if (!(await billableAthletes(venueId, athleteId)).length) throw notFound();

  const items = lineItems(body.items);
  const total = money(items.reduce((sum, i) => sum + i.qty * i.unit_price, 0), "total");
  const status = body.status ?? "unpaid";
  if (status !== "draft" && status !== "unpaid") throw bad("status awal hanya draft atau unpaid");
  const issueDate = today();
  const dueDate = body.due_date ? isoDate(body.due_date, "due_date") : null;
  if (dueDate && dueDate < issueDate) throw bad("due_date sebelum tanggal terbit");

  const [row] = await getDb().insert(invoices).values({
    invoiceNumber: `INV-${venue.code}-${issueDate.slice(0, 7).replace("-", "")}-${randomBytes(4).toString("hex").toUpperCase()}`,
    athleteId, venueId, issueDate, dueDate, lineItems: items, totalAmount: total, status, createdBy: user.id,
  }).returning({ id: invoices.id });
  return getInvoice(user, row.id);
}

/** draft -> unpaid, atau draft/unpaid -> void. Yang sudah ada pembayaran tidak bisa. */
export async function changeStatus(user: SessionUser, rawId: string, action: unknown) {
  if (action !== "issue" && action !== "void") throw bad("action hanya issue atau void");
  const id = uuidOr404(rawId);
  const from: InvoiceStatus[] = action === "issue" ? ["draft"] : ["draft", "unpaid"];
  const rows = await getDb().update(invoices).set({ status: action === "issue" ? "unpaid" : "void" })
    .where(and(scope(user), eq(invoices.id, id), inArray(invoices.status, from)))
    .returning({ id: invoices.id });
  const invoice = await getInvoice(user, id);
  if (!rows.length) throw new ApiError(409, `Invoice berstatus ${STATUS_LABEL[invoice.status]}`);
  return invoice;
}

export async function addPayment(user: SessionUser, rawId: string, body: Record<string, unknown>) {
  const id = uuidOr404(rawId);
  const amount = money(body.amount, "amount");
  const method = paymentMethods.find((m) => m === body.method);
  if (!method) throw bad("method tidak valid");
  const paidOn = isoDate(body.paid_on, "paid_on");
  if (paidOn > today()) throw bad("paid_on tidak boleh di masa depan");
  if (typeof body.request_id !== "string") throw bad("request_id (UUID) wajib diisi");
  const requestId = uuidOr404(body.request_id);
  const reference = text(body.reference, "reference", 100);
  const note = text(body.note, "note", 500);

  const created = await getDb().transaction(async (tx) => {
    const [inv] = await tx.select().from(invoices).where(and(scope(user), eq(invoices.id, id))).for("update");
    if (!inv) throw notFound();
    // Kirim ulang request yang sama tidak membuat pembayaran baru.
    const [same] = await tx.select().from(pay).where(eq(pay.requestId, requestId));
    if (same) {
      if (same.invoiceId === id && same.amount === amount) return false;
      throw new ApiError(409, "request_id sudah dipakai");
    }
    if (inv.status !== "unpaid" && inv.status !== "partial") {
      throw new ApiError(409, `Invoice berstatus ${STATUS_LABEL[inv.status]}`);
    }
    const [{ paid }] = await tx.select({ paid: sql<number>`coalesce(sum(${pay.amount}), 0)`.mapWith(Number) })
      .from(pay).where(eq(pay.invoiceId, id));
    if (amount > inv.totalAmount - paid) throw new ApiError(409, "Pembayaran melebihi sisa tagihan");
    await tx.insert(pay).values({
      invoiceId: id, athleteId: inv.athleteId, venueId: inv.venueId,
      amount, method, paidOn, reference, note, recordedBy: user.id, requestId,
    });
    return true;
  });
  return { created, data: await getInvoice(user, id) };
}
