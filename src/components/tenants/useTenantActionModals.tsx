"use client";

import React, { useCallback, useState } from "react";
import { useToast } from "@/components/providers/AppProviders";
import {
  OfficialDocumentModal,
  type OfficialDocType,
} from "@/components/documents/OfficialDocumentModal";
import { PaymentFormModal } from "@/components/modals/PaymentFormModal";
import {
  MonthlyBillModal,
  ReceiptMessageModal,
  TenantFormModal,
  VacateNoticeModal,
} from "@/components/modals/TenantModals";
import { ConfirmDialog } from "@/components/ui/primitives";
import type { TenantCardActions } from "./TenantCard";
import type { MonthlyBreakdownDTO, PaymentDTO, TenantDTO } from "@/lib/types";

export function useTenantActionModals(billingMonth: string, onRefresh: () => void) {
  const { toast } = useToast();

  const [editingTenant, setEditingTenant] = useState<TenantDTO | null>(null);
  const [tenantFormOpen, setTenantFormOpen] = useState(false);
  const [billTenant, setBillTenant] = useState<TenantDTO | null>(null);
  const [payTenant, setPayTenant] = useState<TenantDTO | null>(null);
  const [payOpen, setPayOpen] = useState(false);
  const [noticeTenant, setNoticeTenant] = useState<TenantDTO | null>(null);
  const [vacateTenant, setVacateTenant] = useState<TenantDTO | null>(null);
  const [deleteTenant, setDeleteTenant] = useState<TenantDTO | null>(null);
  const [busy, setBusy] = useState(false);

  const [receiptMsgState, setReceiptMsgState] = useState<{
    open: boolean;
    tenant: TenantDTO | null;
    latestPayment: PaymentDTO | null;
  }>({ open: false, tenant: null, latestPayment: null });

  const [docState, setDocState] = useState<{
    open: boolean;
    type: OfficialDocType;
    tenant: TenantDTO | null;
    billing: MonthlyBreakdownDTO | null;
    payments: PaymentDTO[];
    selectedPayment: PaymentDTO | null;
  }>({
    open: false,
    type: "statement",
    tenant: null,
    billing: null,
    payments: [],
    selectedPayment: null,
  });

  const openDocumentForTenant = useCallback(
    async (tenant: TenantDTO, type: OfficialDocType = "statement") => {
      try {
        const res = await fetch(
          `/api/tenants/${tenant.id}?month=${encodeURIComponent(
            tenant.billing.billingMonth || billingMonth
          )}`,
          { cache: "no-store" }
        );
        if (res.ok) {
          const data = await res.json();
          setDocState({
            open: true,
            type,
            tenant: data.tenant,
            billing: data.billing,
            payments: data.payments || [],
            selectedPayment: null,
          });
          return;
        }
      } catch {
        // Fallback to snapshot already in memory
      }
      setDocState({
        open: true,
        type,
        tenant,
        billing: tenant.billing,
        payments: [],
        selectedPayment: null,
      });
    },
    [billingMonth]
  );

  const openReceiptMessage = useCallback(async (tenant: TenantDTO) => {
    let latest: PaymentDTO | null = null;
    try {
      const res = await fetch(
        `/api/payments?tenantId=${encodeURIComponent(tenant.id)}&status=approved`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const data = await res.json();
        const list: PaymentDTO[] = data.payments || [];
        latest =
          list.find((p) => p.billingMonth === tenant.billing.billingMonth) ?? list[0] ?? null;
      }
    } catch {
      // Ignore offline
    }
    setReceiptMsgState({ open: true, tenant, latestPayment: latest });
  }, []);

  const confirmMarkVacant = async () => {
    if (!vacateTenant) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/tenants/${vacateTenant.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "mark_vacant" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to mark vacant.");
      toast(
        `${vacateTenant.fullName} marked as vacated${
          vacateTenant.unitNumber ? ` and Unit ${vacateTenant.unitNumber} is now Vacant` : ""
        }.`,
        "success"
      );
      setVacateTenant(null);
      onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to mark vacant.", "error");
    } finally {
      setBusy(false);
    }
  };

  const confirmDeleteTenant = async () => {
    if (!deleteTenant) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/tenants/${deleteTenant.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to delete tenant.");
      toast(`Deleted tenant ${deleteTenant.fullName}.`, "success");
      setDeleteTenant(null);
      onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to delete tenant.", "error");
    } finally {
      setBusy(false);
    }
  };

  const actions: TenantCardActions = {
    onEdit: (t) => {
      setEditingTenant(t);
      setTenantFormOpen(true);
    },
    onEditBill: (t) => setBillTenant(t),
    onCollectPayment: (t) => {
      setPayTenant(t);
      setPayOpen(true);
    },
    onOpenStatement: (t) => void openDocumentForTenant(t, "statement"),
    onVacateNotice: (t) => setNoticeTenant(t),
    onMarkVacant: (t) => setVacateTenant(t),
    onReceiptMessage: (t) => void openReceiptMessage(t),
    onDelete: (t) => setDeleteTenant(t),
  };

  const openAddTenant = () => {
    setEditingTenant(null);
    setTenantFormOpen(true);
  };

  const openRecordPayment = () => {
    setPayTenant(null);
    setPayOpen(true);
  };

  const modals = (
    <>
      <TenantFormModal
        open={tenantFormOpen}
        onClose={() => setTenantFormOpen(false)}
        tenant={editingTenant}
        onSaved={onRefresh}
      />
      <MonthlyBillModal
        open={Boolean(billTenant)}
        onClose={() => setBillTenant(null)}
        tenant={billTenant}
        onSaved={onRefresh}
      />
      <PaymentFormModal
        open={payOpen}
        onClose={() => setPayOpen(false)}
        preselectedTenant={payTenant}
        defaultBillingMonth={billingMonth}
        onSaved={() => onRefresh()}
      />
      <VacateNoticeModal
        open={Boolean(noticeTenant)}
        onClose={() => setNoticeTenant(null)}
        tenant={noticeTenant}
        onSaved={onRefresh}
      />
      <ReceiptMessageModal
        open={receiptMsgState.open}
        onClose={() => setReceiptMsgState({ open: false, tenant: null, latestPayment: null })}
        tenant={receiptMsgState.tenant}
        latestPayment={receiptMsgState.latestPayment}
        onOpenPrintable={
          receiptMsgState.tenant
            ? () => void openDocumentForTenant(receiptMsgState.tenant!, "receipt")
            : undefined
        }
      />
      <OfficialDocumentModal
        open={docState.open}
        onClose={() => setDocState((s) => ({ ...s, open: false }))}
        initialType={docState.type}
        tenant={docState.tenant}
        billing={docState.billing}
        payments={docState.payments}
        selectedPayment={docState.selectedPayment}
      />
      <ConfirmDialog
        open={Boolean(vacateTenant)}
        onClose={() => setVacateTenant(null)}
        onConfirm={() => void confirmMarkVacant()}
        loading={busy}
        title="Mark Tenant Vacated & Unit Vacant?"
        description={
          vacateTenant
            ? `This will move ${vacateTenant.fullName} to Vacated status (preserving their payment history) and mark ${
                vacateTenant.unitNumber ? `Unit ${vacateTenant.unitNumber}` : "their assigned unit"
              } as Vacant for new tenants.`
            : ""
        }
        confirmLabel="Mark Vacant"
      />
      <ConfirmDialog
        open={Boolean(deleteTenant)}
        onClose={() => setDeleteTenant(null)}
        onConfirm={() => void confirmDeleteTenant()}
        loading={busy}
        danger
        title="Delete Tenant Record?"
        description={
          deleteTenant
            ? `Permanently delete ${deleteTenant.fullName} along with their bills, payment history, and requests? To keep historical records, use "Mark Vacant" instead.`
            : ""
        }
        confirmLabel="Delete Permanently"
      />
    </>
  );

  return { actions, openAddTenant, openRecordPayment, modals };
}
