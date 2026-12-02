"use client";

import { useState } from "react";
import type { SyntheticEvent } from "react";
import { biblioApi } from "@/lib/api";
import { toSafeImageUrl } from "./CatalogShared";

interface CreateBookFormProps {
  readonly onBanner: (banner: { type: "ok" | "err"; msg: string } | null) => void;
  readonly onCreated: () => Promise<void>;
}

export function CreateBookForm({ onBanner, onCreated }: CreateBookFormProps) {
  const [isbn, setIsbn] = useState("");
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [publisher, setPublisher] = useState("");
  const [publicationYear, setPublicationYear] = useState("");
  const [deweyCode, setDeweyCode] = useState("");
  const [cutterCode, setCutterCode] = useState("");
  const [inscriptionNumber, setInscriptionNumber] = useState("");
  const [coverUrl, setCoverUrl] = useState("");
  const [synopsis, setSynopsis] = useState("");
  const [lookingUpIsbn, setLookingUpIsbn] = useState(false);
  const [coverPreviewError, setCoverPreviewError] = useState(false);

  const safeCoverPreviewUrl = toSafeImageUrl(coverUrl);

  async function handleIsbnLookup() {
    if (!isbn.trim()) return;
    setLookingUpIsbn(true);
    onBanner(null);
    try {
      const res = await biblioApi.lookupIsbn(isbn.trim());
      if (!res.found) {
        onBanner({
          type: "err",
          msg: `No se encontraron metadatos para el ISBN ${res.isbn}. Puedes llenarlos manualmente.`,
        });
        return;
      }
      setTitle(res.title || "");
      setAuthor(res.author || "");
      setPublisher(res.publisher || "");
      setPublicationYear(res.publicationYear || "");
      setSynopsis(res.synopsis || "");
      setCoverUrl(res.coverUrl || "");
      setCoverPreviewError(false);
      onBanner({
        type: "ok",
        msg: res.alreadyInCatalog
          ? `Título ya existente en catálogo (${res.existingCopyCount} copia(s)). Si guardas, se creará un nuevo ejemplar.`
          : `Metadatos cargados desde ${res.source} para ISBN ${res.isbn}.`,
      });
    } catch (err) {
      onBanner({
        type: "err",
        msg: err instanceof Error ? err.message : "Error consultando ISBN",
      });
    } finally {
      setLookingUpIsbn(false);
    }
  }

  async function handleCreateTitle(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    onBanner(null);
    try {
      const created = await biblioApi.createTitle({
        isbn: isbn || undefined,
        title,
        author: author || undefined,
        publisher: publisher || undefined,
        publicationYear: publicationYear || undefined,
        deweyCode: deweyCode || undefined,
        cutterCode: cutterCode || undefined,
        inscriptionNumber: inscriptionNumber || undefined,
        coverUrl: coverUrl || undefined,
        synopsis: synopsis || undefined,
      });
      const firstIns = created.copies[0]?.inscriptionNumber || "";
      onBanner({
        type: "ok",
        msg: `Guardado "${created.title}" (Inscripción: ${firstIns}).`,
      });
      setIsbn("");
      setTitle("");
      setAuthor("");
      setPublisher("");
      setPublicationYear("");
      setDeweyCode("");
      setCutterCode("");
      setInscriptionNumber("");
      setCoverUrl("");
      setSynopsis("");
      setCoverPreviewError(false);
      await onCreated();
    } catch (err) {
      onBanner({
        type: "err",
        msg: err instanceof Error ? err.message : "No se pudo guardar",
      });
    }
  }

  return (
    <aside className="rounded-xl border border-slate-800 bg-slate-900 p-5">
      <h2 className="mb-4 text-lg font-semibold">
        Nuevo Libro / Autocompletar ISBN
      </h2>

      <div className="mb-4 flex gap-2">
        <input
          value={isbn}
          onChange={(e) => setIsbn(e.target.value)}
          placeholder="ISBN 10 o 13 (ej. 9780134685991)"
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

      <form onSubmit={handleCreateTitle} className="space-y-3">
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
            placeholder="Dewey (ej. 005.13)"
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          />
          <input
            value={cutterCode}
            onChange={(e) => setCutterCode(e.target.value)}
            placeholder="Cutter (ej. B651e)"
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
          value={inscriptionNumber}
          onChange={(e) => setInscriptionNumber(e.target.value)}
          placeholder="Inscripción (vacío = consecutivo de escuela)"
          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
        />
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
                className="h-24 w-16 shrink-0 rounded border border-slate-700 object-cover"
              />
            ) : (
              <div className="flex h-24 w-16 shrink-0 items-center justify-center rounded border border-rose-800/60 bg-rose-950/30 text-center text-[10px] text-rose-300">
                URL inválida
              </div>
            )}
            <div className="min-w-0 text-xs text-slate-400">
              <div className="font-medium text-slate-200">
                Vista previa de portada
              </div>
              <p className="truncate text-[11px] text-slate-500">
                {!safeCoverPreviewUrl || coverPreviewError
                  ? "Usa un enlace válido que empiece con https:// o http://."
                  : "Se guardará esta portada con el libro."}
              </p>
            </div>
          </div>
        )}
        <textarea
          rows={3}
          value={synopsis}
          onChange={(e) => setSynopsis(e.target.value)}
          placeholder="Resumen o sinopsis"
          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
        />
        <button
          type="submit"
          className="w-full rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
        >
          Guardar Título y Ejemplar
        </button>
      </form>
    </aside>
  );
}