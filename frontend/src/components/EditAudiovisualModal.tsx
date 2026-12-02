"use client";

import { useEffect, useState } from "react";
import type { SyntheticEvent } from "react";
import { AudiovisualResource, biblioApi } from "@/lib/api";

interface EditAudiovisualModalProps {
  readonly item: AudiovisualResource | null;
  readonly onClose: () => void;
  readonly onSaved: (updated: AudiovisualResource) => void;
}

export function EditAudiovisualModal({
  item,
  onClose,
  onSaved,
}: EditAudiovisualModalProps) {
  const [inscriptionNumber, setInscriptionNumber] = useState("");
  const [itemType, setItemType] = useState("");
  const [description, setDescription] = useState("");
  const [author, setAuthor] = useState("");
  const [publisher, setPublisher] = useState("");
  const [country, setCountry] = useState("");
  const [publicationYear, setPublicationYear] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!item) return;
    setInscriptionNumber(item.inscriptionNumber || "");
    setItemType(item.itemType || "");
    setDescription(item.description || "");
    setAuthor(item.author || "");
    setPublisher(item.publisher || "");
    setCountry(item.country || "");
    setPublicationYear(item.publicationYear || "");
    setError(null);
  }, [item]);

  useEffect(() => {
    if (!item) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [item, onClose]);

  if (!item) return null;

  async function handleSubmit(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!item) return;
    setSaving(true);
    setError(null);
    try {
      const updated = await biblioApi.updateAudiovisual(item.id, {
        inscriptionNumber: inscriptionNumber.trim(),
        itemType: itemType.trim(),
        description: description.trim() || undefined,
        author: author.trim() || undefined,
        publisher: publisher.trim() || undefined,
        country: country.trim() || undefined,
        publicationYear: publicationYear.trim() || undefined,
      });
      onSaved(updated);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudieron guardar los cambios"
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
        aria-label={`Editar ${item.inscriptionNumber}`}
        className="relative z-10 m-0 w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-900 p-6 text-slate-100 shadow-2xl"
      >
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-white">
            ✏️ Editar Audiovisual / Material Didáctico
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar edición"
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
          <div className="grid grid-cols-2 gap-2">
            <input
              required
              value={inscriptionNumber}
              onChange={(e) => setInscriptionNumber(e.target.value)}
              placeholder="Inscripción (ej. A-00402) (*)"
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm"
            />
            <input
              required
              value={itemType}
              onChange={(e) => setItemType(e.target.value)}
              placeholder="Tipo (DVD, Mapa, Lámina...) (*)"
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Descripción o título del material"
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          />
          <input
            value={author}
            onChange={(e) => setAuthor(e.target.value)}
            placeholder="Autor / Creador"
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          />
          <div className="grid grid-cols-3 gap-2">
            <input
              value={publisher}
              onChange={(e) => setPublisher(e.target.value)}
              placeholder="Editorial"
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            />
            <input
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              placeholder="País"
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            />
            <input
              value={publicationYear}
              onChange={(e) => setPublicationYear(e.target.value)}
              placeholder="Año"
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            />
          </div>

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
              {saving ? "Guardando..." : "Guardar cambios"}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}