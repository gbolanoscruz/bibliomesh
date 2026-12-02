import type { IllStatus } from "@/lib/api";

export type DirectionFilter = "ALL" | "INCOMING" | "OUTGOING";

export type TransitionAction =
  | "approve"
  | "dispatch"
  | "receive"
  | "return"
  | "complete"
  | "reject"
  | "cancel";

export const STATUS_META: Record<IllStatus, { label: string; badgeClass: string }> = {
  REQUESTED: {
    label: "Solicitado",
    badgeClass: "bg-amber-500/20 text-amber-300 border-amber-500/40",
  },
  APPROVED: {
    label: "Aprobado",
    badgeClass: "bg-sky-500/20 text-sky-300 border-sky-500/40",
  },
  LOANED_INTERLIBRARY: {
    label: "En tránsito / Prestado",
    badgeClass: "bg-indigo-500/20 text-indigo-300 border-indigo-500/40",
  },
  RECEIVED: {
    label: "Recibido en destino",
    badgeClass: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40",
  },
  RETURNED_TO_ORIGIN: {
    label: "Devuelto a origen",
    badgeClass: "bg-purple-500/20 text-purple-300 border-purple-500/40",
  },
  COMPLETED: {
    label: "Completado",
    badgeClass: "bg-slate-600/30 text-slate-300 border-slate-500/40",
  },
  REJECTED: {
    label: "Rechazado",
    badgeClass: "bg-rose-500/20 text-rose-300 border-rose-500/40",
  },
  CANCELLED: {
    label: "Cancelado",
    badgeClass: "bg-slate-700/40 text-slate-400 border-slate-600/40",
  },
};

export const ACTION_LABELS: Record<TransitionAction, string> = {
  approve: "Aprobar solicitud",
  dispatch: "Despachar ejemplar",
  receive: "Confirmar recepción",
  return: "Marcar devolución a origen",
  complete: "Completar y reingresar ejemplar",
  reject: "Rechazar solicitud",
  cancel: "Cancelar solicitud",
};

export function defaultDueDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 15);
  return d.toISOString().slice(0, 10);
}