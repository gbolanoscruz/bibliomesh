"use client";

import { useEffect, useState } from "react";
import type { SyntheticEvent } from "react";
import { biblioApi, BookCopy, PhysicalCondition } from "@/lib/api";

interface EditCopyModalProps {
  readonly bookTitle: string;
  readonly copy: BookCopy | null;
  readonly onClose: () => void;
  readonly onSaved: (updated: BookCopy) => void;
}

export function EditCopyModal({
  bookTitle,
  copy,
  onClose,
  onSaved,
}: EditCopyModalProps) {
  const [status, setStatus] = useState("AVAILABLE");
  const [physicalCondition, setPhysicalCondition] =
    useState<PhysicalCondition>("GOOD");
  const [unavailableReason, setUnavailableReason] = useState("");
  const [unavailableNotes, setUnavailableNotes] = useState("");
  const [inLibrary, setInLibrary] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!copy) return;
    setStatus(copy.status || "AVAILABLE");
    setPhysicalCondition(copy.physicalCondition || "GOOD");
    setUnavailableReason(copy.unavailableReason || "");
    setUnavailableNotes(copy.unavailableNotes || "");
    setInLibrary(copy.inLibrary ?? true);
    setError(null);
  }, [copy]);

  useEffect(() => {
    if (!copy) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [copy, onClose]);

  if (!copy) return null;

  async function handleSubmit(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!copy) return;
    setSaving(true);
    setError(null);
    try {
      const updated = await biblioApi.updateCopyStatus(copy.id, {
        status,
        physicalCondition,
        unavailableReason:
          status === "AVAILABLE" ? undefined : unavailableReason.trim() || undefined,
        unavailableNotes:
          status === "AVAILABLE" ? undefined : unavailableNotes.trim() || undefined,
        inLibrary,
      });
      onSaved(updated);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo actualizar el ejemplar"
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Cerrar ventana"
        onClick={onClose}
        className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm"
      />
      <dialog
        open
        aria-label={`Editar ejemplar ${copy.inscriptionNumber}`}
        className="relative z-10 m-0 w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-6 text-slate-100 shadow-2xl"
      >
        <div className="mb-4 flex items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-white">
              Ejemplar #{copy.inscriptionNumber}
            </h2>
            <p className="text-xs text-slate-400">{bookTitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="rounded-full bg-slate-800 px-2.5 py-1 text-sm font-bold text-slate-300 hover:bg-slate-700 hover:text-white"
          >
            ×
          </button>
        </div>

        {error && (
          <div className="mb-3 rounded-lg border border-rose-700/60 bg-rose-950/50 px-3 py-2 text-xs text-rose-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label
              htmlFor="edit-copy-physical-condition"
              className="mb-1 block text-xs font-medium text-slate-300"
            >
              Estado físico del ejemplar
            </label>
            <select
              id="edit-copy-physical-condition"
              value={physicalCondition}
              onChange={(e) =>
                setPhysicalCondition(e.target.value as PhysicalCondition)
              }
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            >
              <option value="EXCELLENT">🟢 Excelente</option>
              <option value="GOOD">🔵 Bueno</option>
              <option value="FAIR">🟡 Regular</option>
              <option value="POOR">🔴 Mal estado</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="edit-copy-status"
              className="mb-1 block text-xs font-medium text-slate-300"
            >
              Disponibilidad
            </label>
            <select
              id="edit-copy-status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            >
              <option value="AVAILABLE">Disponible (AVAILABLE)</option>
              <option value="DAMAGED">Dañado / En reparación (DAMAGED)</option>
              <option value="LOST">Extraviado (LOST)</option>
              <option value="WITHDRAWN">Dado de baja (WITHDRAWN)</option>
              {status === "LOANED" && (
                <option value="LOANED">Prestado (LOANED)</option>
              )}
            </select>
          </div>

          {status !== "AVAILABLE" && (
            <>
              <input
                value={unavailableReason}
                onChange={(e) => setUnavailableReason(e.target.value)}
                placeholder="Motivo (ej. hojas sueltas, portada rota)"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
              />
              <textarea
                rows={2}
                value={unavailableNotes}
                onChange={(e) => setUnavailableNotes(e.target.value)}
                placeholder="Notas adicionales (opcional)"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
              />
            </>
          )}

          <label className="flex items-center gap-2 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={inLibrary}
              onChange={(e) => setInLibrary(e.target.checked)}
              className="rounded border-slate-600"
            />
            <span>Verificado físicamente en biblioteca (inventario)</span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-slate-800 px-4 py-2 text-sm font-semibold text-slate-200 hover:bg-slate-700"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
            >
              {saving ? "Guardando..." : "Guardar estado"}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}