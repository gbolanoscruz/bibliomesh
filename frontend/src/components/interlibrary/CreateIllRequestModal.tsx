"use client";

import { useEffect, useState } from "react";
import type { SyntheticEvent } from "react";
import { biblioApi, PartnerAvailabilityItem } from "@/lib/api";
import { defaultDueDate } from "./interlibraryMeta";

interface CreateIllRequestModalProps {
  readonly target: PartnerAvailabilityItem | null;
  readonly isSuperAdmin: boolean;
  readonly requestingSchoolId: number | null;
  readonly onClose: () => void;
  readonly onCreated: () => Promise<void>;
  readonly onBanner: (banner: { type: "ok" | "err"; msg: string } | null) => void;
}

export function CreateIllRequestModal({
  target,
  isSuperAdmin,
  requestingSchoolId,
  onClose,
  onCreated,
  onBanner,
}: CreateIllRequestModalProps) {
  const [desiredDueDate, setDesiredDueDate] = useState(defaultDueDate());
  const [requestNotes, setRequestNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!target) return;
    setDesiredDueDate(defaultDueDate());
    setRequestNotes("");
  }, [target]);

  useEffect(() => {
    if (!target) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [target, onClose]);

  if (!target) return null;

  async function handleSubmit(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!target) return;
    setSubmitting(true);
    onBanner(null);
    try {
      const created = await biblioApi.createInterlibraryRequest({
        lendingSchoolId: target.lendingSchoolId,
        titleId: target.titleId,
        desiredDueDate: desiredDueDate || null,
        notes: requestNotes.trim() || null,
        requestingSchoolId: isSuperAdmin ? requestingSchoolId : null,
      });
      onBanner({
        type: "ok",
        msg: `Solicitud ${created.requestCode} enviada a ${created.lendingSchoolName}.`,
      });
      onClose();
      await onCreated();
    } catch (err) {
      onBanner({
        type: "err",
        msg:
          err instanceof Error
            ? err.message
            : "No se pudo crear la solicitud interbibliotecaria",
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Cerrar solicitud"
        onClick={onClose}
        className="fixed inset-0 bg-black/70 backdrop-blur-sm"
      />
      <dialog
        open
        aria-label="Solicitar préstamo interbibliotecario"
        className="relative z-10 m-0 w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-6 text-slate-100 shadow-xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <h3 className="text-lg font-semibold text-slate-100">
            Solicitar préstamo interbibliotecario
          </h3>
          <div className="rounded-xl bg-slate-950/70 p-3 text-xs text-slate-300">
            <p className="font-semibold text-slate-100">{target.title}</p>
            <p className="mt-1 text-slate-400">
              Biblioteca socia: {target.lendingSchoolName} (
              {target.availableCopies} disp.)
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
            <span className="block">
              Notas institucionales (sin datos de estudiantes)
            </span>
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
              {submitting ? "Enviando..." : "Enviar solicitud"}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}