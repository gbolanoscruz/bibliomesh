"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { SyntheticEvent } from "react";
import {
  biblioApi,
  IllLoanRecord,
  IllStatus,
  PartnerAvailabilityItem,
  SchoolOption,
} from "@/lib/api";
import { AdminSession } from "@/lib/session";

interface InterlibraryTabProps {
  readonly adminSession: AdminSession | null;
  readonly schools: readonly SchoolOption[];
  readonly selectedSchoolCode: string;
  readonly onBanner: (banner: { type: "ok" | "err"; msg: string } | null) => void;
}

type DirectionFilter = "ALL" | "INCOMING" | "OUTGOING";
type TransitionAction =
  | "approve"
  | "dispatch"
  | "receive"
  | "return"
  | "complete"
  | "reject"
  | "cancel";

const STATUS_META: Record<IllStatus, { label: string; badgeClass: string }> = {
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

const ACTION_LABELS: Record<TransitionAction, string> = {
  approve: "Aprobar solicitud",
  dispatch: "Despachar ejemplar",
  receive: "Confirmar recepción",
  return: "Marcar devolución a origen",
  complete: "Completar y reingresar ejemplar",
  reject: "Rechazar solicitud",
  cancel: "Cancelar solicitud",
};

function defaultDueDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 15);
  return d.toISOString().slice(0, 10);
}

