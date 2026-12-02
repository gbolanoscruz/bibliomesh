"use client";

import type { IllLoanRecord } from "@/lib/api";
import {
  DirectionFilter,
  STATUS_META,
  TransitionAction,
} from "./interlibraryMeta";

const DIRECTION_OPTIONS: readonly [DirectionFilter, string][] = [
  ["ALL", "Todas"],
  ["INCOMING", "Recibidas (Presto)"],
  ["OUTGOING", "Enviadas (Pido)"],
];

interface IllLoansListProps {
  readonly loans: readonly IllLoanRecord[];
  readonly direction: DirectionFilter;
  readonly loading: boolean;
  readonly isSuperAdmin: boolean;
  readonly adminSchoolId: number | null;
  readonly onDirectionChange: (direction: DirectionFilter) => void;
  readonly onRefresh: () => void;
  readonly onSelectAction: (loan: IllLoanRecord, action: TransitionAction) => void;
}

export function IllLoansList({
  loans,
  direction,
  loading,
  isSuperAdmin,
  adminSchoolId,
  onDirectionChange,
  onRefresh,
  onSelectAction,
}: IllLoansListProps) {
  function canActAsLending(loan: IllLoanRecord): boolean {
    return (
      isSuperAdmin ||
      (adminSchoolId != null && adminSchoolId === loan.lendingSchoolId)
    );
  }

  function canActAsRequesting(loan: IllLoanRecord): boolean {
    return (
      isSuperAdmin ||
      (adminSchoolId != null && adminSchoolId === loan.requestingSchoolId)
    );
  }

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-base font-semibold text-slate-100">
          Solicitudes y Custodia ({loans.length})
        </h3>
        <div className="flex flex-wrap items-center gap-2">
          {DIRECTION_OPTIONS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => onDirectionChange(key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                direction === key
                  ? "bg-emerald-500 text-slate-950"
                  : "bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-60"
          >
            {loading ? "Cargando..." : "Actualizar"}
          </button>
        </div>
      </div>

      {loans.length === 0 ? (
        <p className="rounded-xl border border-slate-800 bg-slate-950/60 p-6 text-center text-sm text-slate-400">
          No hay solicitudes interbibliotecarias registradas en esta vista.
        </p>
      ) : (
        <div className="space-y-3">
          {loans.map((loan) => {
            const meta = STATUS_META[loan.status];
            const isLending = canActAsLending(loan);
            const isRequesting = canActAsRequesting(loan);

            return (
              <div
                key={loan.id}
                className="rounded-xl border border-slate-800 bg-slate-950/70 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-emerald-400">
                        {loan.requestCode}
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                      {loan.copyInscriptionNumber && (
                        <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-xs text-slate-300">
                          Ejemplar #{loan.copyInscriptionNumber}
                        </span>
                      )}
                    </div>
                    <h4 className="font-semibold text-slate-100">
                      {loan.title}
                    </h4>
                    <p className="text-xs text-slate-400">
                      {loan.author || "Sin autor"}
                      {loan.isbn ? ` · ISBN ${loan.isbn}` : ""}
                    </p>
                    <p className="text-xs text-slate-300">
                      <strong>Origen (presta):</strong> {loan.lendingSchoolName}{" "}
                      ({loan.lendingSchoolCode}) ·{" "}
                      <strong>Destino (solicita):</strong>{" "}
                      {loan.requestingSchoolName} ({loan.requestingSchoolCode})
                    </p>
                    <p className="text-xs text-slate-400">
                      Vencimiento sugerido:{" "}
                      <strong className="text-slate-200">
                        {loan.dueDate || "Sin definir"}
                      </strong>
                      {loan.requestNotes
                        ? ` · Nota solicitud: ${loan.requestNotes}`
                        : ""}
                      {loan.responseNotes
                        ? ` · Nota respuesta: ${loan.responseNotes}`
                        : ""}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {loan.status === "REQUESTED" && isLending && (
                      <>
                        <button
                          type="button"
                          onClick={() => onSelectAction(loan, "approve")}
                          className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                        >
                          Aprobar
                        </button>
                        <button
                          type="button"
                          onClick={() => onSelectAction(loan, "reject")}
                          className="rounded-lg bg-rose-500/20 px-3 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/30"
                        >
                          Rechazar
                        </button>
                      </>
                    )}

                    {loan.status === "APPROVED" && isLending && (
                      <>
                        <button
                          type="button"
                          onClick={() => onSelectAction(loan, "dispatch")}
                          className="rounded-lg bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-400"
                        >
                          Despachar
                        </button>
                        <button
                          type="button"
                          onClick={() => onSelectAction(loan, "reject")}
                          className="rounded-lg bg-rose-500/20 px-3 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/30"
                        >
                          Rechazar
                        </button>
                      </>
                    )}

                    {(loan.status === "REQUESTED" ||
                      loan.status === "APPROVED") &&
                      isRequesting && (
                        <button
                          type="button"
                          onClick={() => onSelectAction(loan, "cancel")}
                          className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
                        >
                          Cancelar
                        </button>
                      )}

                    {loan.status === "LOANED_INTERLIBRARY" && isRequesting && (
                      <button
                        type="button"
                        onClick={() => onSelectAction(loan, "receive")}
                        className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                      >
                        Confirmar recepción
                      </button>
                    )}

                    {loan.status === "RECEIVED" && isRequesting && (
                      <button
                        type="button"
                        onClick={() => onSelectAction(loan, "return")}
                        className="rounded-lg bg-purple-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-purple-400"
                      >
                        Devolver a origen
                      </button>
                    )}

                    {loan.status === "RETURNED_TO_ORIGIN" && isLending && (
                      <button
                        type="button"
                        onClick={() => onSelectAction(loan, "complete")}
                        className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                      >
                        Completar y reingresar
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}