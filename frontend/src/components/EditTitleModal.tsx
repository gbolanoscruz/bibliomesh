"use client";

import { useEffect, useState } from "react";
import type { SyntheticEvent } from "react";
import { biblioApi, BibliographicTitle } from "@/lib/api";

interface EditTitleModalProps {
  readonly book: BibliographicTitle | null;
  readonly onClose: () => void;
  readonly onSaved: (updated: BibliographicTitle) => void;
}

function toSafeImageUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

export function EditTitleModal({ book, onClose, onSaved }: EditTitleModalProps) {
  const [isbn, setIsbn] = useState("");
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [publisher, setPublisher] = useState("");
  const [publicationYear, setPublicationYear] = useState("");
  const [deweyCode, setDeweyCode] = useState("");
  const [cutterCode, setCutterCode] = useState("");
  const [coverUrl, setCoverUrl] = useState("");
  const [synopsis, setSynopsis] = useState("");
  const [coverPreviewError, setCoverPreviewError] = useState(false);
  const [lookingUpIsbn, setLookingUpIsbn] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!book) return;
    setIsbn(book.isbn || "");
    setTitle(book.title || "");
    setAuthor(book.author || "");
    setPublisher(book.publisher || "");
    setPublicationYear(book.publicationYear || "");
    setDeweyCode(book.deweyCode || "");
    setCutterCode(book.cutterCode || "");
    setCoverUrl(book.coverUrl || "");
    setSynopsis(book.synopsis || "");
    setCoverPreviewError(false);
    setError(null);
  }, [book]);

  useEffect(() => {
    if (!book) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [book, onClose]);

  if (!book) return null;

  const safeCoverPreviewUrl = toSafeImageUrl(coverUrl);

  async function handleIsbnLookup() {
    if (!isbn.trim()) return;
    setLookingUpIsbn(true);
    setError(null);
    try {
      const res = await biblioApi.lookupIsbn(isbn.trim());
      if (!res.found) {
        setError(`No se encontraron metadatos para el ISBN ${res.isbn}.`);
        return;
      }
      if (res.title) setTitle(res.title);
      if (res.author) setAuthor(res.author);
      if (res.publisher) setPublisher(res.publisher);
      if (res.publicationYear) setPublicationYear(res.publicationYear);
      if (res.synopsis) setSynopsis(res.synopsis);
      if (res.coverUrl) {
        setCoverUrl(res.coverUrl);
        setCoverPreviewError(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error consultando ISBN");
    } finally {
      setLookingUpIsbn(false);
    }
  }

  async function handleSubmit(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!book) return;
    setSaving(true);
    setError(null);
    try {
      const updated = await biblioApi.updateTitle(book.id, {
        isbn: isbn.trim() || undefined,
        title: title.trim(),
        author: author.trim() || undefined,
        publisher: publisher.trim() || undefined,
        publicationYear: publicationYear.trim() || undefined,
        deweyCode: deweyCode.trim() || undefined,
        cutterCode: cutterCode.trim() || undefined,
        coverUrl: coverUrl.trim() || undefined,
        synopsis: synopsis.trim() || undefined,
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
        aria-label={`Editar ${book.title}`}
        className="relative z-10 m-0 max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-6 text-slate-100 shadow-2xl"
      >
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-white">✏️ Editar Libro</h2>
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

        <div className="mb-3 flex gap-2">
          <input
            value={isbn}
            onChange={(e) => setIsbn(e.target.value)}
            placeholder="ISBN 10 o 13"
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          />
          <button
            type="button"
            onClick={handleIsbnLookup}
            disabled={lookingUpIsbn}
            className="shrink-0 rounded-lg bg-sky-500 px-3 py-2 text-sm font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
          >
            {lookingUpIsbn ? "..." : "Buscar ISBN"}
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Título principal (*)"
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          />
          <input
            value={author}
            onChange={(e) => setAuthor(e.target.value)}
            placeholder="Autor / Creador"
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              value={deweyCode}
              onChange={(e) => setDeweyCode(e.target.value)}
              placeholder="Dewey"
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            />
            <input
              value={cutterCode}
              onChange={(e) => setCutterCode(e.target.value)}
              placeholder="Cutter"
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              value={publisher}
              onChange={(e) => setPublisher(e.target.value)}
              placeholder="Editorial"
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            />
            <input
              value={publicationYear}
              onChange={(e) => setPublicationYear(e.target.value)}
              placeholder="Año"
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
          <input
            value={coverUrl}
            onChange={(e) => {
              setCoverUrl(e.target.value);
              setCoverPreviewError(false);
            }}
            placeholder="URL de portada"
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          />
          {coverUrl.trim() && (
            <div className="flex items-center gap-3 rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
              {safeCoverPreviewUrl && !coverPreviewError ? (
                <img
                  src={safeCoverPreviewUrl}
                  alt="Vista previa de portada"
                  onError={() => setCoverPreviewError(true)}
                  className="h-20 w-14 shrink-0 rounded border border-slate-700 object-cover"
                />
              ) : (
                <div className="flex h-20 w-14 shrink-0 items-center justify-center rounded border border-rose-800/60 bg-rose-950/30 text-center text-[10px] text-rose-300">
                  URL inválida
                </div>
              )}
              <span className="text-xs text-slate-400">
                {!safeCoverPreviewUrl || coverPreviewError
                  ? "Usa un enlace válido que empiece con https:// o http://."
                  : "Vista previa de la nueva portada."}
              </span>
            </div>
          )}
          <textarea
            rows={3}
            value={synopsis}
            onChange={(e) => setSynopsis(e.target.value)}
            placeholder="Resumen o sinopsis"
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          />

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