"use client";

import React, { useCallback, useEffect, useState } from "react";
import { BellRing, MessageSquareWarning, Trash2, Wrench } from "lucide-react";
import { ManagerShell } from "@/components/layout/ManagerShell";
import { useToast } from "@/components/providers/AppProviders";
import { ConfirmDialog, EmptyState, Modal, RequestStatusBadge } from "@/components/ui/primitives";
import { formatDateDisplay } from "@/lib/format";
import { fetchWithOfflineCache } from "@/lib/offline-cache";
import type { RequestStatus, TenantRequestDTO } from "@/lib/types";

export default function RequestsPage() {
  const { toast } = useToast();
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [requests, setRequests] = useState<TenantRequestDTO[]>([]);
  const [loading, setLoading] = useState(true);

  const [activeReq, setActiveReq] = useState<TenantRequestDTO | null>(null);
  const [nextStatus, setNextStatus] = useState<RequestStatus>("in_progress");
  const [responseText, setResponseText] = useState("");
  const [applyNotice, setApplyNotice] = useState(false);
  const [deleting, setDeleting] = useState<TenantRequestDTO | null>(null);
  const [saving, setSaving] = useState(false);

  const loadRequests = useCallback(async () => {
    setLoading(true);
    const qs = new URLSearchParams({ type: typeFilter, status: statusFilter }).toString();
    try {
      const res = await fetchWithOfflineCache<{ requests: TenantRequestDTO[] }>(
        `/api/requests?${qs}`,
        `requests:${qs}`
      );
      setRequests(res.data.requests || []);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to load requests.", "error");
    } finally {
      setLoading(false);
    }
  }, [typeFilter, statusFilter, toast]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadRequests();
    }, 0);
    return () => window.clearTimeout(id);
  }, [loadRequests]);

  const openManage = (r: TenantRequestDTO) => {
    setActiveReq(r);
    setNextStatus(r.status);
    setResponseText(r.managerResponse || "");
    setApplyNotice(false);
  };

  const handleSave = async () => {
    if (!activeReq) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/requests/${activeReq.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: nextStatus,
          managerResponse: responseText,
          applyVacateNotice: activeReq.type === "notice" ? applyNotice : false,
        }),
      });
      if (!res.ok) throw new Error("Failed to update request.");
      toast("Request updated.", "success");
      setActiveReq(null);
      void loadRequests();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to update request.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/requests/${deleting.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete request.");
      toast("Request deleted.", "success");
      setDeleting(null);
      void loadRequests();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to delete.", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <ManagerShell
      title="Requests & Notices"
      subtitle="Maintenance issues and vacate notices submitted from the Tenant Portal"
    >
      <div className="mb-5 flex flex-wrap items-center gap-3 rounded-2xl border border-cream-300 bg-white p-4">
        <div className="inline-flex rounded-xl bg-cream-100 p-1">
          {[
            { id: "all", label: "All" },
            { id: "maintenance", label: "Maintenance" },
            { id: "notice", label: "Notices" },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTypeFilter(t.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                typeFilter === t.id ? "bg-forest-900 text-white" : "text-ink-700"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="field-input w-auto min-w-[160px]"
        >
          <option value="all">All Statuses</option>
          <option value="open">Open</option>
          <option value="in_progress">In Progress</option>
          <option value="resolved">Resolved</option>
          <option value="dismissed">Dismissed</option>
        </select>
      </div>

      {loading && requests.length === 0 ? (
        <div className="h-32 animate-pulse rounded-2xl border border-cream-200 bg-white" />
      ) : requests.length === 0 ? (
        <EmptyState
          icon={MessageSquareWarning}
          title="No maintenance issues or notices"
          description="When tenants report a maintenance issue or submit a notice from the Tenant Portal (/tenant), it will appear here for review and response."
        />
      ) : (
        <div className="space-y-3">
          {requests.map((r) => (
            <div key={r.id} className="rounded-2xl border border-cream-300 bg-white p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        r.type === "notice"
                          ? "bg-orange-100 text-orange-800"
                          : "bg-forest-100 text-forest-900"
                      }`}
                    >
                      {r.type === "notice" ? (
                        <BellRing className="h-3 w-3" />
                      ) : (
                        <Wrench className="h-3 w-3" />
                      )}
                      {r.type === "notice" ? "Notice" : "Maintenance"}
                    </span>
                    <RequestStatusBadge status={r.status} />
                    {r.priority === "urgent" && (
                      <span className="rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-bold text-white uppercase">
                        Urgent
                      </span>
                    )}
                  </div>
                  <h3 className="mt-2 text-sm font-bold text-ink-900 sm:text-base">{r.subject}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-ink-700">{r.description}</p>
                  <p className="mt-2 text-[11px] text-ink-500">
                    <strong className="text-ink-800">{r.tenantName}</strong>
                    {r.tenantPhone ? ` (${r.tenantPhone})` : ""}
                    {r.plotName ? ` • ${r.plotName}` : ""}
                    {r.unitNumber ? ` — Unit ${r.unitNumber}` : ""} • Submitted{" "}
                    {formatDateDisplay(r.createdAt)}
                    {r.preferredDate ? ` • Target Date: ${formatDateDisplay(r.preferredDate)}` : ""}
                  </p>
                  {r.managerResponse && (
                    <div className="mt-3 rounded-xl border border-forest-100 bg-forest-50 px-3 py-2 text-xs text-forest-900">
                      <strong>Manager response:</strong> {r.managerResponse}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openManage(r)}
                    className="rounded-xl bg-forest-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-forest-800"
                  >
                    Update / Reply
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleting(r)}
                    className="rounded-xl border border-red-200 p-1.5 text-red-600 hover:bg-red-50"
                    aria-label="Delete request"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(activeReq)}
        onClose={() => setActiveReq(null)}
        title="Update Request / Reply"
        subtitle={activeReq ? `${activeReq.subject} — ${activeReq.tenantName}` : ""}
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <div>
            <label className="field-label">Status</label>
            <select
              value={nextStatus}
              onChange={(e) => setNextStatus(e.target.value as RequestStatus)}
              className="field-input"
            >
              <option value="open">Open</option>
              <option value="in_progress">In Progress</option>
              <option value="resolved">Resolved</option>
              <option value="dismissed">Dismissed</option>
            </select>
          </div>
          <div>
            <label className="field-label">Response to Tenant</label>
            <textarea
              rows={3}
              value={responseText}
              onChange={(e) => setResponseText(e.target.value)}
              placeholder="Write an update visible in the tenant's portal..."
              className="field-input"
            />
          </div>
          {activeReq?.type === "notice" && (
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-orange-200 bg-orange-50 px-3 py-2 text-xs text-orange-900">
              <input
                type="checkbox"
                checked={applyNotice}
                onChange={(e) => setApplyNotice(e.target.checked)}
                className="h-4 w-4 accent-orange-700"
              />
              Also mark this tenant as <strong>On Notice</strong> in the rent roll
            </label>
          )}
          <div className="flex justify-end gap-2 border-t border-cream-200 pt-3">
            <button
              type="button"
              onClick={() => setActiveReq(null)}
              className="rounded-xl border border-cream-300 px-4 py-2 text-sm font-semibold text-ink-700"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="rounded-xl bg-forest-900 px-4 py-2 text-sm font-semibold text-white hover:bg-forest-800"
            >
              {saving ? "Saving..." : "Save Update"}
            </button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={() => void handleDelete()}
        loading={saving}
        danger
        title="Delete Request?"
        description="This will permanently remove the request from both the manager and tenant views."
        confirmLabel="Delete"
      />
    </ManagerShell>
  );
}