export function InterlibraryTab({
  adminSession,
  schools,
  selectedSchoolCode,
  onBanner,
}: InterlibraryTabProps) {
  const isSuperAdmin = adminSession?.role === "SUPER_ADMIN";

  const activeSchoolId = useMemo(() => {
    if (!isSuperAdmin && adminSession?.schoolId) {
      return adminSession.schoolId;
    }
    const matched = schools.find(
      (s) => s.code.toUpperCase() === selectedSchoolCode.toUpperCase()
    );
    return matched?.id ?? schools[0]?.id ?? null;
  }, [isSuperAdmin, adminSession?.schoolId, schools, selectedSchoolCode]);

  const [superAdminSchoolId, setSuperAdminSchoolId] = useState<string>("");
  useEffect(() => {
    if (isSuperAdmin && activeSchoolId && !superAdminSchoolId) {
      setSuperAdminSchoolId(String(activeSchoolId));
    }
  }, [isSuperAdmin, activeSchoolId, superAdminSchoolId]);

  const effectiveRequestingSchoolId = isSuperAdmin
    ? Number(superAdminSchoolId) || activeSchoolId
    : adminSession?.schoolId ?? null;

  // Búsqueda en escuelas socias
  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [availability, setAvailability] = useState<PartnerAvailabilityItem[]>(
    []
  );
  const [hasSearched, setHasSearched] = useState(false);

  // Modal para solicitar préstamo
  const [requestTarget, setRequestTarget] =
    useState<PartnerAvailabilityItem | null>(null);
  const [desiredDueDate, setDesiredDueDate] = useState(defaultDueDate());
  const [requestNotes, setRequestNotes] = useState("");
  const [submittingRequest, setSubmittingRequest] = useState(false);

  // Bandeja de préstamos ILL
  const [direction, setDirection] = useState<DirectionFilter>("ALL");
  const [loans, setLoans] = useState<IllLoanRecord[]>([]);
  const [loadingLoans, setLoadingLoans] = useState(false);

  // Modal de transición de estado
  const [pendingAction, setPendingAction] = useState<{
    loan: IllLoanRecord;
    action: TransitionAction;
  } | null>(null);
  const [actionNotes, setActionNotes] = useState("");
  const [approveDueDate, setApproveDueDate] = useState("");
  const [submittingAction, setSubmittingAction] = useState(false);

  const loadLoans = useCallback(
    async (dir: DirectionFilter = direction) => {
      setLoadingLoans(true);
      try {
        const list = await biblioApi.listInterlibraryLoans(dir);
        setLoans(list);
      } catch (err) {
        onBanner({
          type: "err",
          msg:
            err instanceof Error
              ? err.message
              : "No se pudo cargar la bandeja interbibliotecaria",
        });
      } finally {
        setLoadingLoans(false);
      }
    },
    [direction, onBanner]
  );

  useEffect(() => {
    void loadLoans(direction);
  }, [direction, loadLoans]);

  async function handleSearch(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    const q = searchQuery.trim();
    if (q.length < 2) {
      onBanner({
        type: "err",
        msg: "Ingresa al menos 2 caracteres para buscar en bibliotecas socias.",
      });
      return;
    }
    setSearching(true);
    setHasSearched(true);
    onBanner(null);
    try {
      const results = await biblioApi.searchInterlibraryAvailability(
        q,
        isSuperAdmin ? effectiveRequestingSchoolId ?? undefined : undefined
      );
      setAvailability(results);
    } catch (err) {
      onBanner({
        type: "err",
        msg:
          err instanceof Error
            ? err.message
            : "Error al buscar disponibilidad en bibliotecas socias",
      });
    } finally {
      setSearching(false);
    }
  }

  async function handleCreateRequest(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!requestTarget) return;
    setSubmittingRequest(true);
    onBanner(null);
    try {
      const created = await biblioApi.createInterlibraryRequest({
        lendingSchoolId: requestTarget.lendingSchoolId,
        titleId: requestTarget.titleId,
        desiredDueDate: desiredDueDate || null,
        notes: requestNotes.trim() || null,
        requestingSchoolId: isSuperAdmin ? effectiveRequestingSchoolId : null,
      });
      onBanner({
        type: "ok",
        msg: `Solicitud ${created.requestCode} enviada a ${created.lendingSchoolName}.`,
      });
      setRequestTarget(null);
      setRequestNotes("");
      setDesiredDueDate(defaultDueDate());
      await loadLoans(direction);
    } catch (err) {
      onBanner({
        type: "err",
        msg:
          err instanceof Error
            ? err.message
            : "No se pudo crear la solicitud interbibliotecaria",
      });
    } finally {
      setSubmittingRequest(false);
    }
  }

  function openActionModal(loan: IllLoanRecord, action: TransitionAction) {
    setPendingAction({ loan, action });
    setActionNotes("");
    setApproveDueDate(loan.dueDate || defaultDueDate());
  }

  async function handleConfirmAction(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!pendingAction) return;
    setSubmittingAction(true);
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
      setPendingAction(null);
      await loadLoans(direction);
    } catch (err) {
      onBanner({
        type: "err",
        msg:
          err instanceof Error
            ? err.message
            : "No se pudo actualizar la solicitud",
      });
    } finally {
      setSubmittingAction(false);
    }
  }

  function canActAsLending(loan: IllLoanRecord): boolean {
    return (
      isSuperAdmin ||
      (adminSession?.schoolId != null &&
        adminSession.schoolId === loan.lendingSchoolId)
    );
  }

  function canActAsRequesting(loan: IllLoanRecord): boolean {
    return (
      isSuperAdmin ||
      (adminSession?.schoolId != null &&
        adminSession.schoolId === loan.requestingSchoolId)
    );
  }

  return (
    <div className="space-y-6">
      {/* 1. Buscador en bibliotecas socias */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-100">
              Préstamo Interbibliotecario (ILL)
            </h2>
            <p className="text-xs text-slate-400">
              Consulta disponibilidad en otras bibliotecas de la red sin
              compartir datos personales de estudiantes.
            </p>
          </div>
          {isSuperAdmin && schools.length > 0 && (
            <label className="flex items-center gap-2 text-xs text-slate-300">
              <span>Solicitar como:</span>
              <select
                value={superAdminSchoolId}
                onChange={(e) => setSuperAdminSchoolId(e.target.value)}
                className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100"
              >
                {schools.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.code})
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        <form onSubmit={handleSearch} className="flex flex-wrap gap-2">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar título, autor o ISBN en bibliotecas socias..."
            className="min-w-[240px] flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={searching}
            className="rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
          >
            {searching ? "Buscando..." : "Buscar disponibilidad"}
          </button>
        </form>

        {hasSearched && (
          <div className="mt-4">
            {availability.length === 0 ? (
              <p className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-sm text-slate-400">
                No se encontraron ejemplares disponibles en otras bibliotecas
                para esa búsqueda.
              </p>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {availability.map((item) => (
                  <div
                    key={`${item.lendingSchoolId}-${item.titleId}`}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-4"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-300">
                          {item.lendingSchoolName} ({item.lendingSchoolCode})
                        </span>
                        <span className="text-xs font-semibold text-slate-300">
                          {item.availableCopies} disp. / {item.totalCopies}
                        </span>
                      </div>
                      <h3 className="mt-2 font-semibold text-slate-100">
                        {item.title}
                      </h3>
                      <p className="text-xs text-slate-400">
                        {item.author || "Autor no registrado"}
                        {item.publicationYear ? ` · ${item.publicationYear}` : ""}
                        {item.isbn ? ` · ISBN ${item.isbn}` : ""}
                        {item.deweyCode ? ` · Dewey ${item.deweyCode}` : ""}
                      </p>
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setRequestTarget(item);
                          setDesiredDueDate(defaultDueDate());
                          setRequestNotes("");
                        }}
                        className="rounded-lg bg-emerald-500/20 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/30"
                      >
                        Solicitar préstamo
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* 2. Bandeja de custodia interbibliotecaria */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-semibold text-slate-100">
            Solicitudes y Custodia ({loans.length})
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ["ALL", "Todas"],
                ["INCOMING", "Recibidas (Presto)"],
                ["OUTGOING", "Enviadas (Pido)"],
              ] as [DirectionFilter, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setDirection(key)}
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
              onClick={() => loadLoans(direction)}
              disabled={loadingLoans}
              className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-60"
            >
              {loadingLoans ? "Cargando..." : "Actualizar"}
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
                        <strong>Origen (presta):</strong>{" "}
                        {loan.lendingSchoolName} ({loan.lendingSchoolCode}) ·{" "}
                        <strong>Destino (solicita):</strong>{" "}
                        {loan.requestingSchoolName} ({loan.requestingSchoolCode}
                        )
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

                    {/* Acciones según rol y estado */}
                    <div className="flex flex-wrap gap-2">
                      {loan.status === "REQUESTED" && isLending && (
                        <>
                          <button
                            type="button"
                            onClick={() => openActionModal(loan, "approve")}
                            className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                          >
                            Aprobar
                          </button>
                          <button
                            type="button"
                            onClick={() => openActionModal(loan, "reject")}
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
                            onClick={() => openActionModal(loan, "dispatch")}
                            className="rounded-lg bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-400"
                          >
                            Despachar
                          </button>
                          <button
                            type="button"
                            onClick={() => openActionModal(loan, "reject")}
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
                            onClick={() => openActionModal(loan, "cancel")}
                            className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
                          >
                            Cancelar
                          </button>
                        )}

                      {loan.status === "LOANED_INTERLIBRARY" &&
                        isRequesting && (
                          <button
                            type="button"
                            onClick={() => openActionModal(loan, "receive")}
                            className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                          >
                            Confirmar recepción
                          </button>
                        )}

                      {loan.status === "RECEIVED" && isRequesting && (
                        <button
                          type="button"
                          onClick={() => openActionModal(loan, "return")}
                          className="rounded-lg bg-purple-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-purple-400"
                        >
                          Devolver a origen
                        </button>
                      )}

                      {loan.status === "RETURNED_TO_ORIGIN" && isLending && (
                        <button
                          type="button"
                          onClick={() => openActionModal(loan, "complete")}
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

      {/* Modal: Nueva solicitud ILL */}
      {requestTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            onSubmit={handleCreateRequest}
            className="w-full max-w-md space-y-4 rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-xl"
          >
            <h3 className="text-lg font-semibold text-slate-100">
              Solicitar préstamo interbibliotecario
            </h3>
            <div className="rounded-xl bg-slate-950/70 p-3 text-xs text-slate-300">
              <p className="font-semibold text-slate-100">
                {requestTarget.title}
              </p>
              <p className="mt-1 text-slate-400">
                Biblioteca socia: {requestTarget.lendingSchoolName} (
                {requestTarget.availableCopies} disp.)
              </p>
            </div>
            <label className="block text-xs text-slate-300">
              <span className="block">Fecha de devolución estimada</span>
              <input
                type="date"
                value={desiredDueDate}
                onChange={(e) => setDesiredDueDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
              />
            </label>
            <label className="block text-xs text-slate-300">
              <span className="block">Notas institucionales (sin datos de estudiantes)</span>
              <textarea
                rows={3}
                value={requestNotes}
                onChange={(e) => setRequestNotes(e.target.value)}
                placeholder="Ej. Requerido para taller de lectura de 4.º grado"
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRequestTarget(null)}
                className="rounded-lg border border-slate-700 px-4 py-2 text-xs text-slate-300 hover:bg-slate-800"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submittingRequest}
                className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
              >
                {submittingRequest ? "Enviando..." : "Enviar solicitud"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Confirmar transición de custodia */}
      {pendingAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            onSubmit={handleConfirmAction}
            className="w-full max-w-md space-y-4 rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-xl"
          >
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
                onClick={() => setPendingAction(null)}
                className="rounded-lg border border-slate-700 px-4 py-2 text-xs text-slate-300 hover:bg-slate-800"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submittingAction}
                className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
              >
                {submittingAction ? "Guardando..." : "Confirmar"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}