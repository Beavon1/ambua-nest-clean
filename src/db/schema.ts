import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const uploadedAssets = pgTable("uploaded_assets", {
  id: uuid("id").defaultRandom().primaryKey(),
  kind: text("kind").notNull(), // 'banner' | 'logo' | 'stamp'
  fileName: text("file_name").notNull(),
  mimeType: text("mime_type").notNull(), // 'image/png' | 'image/jpeg' | 'image/webp'
  sizeBytes: integer("size_bytes").notNull(),
  dataBase64: text("data_base64").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const agencySettings = pgTable("agency_settings", {
  id: integer("id").primaryKey().default(1),
  agencyName: text("agency_name").notNull().default("Ambua Nest Realty Rent System"),
  tradingName: text("trading_name").notNull().default(""),
  managerName: text("manager_name").notNull().default(""),
  phone: text("phone").notNull().default(""),
  email: text("email").notNull().default(""),
  address: text("address").notNull().default(""),
  paymentChannelLabel: text("payment_channel_label").notNull().default("Paybill / Till / Bank"),
  paymentAccountNumber: text("payment_account_number").notNull().default(""),
  paymentAccountName: text("payment_account_name").notNull().default(""),
  defaultDueDay: integer("default_due_day").notNull().default(5),
  latePenaltyAmount: numeric("late_penalty_amount", { precision: 12, scale: 2 })
    .notNull()
    .default("0"),
  bannerUrl: text("banner_url").default("/images/default-banner.jpg"),
  logoUrl: text("logo_url"),
  stampUrl: text("stamp_url"),
  stampSizePx: integer("stamp_size_px").notNull().default(120),
  stampOpacity: integer("stamp_opacity").notNull().default(92),
  showStampOnReceipts: boolean("show_stamp_on_receipts").notNull().default(true),
  showStampOnStatements: boolean("show_stamp_on_statements").notNull().default(true),
  showStampOnAgreements: boolean("show_stamp_on_agreements").notNull().default(true),
  receiptFooterNote: text("receipt_footer_note")
    .notNull()
    .default("Thank you for your timely payment."),
  customUnitTypes: jsonb("custom_unit_types").$type<string[]>().notNull().default([]),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const plots = pgTable("plots", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  code: text("code").notNull().default(""),
  location: text("location").notNull().default(""),
  caretakerName: text("caretaker_name").notNull().default(""),
  caretakerPhone: text("caretaker_phone").notNull().default(""),
  notes: text("notes").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const units = pgTable(
  "units",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    plotId: uuid("plot_id")
      .notNull()
      .references(() => plots.id, { onDelete: "cascade" }),
    unitNumber: text("unit_number").notNull(),
    unitType: text("unit_type").notNull().default("One Bedroom"),
    waterType: text("water_type").notNull().default("Postpaid"), // 'Postpaid' | 'Prepaid'
    powerType: text("power_type").notNull().default("Prepaid"), // 'Prepaid' | 'Postpaid'
    status: text("status").notNull().default("vacant"), // 'occupied' | 'vacant'
    rentAmount: numeric("rent_amount", { precision: 12, scale: 2 }).notNull().default("0"),
    depositAmount: numeric("deposit_amount", { precision: 12, scale: 2 }).notNull().default("0"),
    defaultWaterBill: numeric("default_water_bill", { precision: 12, scale: 2 })
      .notNull()
      .default("0"),
    defaultElectricityBill: numeric("default_electricity_bill", { precision: 12, scale: 2 })
      .notNull()
      .default("0"),
    defaultPenaltyFee: numeric("default_penalty_fee", { precision: 12, scale: 2 })
      .notNull()
      .default("0"),
    notes: text("notes").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("units_plot_unit_number_idx").on(table.plotId, sql`lower(${table.unitNumber})`),
    index("units_plot_id_idx").on(table.plotId),
  ]
);

export const tenants = pgTable(
  "tenants",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    fullName: text("full_name").notNull(),
    phone: text("phone").notNull(),
    phoneNormalized: text("phone_normalized").notNull(),
    email: text("email").notNull().default(""),
    nationalId: text("national_id").notNull().default(""),
    moveInDate: text("move_in_date").notNull(), // YYYY-MM-DD
    plotId: uuid("plot_id").references(() => plots.id, { onDelete: "set null" }),
    unitId: uuid("unit_id").references(() => units.id, { onDelete: "set null" }),
    rentAmount: numeric("rent_amount", { precision: 12, scale: 2 }).notNull().default("0"),
    depositAmount: numeric("deposit_amount", { precision: 12, scale: 2 }).notNull().default("0"),
    depositPaid: numeric("deposit_paid", { precision: 12, scale: 2 }).notNull().default("0"),
    waterRate: numeric("water_rate", { precision: 12, scale: 2 }).notNull().default("0"),
    electricityRate: numeric("electricity_rate", { precision: 12, scale: 2 })
      .notNull()
      .default("0"),
    penaltyRate: numeric("penalty_rate", { precision: 12, scale: 2 }).notNull().default("0"),
    status: text("status").notNull().default("active"), // 'active' | 'notice' | 'vacated'
    noticeDate: text("notice_date"),
    expectedVacateDate: text("expected_vacate_date"),
    noticeReason: text("notice_reason").notNull().default(""),
    vacatedDate: text("vacated_date"),
    accessCode: text("access_code").notNull().unique(),
    emergencyContact: text("emergency_contact").notNull().default(""),
    notes: text("notes").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("tenants_phone_norm_idx").on(table.phoneNormalized),
    index("tenants_unit_id_idx").on(table.unitId),
    index("tenants_plot_id_idx").on(table.plotId),
    index("tenants_status_idx").on(table.status),
  ]
);

export const monthlyBills = pgTable(
  "monthly_bills",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    unitId: uuid("unit_id").references(() => units.id, { onDelete: "set null" }),
    billingMonth: text("billing_month").notNull(), // YYYY-MM
    baseRent: numeric("base_rent", { precision: 12, scale: 2 }).notNull().default("0"),
    waterBill: numeric("water_bill", { precision: 12, scale: 2 }).notNull().default("0"),
    electricityBill: numeric("electricity_bill", { precision: 12, scale: 2 })
      .notNull()
      .default("0"),
    penaltyFee: numeric("penalty_fee", { precision: 12, scale: 2 }).notNull().default("0"),
    otherCharges: numeric("other_charges", { precision: 12, scale: 2 }).notNull().default("0"),
    notes: text("notes").notNull().default(""),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("monthly_bills_tenant_month_idx").on(table.tenantId, table.billingMonth),
    index("monthly_bills_month_idx").on(table.billingMonth),
  ]
);

export const payments = pgTable(
  "payments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    receiptRef: text("receipt_ref").notNull().unique(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    unitId: uuid("unit_id").references(() => units.id, { onDelete: "set null" }),
    plotId: uuid("plot_id").references(() => plots.id, { onDelete: "set null" }),
    billingMonth: text("billing_month").notNull(), // YYYY-MM
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    paymentMethod: text("payment_method").notNull().default("M-Pesa"),
    transactionCode: text("transaction_code").notNull(),
    senderName: text("sender_name").notNull().default(""),
    paymentDate: text("payment_date").notNull(), // YYYY-MM-DD
    rawSms: text("raw_sms").notNull().default(""),
    notes: text("notes").notNull().default(""),
    status: text("status").notNull().default("approved"), // 'approved' | 'pending' | 'rejected'
    submittedBy: text("submitted_by").notNull().default("manager"), // 'manager' | 'tenant'
    rejectionReason: text("rejection_reason").notNull().default(""),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("payments_txn_code_upper_idx").on(sql`upper(${table.transactionCode})`),
    index("payments_tenant_month_idx").on(table.tenantId, table.billingMonth),
    index("payments_status_idx").on(table.status),
  ]
);

export const tenantRequests = pgTable(
  "tenant_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    unitId: uuid("unit_id").references(() => units.id, { onDelete: "set null" }),
    plotId: uuid("plot_id").references(() => plots.id, { onDelete: "set null" }),
    type: text("type").notNull(), // 'maintenance' | 'notice'
    priority: text("priority").notNull().default("normal"), // 'low' | 'normal' | 'urgent'
    subject: text("subject").notNull(),
    description: text("description").notNull(),
    preferredDate: text("preferred_date"),
    status: text("status").notNull().default("open"), // 'open' | 'in_progress' | 'resolved' | 'dismissed'
    managerResponse: text("manager_response").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("tenant_requests_tenant_idx").on(table.tenantId),
    index("tenant_requests_status_idx").on(table.status),
  ]
);

export const tenantSessions = pgTable(
  "tenant_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("tenant_sessions_tenant_idx").on(table.tenantId)]
);
