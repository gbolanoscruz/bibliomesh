"use client";

import { useEffect, useState } from "react";
import type { SyntheticEvent } from "react";
import { biblioApi, IllLoanRecord } from "@/lib/api";
import {
  ACTION_LABELS,
  defaultDueDate,
  STATUS_META,
  TransitionAction,
} from "./interlibraryMeta";

export interface PendingIllAction {
  readonly loan: IllLoanRecord;
  readonly action: TransitionAction;
}

interface IllActionModalProps {
  readonly pendingAction: PendingIllAction | null;
  readonly onClose: () => void;
  readonly onCompleted: () => Promise<void>;
  readonly onBanner: (banner: { type: "ok" | "err"; msg: string } | null) => void;
}

export function IllActionModal({
  pendingAction,
  onClose,
  onCompleted,
  onBanner,
}: IllActionModalProps) {
  const [actionNotes, setActionNotes] = useState("");
  const [approveDueDate, setApproveDueDate] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!pendingAction) return;
    setActionNotes("");
    setApproveDueDate(pendingAction.loan.dueDate || defaultDueDate());
  }, [pendingAction]);

  useEffect(() => {
    if (!pendingAction) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pendingAction, onClose]);

  if (!pendingAction) return null;

  async function handleSubmit(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!pendingAction) return;
    setSubmitting(true);
    onBanner(null);
    const { loan, action } = pendingAction;
    const notes = actionNotes.trim() || undefined;

    try {
      let updated: IllLoanRecord;
      switch (action) {
        case "approve":
          updated = await biblioApi.approveInterlibraryLoan(loan.id, {
            dueDate: approveDueDate || null,
            notes: notes ?? null,
          });
          break;
        case "dispatch":
          updated = await biblioApi.dispatchInterlibraryLoan(loan.id, notes);
          break;
        case "receive":
          updated = await biblioApi.receiveInterlibraryLoan(loan.id, notes);
          break;
        case "return":
          updated = await biblioApi.returnInterlibraryLoan(loan.id, notes);
          break;
        case "complete":
          updated = await biblioApi.completeInterlibraryLoan(loan.id, notes);
          break;
        case "reject":
          updated = await biblioApi.rejectInterlibraryLoan(loan.id, notes);
          break;
        case "cancel":
          updated = await biblioApi.cancelInterlibraryLoan(loan.id, notes);
          break;
      }

      onBanner({
        type: "ok",
        msg: `Solicitud ${updated.requestCode} actualizada a ${STATUS_META[updated.status].label}.`,
      });
      onClose();
      await onCompleted();
    } catch (err) {
      onBanner({
        type: "err",
        msg:
          err instanceof Error
            ? err.message
            : "No se pudo actualizar la solicitud",
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Cerrar confirmación"
        onClick={onClose}
        className="fixed inset-0 bg-black/70 backdrop-blur-sm"
      />
      <dialog
        open
        aria-label={ACTION_LABELS[pendingAction.action]}
        className="relative z-10 m-0 w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-6 text-slate-100 shadow-xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <h3 className="text-lg font-semibold text-slate-100">
            {ACTION_LABELS[pendingAction.action]}
          </h3>
          <p className="text-xs text-slate-400">
            {pendingAction.loan.requestCode} · {pendingAction.loan.title}
          </p>
          {pendingAction.action === "approve" && (
            <label className="block text-xs text-slate-300">
              <span className="block">Fecha de vencimiento acordada</span>
              <input
                type="date"
                value={approveDueDate}
                onChange={(e) => setApproveDueDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
              />
            </label>
          )}
          <label className="block text-xs text-slate-300">
            <span className="block">Observaciones (opcional)</span>
            <textarea
              rows={3}
              value={actionNotes}
              onChange={(e) => setActionNotes(e.target.value)}
              placeholder="Ej. Entregado con mensajero / reingresado en buen estado"
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
            />
          </label>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-700 px-4 py-2 text-xs text-slate-300 hover:bg-slate-800"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
            >
              {submitting ? "Guardando..." : "Confirmar"}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}