export type RentPaymentStatus = "paid" | "partial" | "unpaid" | "overpaid";
export type TenantLifecycleStatus = "active" | "notice" | "vacated";
export type UnitStatus = "occupied" | "vacant";
export type PaymentApprovalStatus = "approved" | "pending" | "rejected";
export type RequestType = "maintenance" | "notice";
export type RequestPriority = "low" | "normal" | "urgent";
export type RequestStatus = "open" | "in_progress" | "resolved" | "dismissed";

export interface AgencySettingsDTO {
  id: number;
  agencyName: string;
  tradingName: string;
  managerName: string;
  phone: string;
  email: string;
  address: string;
  paymentChannelLabel: string;
  paymentAccountNumber: string;
  paymentAccountName: string;
  defaultDueDay: number;
  latePenaltyAmount: number;
  bannerUrl: string | null;
  logoUrl: string | null;
  stampUrl: string | null;
  stampSizePx: number;
  stampOpacity: number;
  showStampOnReceipts: boolean;
  showStampOnStatements: boolean;
  showStampOnAgreements: boolean;
  receiptFooterNote: string;
  customUnitTypes: string[];
  updatedAt: string;
}

export interface PlotDTO {
  id: string;
  name: string;
  code: string;
  location: string;
  caretakerName: string;
  caretakerPhone: string;
  notes: string;
  totalUnits: number;
  occupiedUnits: number;
  vacantUnits: number;
  createdAt: string;
  updatedAt: string;
}

export interface UnitDTO {
  id: string;
  plotId: string;
  plotName: string;
  plotLocation: string;
  unitNumber: string;
  unitType: string;
  waterType: "Postpaid" | "Prepaid";
  powerType: "Prepaid" | "Postpaid";
  status: UnitStatus;
  rentAmount: number;
  depositAmount: number;
  defaultWaterBill: number;
  defaultElectricityBill: number;
  defaultPenaltyFee: number;
  notes: string;
  currentTenantId: string | null;
  currentTenantName: string | null;
  currentTenantPhone: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MonthlyBreakdownDTO {
  billingMonth: string;
  hasCustomBill: boolean;
  baseRent: number;
  waterBill: number;
  electricityBill: number;
  penaltyFee: number;
  otherCharges: number;
  totalExpected: number;
  totalPaid: number;
  pendingPaid: number;
  balanceDue: number;
  creditAmount: number;
  netBalance: number; // expected - paid (negative if overpaid)
  paymentStatus: RentPaymentStatus;
  isOverdue: boolean;
  notes: string;
}

export interface TenantDTO {
  id: string;
  fullName: string;
  phone: string;
  phoneNormalized: string;
  email: string;
  nationalId: string;
  moveInDate: string;
  plotId: string | null;
  plotName: string;
  plotLocation: string;
  unitId: string | null;
  unitNumber: string;
  unitType: string;
  waterType: string;
  powerType: string;
  rentAmount: number;
  depositAmount: number;
  depositPaid: number;
  waterRate: number;
  electricityRate: number;
  penaltyRate: number;
  status: TenantLifecycleStatus;
  noticeDate: string | null;
  expectedVacateDate: string | null;
  noticeReason: string;
  vacatedDate: string | null;
  accessCode: string;
  emergencyContact: string;
  notes: string;
  billing: MonthlyBreakdownDTO;
  allTimePaid: number;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentDTO {
  id: string;
  receiptRef: string;
  tenantId: string;
  tenantName: string;
  tenantPhone: string;
  unitId: string | null;
  unitNumber: string;
  plotId: string | null;
  plotName: string;
  billingMonth: string;
  amount: number;
  paymentMethod: string;
  transactionCode: string;
  senderName: string;
  paymentDate: string;
  rawSms: string;
  notes: string;
  status: PaymentApprovalStatus;
  submittedBy: "manager" | "tenant";
  rejectionReason: string;
  reviewedAt: string | null;
  createdAt: string;
}

export interface TenantRequestDTO {
  id: string;
  tenantId: string;
  tenantName: string;
  tenantPhone: string;
  unitId: string | null;
  unitNumber: string;
  plotId: string | null;
  plotName: string;
  type: RequestType;
  priority: RequestPriority;
  subject: string;
  description: string;
  preferredDate: string | null;
  status: RequestStatus;
  managerResponse: string;
  createdAt: string;
  updatedAt: string;
}

export interface DashboardKPIs {
  totalPlots: number;
  totalUnits: number;
  activeUnits: number;
  vacantUnits: number;
  totalTenants: number;
  billedTenants: number;
  expected: number;
  collected: number;
  balanceDue: number;
  totalCredit: number;
  overdueTenants: number;
  totalAllTimeCollected: number;
  collectionRate: number;
  pendingPaymentsCount: number;
  openRequestsCount: number;
  statusBreakdown: {
    paid: number;
    partial: number;
    unpaid: number;
    overpaid: number;
    total: number;
  };
}

export interface DashboardResponseDTO {
  billingMonth: string;
  kpis: DashboardKPIs;
  plots: Array<{ id: string; name: string; location: string }>;
  availableUnitTypes: string[];
  tenants: TenantDTO[];
  recentPayments: PaymentDTO[];
  defaultDueDay: number;
}

export interface TenantPortalResponseDTO {
  billingMonth: string;
  availableMonths: string[];
  tenant: {
    id: string;
    fullName: string;
    phone: string;
    email: string;
    nationalId: string;
    moveInDate: string;
    status: TenantLifecycleStatus;
    noticeDate: string | null;
    expectedVacateDate: string | null;
    vacatedDate: string | null;
    accessCode: string;
    depositAmount: number;
    depositPaid: number;
    rentAmount: number;
    waterRate: number;
    electricityRate: number;
    penaltyRate: number;
    plotName: string;
    plotLocation: string;
    unitNumber: string;
    unitType: string;
    waterType: string;
    powerType: string;
  };
  billing: MonthlyBreakdownDTO;
  payments: PaymentDTO[];
  requests: TenantRequestDTO[];
  settings: AgencySettingsDTO;
}
