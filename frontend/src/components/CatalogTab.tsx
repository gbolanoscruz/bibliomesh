"use client";

import { FormEvent, useEffect, useState } from "react";
import {
  AudiovisualResource,
  biblioApi,
  BibliographicTitle,
  CatalogTitleFilters,
} from "@/lib/api";
import { LabelQueueItem } from "@/components/LabelsTab";

interface CatalogTabProps {
  isAdmin: boolean;
  selectedSchoolCode: string;
  onBanner: (banner: { type: "ok" | "err"; msg: string } | null) => void;
  onQueueLabel: (item: LabelQueueItem) => void;
  onStatsChanged: () => void;
}

function BookCoverThumbnail({
  coverUrl,
  title,
}: {
  coverUrl: string | null;
  title: string;
}) {
  const [failed, setFailed] = useState(false);

  if (coverUrl && !failed) {
    return (
      <img
        src={coverUrl}
        alt={`Portada de ${title}`}
        loading="lazy"
        onError={() => setFailed(true)}
        className="h-20 w-14 shrink-0 rounded border border-slate-700/80 bg-slate-950 object-cover shadow-sm"
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className="flex h-20 w-14 shrink-0 flex-col items-center justify-center rounded border border-slate-800 bg-gradient-to-b from-slate-800/80 to-slate-950 text-slate-500 shadow-sm"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        className="h-6 w-6 opacity-75"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M12 6.042A8.967 8.967 0 0 0 6 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 0 1 6 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 0 1 6-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0 0 18 18a8.967 8.967 0 0 0-6 2.292m0-14.25v14.25"
        />
      </svg>
    </div>
  );
}

export function CatalogTab({
  isAdmin,
  selectedSchoolCode,
  onBanner,
  onQueueLabel,
  onStatsChanged,
}: CatalogTabProps) {
  const [titles, setTitles] = useState<BibliographicTitle[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);
  const [loadingTitles, setLoadingTitles] = useState(false);

  const [filterRecreational, setFilterRecreational] = useState(false);
  const [filterRecommended, setFilterRecommended] = useState(false);
  const [filterAvailableOnly, setFilterAvailableOnly] = useState(false);

  const [catalogView, setCatalogView] = useState<"books" | "audiovisuals">("books");
  const [audiovisuals, setAudiovisuals] = useState<AudiovisualResource[]>([]);
  const [avPage, setAvPage] = useState(0);
  const [avTotalPages, setAvTotalPages] = useState(0);
  const [avTotalElements, setAvTotalElements] = useState(0);

  // Admin catalog form + ISBN lookup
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

  async function loadBooks(
    q = searchQuery,
    schoolCode = selectedSchoolCode,
    targetPage = page,
    filters: CatalogTitleFilters = {
      recreational: filterRecreational,
      recommended: filterRecommended,
      availableOnly: filterAvailableOnly,
    }
  ) {
    setLoadingTitles(true);
    try {
      const paged = await biblioApi.searchTitlesPaged(
        q,
        schoolCode || undefined,
        targetPage,
        24,
        filters
      );
      setTitles(paged.items);
      setPage(paged.page);
      setTotalPages(paged.totalPages);
      setTotalElements(paged.totalElements);
    } catch {
      // handled silently
    } finally {
      setLoadingTitles(false);
    }
  }

  async function loadAudiovisuals(
    q = searchQuery,
    schoolCode = selectedSchoolCode,
    targetPage = avPage
  ) {
    setLoadingTitles(true);
    try {
      const paged = await biblioApi.searchAudiovisualsPaged(
        q,
        schoolCode || undefined,
        targetPage,
        24
      );
      setAudiovisuals(paged.items);
      setAvPage(paged.page);
      setAvTotalPages(paged.totalPages);
      setAvTotalElements(paged.totalElements);
    } catch {
      // handled silently
    } finally {
      setLoadingTitles(false);
    }
  }

  useEffect(() => {
    setPage(0);
    setAvPage(0);
    loadBooks(searchQuery, selectedSchoolCode, 0);
    if (catalogView === "audiovisuals") {
      loadAudiovisuals(searchQuery, selectedSchoolCode, 0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedSchoolCode]);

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

  async function handleCreateTitle(e: FormEvent) {
    e.preventDefault();
    if (!isAdmin) return;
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
      await loadBooks();
      onStatsChanged();
    } catch (err) {
      onBanner({
        type: "err",
        msg: err instanceof Error ? err.message : "No se pudo guardar",
      });
    }
  }

  async function handleMarkCopyUnavailable(
    copyId: number,
    inscription: string,
    status: "LOST" | "DAMAGED" | "ERROR_ENTRY" | "WITHDRAWN"
  ) {
    if (!isAdmin) return;
    onBanner(null);
    try {
      await biblioApi.updateCopyStatus(copyId, {
        status,
        unavailableReason: status,
      });
      onBanner({
        type: "ok",
        msg: `Ejemplar ${inscription} marcado como ${status}.`,
      });
      await loadBooks();
      onStatsChanged();
    } catch (err) {
      onBanner({
        type: "err",
        msg: err instanceof Error ? err.message : "No se pudo actualizar estado",
      });
    }
  }

  return (
    <div
      className={`grid gap-6 ${
        isAdmin ? "lg:grid-cols-[360px_1fr]" : "grid-cols-1"
      }`}
    >
      {isAdmin && (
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
              onChange={(e) => setCoverUrl(e.target.value)}
              placeholder="URL de portada"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            />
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
      )}

      <main className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setCatalogView("books");
              loadBooks(searchQuery, selectedSchoolCode, 0);
            }}
            className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition ${
              catalogView === "books"
                ? "bg-emerald-500 text-slate-950"
                : "border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800"
            }`}
          >
            📚 Libros ({totalElements.toLocaleString()})
          </button>
          <button
            type="button"
            onClick={() => {
              setCatalogView("audiovisuals");
              loadAudiovisuals(searchQuery, selectedSchoolCode, 0);
            }}
            className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition ${
              catalogView === "audiovisuals"
                ? "bg-sky-500 text-slate-950"
                : "border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800"
            }`}
          >
            🎬 Audiovisuales y Material Didáctico
            {avTotalElements > 0 ? ` (${avTotalElements.toLocaleString()})` : ""}
          </button>
        </div>

        <div className="flex gap-2">
          <input
            value={searchQuery}
            onChange={(e) => {
              const val = e.target.value;
              setSearchQuery(val);
              if (catalogView === "books") {
                setPage(0);
                loadBooks(val, selectedSchoolCode, 0);
              } else {
                setAvPage(0);
                loadAudiovisuals(val, selectedSchoolCode, 0);
              }
            }}
            placeholder={
              catalogView === "books"
                ? "Buscar libros por título, autor, ISBN o inscripción..."
                : "Buscar láminas, mapas, DVDs, fichas, autor o inscripción..."
            }
            className="w-full rounded-lg border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm"
          />
        </div>

        {catalogView === "books" && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => {
                const next = !filterRecreational;
                setFilterRecreational(next);
                setPage(0);
                loadBooks(searchQuery, selectedSchoolCode, 0, {
                  recreational: next,
                  recommended: filterRecommended,
                  availableOnly: filterAvailableOnly,
                });
              }}
              className={`rounded-full border px-3 py-1 font-medium transition ${
                filterRecreational
                  ? "border-emerald-400 bg-emerald-500/20 text-emerald-300"
                  : "border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800"
              }`}
            >
              📖 Lectura Recreativa
            </button>

            <button
              type="button"
              onClick={() => {
                const next = !filterRecommended;
                setFilterRecommended(next);
                setPage(0);
                loadBooks(searchQuery, selectedSchoolCode, 0, {
                  recreational: filterRecreational,
                  recommended: next,
                  availableOnly: filterAvailableOnly,
                });
              }}
              className={`rounded-full border px-3 py-1 font-medium transition ${
                filterRecommended
                  ? "border-amber-400 bg-amber-500/20 text-amber-300"
                  : "border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800"
              }`}
            >
              ⭐ Lectura Recomendada MEP
            </button>

            <button
              type="button"
              onClick={() => {
                const next = !filterAvailableOnly;
                setFilterAvailableOnly(next);
                setPage(0);
                loadBooks(searchQuery, selectedSchoolCode, 0, {
                  recreational: filterRecreational,
                  recommended: filterRecommended,
                  availableOnly: next,
                });
              }}
              className={`rounded-full border px-3 py-1 font-medium transition ${
                filterAvailableOnly
                  ? "border-sky-400 bg-sky-500/20 text-sky-300"
                  : "border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800"
              }`}
            >
              ✅ Solo disponibles
            </button>

            {(filterRecreational || filterRecommended || filterAvailableOnly) && (
              <button
                type="button"
                onClick={() => {
                  setFilterRecreational(false);
                  setFilterRecommended(false);
                  setFilterAvailableOnly(false);
                  setPage(0);
                  loadBooks(searchQuery, selectedSchoolCode, 0, {
                    recreational: false,
                    recommended: false,
                    availableOnly: false,
                  });
                }}
                className="rounded-full px-2.5 py-1 text-slate-400 hover:text-white"
              >
                Limpiar filtros ×
              </button>
            )}
          </div>
        )}

        {catalogView === "books" && (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              {titles.map((t) => (
                <article
                  key={t.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900 p-4"
                >
                  <div>
                    <div className="mb-1 flex items-center justify-between gap-2 text-xs text-slate-400">
                      <span>
                        {t.deweyCode || "-"} {t.cutterCode || ""}
                      </span>
                      <span>{t.isbn || "Sin ISBN"}</span>
                    </div>

                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="text-base font-semibold text-white">
                          {t.title}
                        </h3>
                        <p className="text-sm text-slate-400">
                          {t.author || "Autor no registrado"}
                          {t.publicationYear ? ` (${t.publicationYear})` : ""}
                        </p>
                      </div>

                      <BookCoverThumbnail coverUrl={t.coverUrl} title={t.title} />
                    </div>
                  </div>

                  <div className="mt-4 border-t border-slate-800 pt-3">
                    <div className="mb-2 flex flex-wrap gap-1.5">
                      {t.copies.map((c) => (
                        <span
                          key={c.id}
                          className={`rounded px-2 py-0.5 font-mono text-xs ${
                            c.status === "AVAILABLE"
                              ? "bg-emerald-950 text-emerald-300"
                              : "bg-amber-950 text-amber-300"
                          }`}
                        >
                          {c.inscriptionNumber} · {c.status}
                        </span>
                      ))}
                    </div>

                    {isAdmin && (
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await biblioApi.addCopy(t.id);
                            await loadBooks();
                            onStatsChanged();
                          }}
                          className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium hover:bg-slate-700"
                        >
                          + Duplicar copia
                        </button>
                        {t.copies[0] && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                onQueueLabel({
                                  inscription: t.copies[0].inscriptionNumber,
                                  title: t.title,
                                  dewey: t.deweyCode || "-",
                                  cutter: t.cutterCode || "-",
                                })
                              }
                              className="rounded-lg bg-amber-500/15 px-3 py-1.5 text-xs font-medium text-amber-300 hover:bg-amber-500/25"
                            >
                              Etiqueta lomo
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleMarkCopyUnavailable(
                                  t.copies[0].id,
                                  t.copies[0].inscriptionNumber,
                                  "WITHDRAWN"
                                )
                              }
                              className="rounded-lg bg-rose-500/15 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/25"
                            >
                              Marcar no disponible
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </article>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4 text-sm text-slate-400">
              <span>
                {loadingTitles
                  ? "Cargando catálogo..."
                  : `Mostrando ${titles.length} de ${totalElements.toLocaleString()} títulos (página ${
                      totalPages === 0 ? 0 : page + 1
                    } de ${totalPages})`}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={loadingTitles || page <= 0}
                  onClick={() =>
                    loadBooks(searchQuery, selectedSchoolCode, page - 1)
                  }
                  className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-40"
                >
                  ← Anterior
                </button>
                <button
                  type="button"
                  disabled={loadingTitles || page + 1 >= totalPages}
                  onClick={() =>
                    loadBooks(searchQuery, selectedSchoolCode, page + 1)
                  }
                  className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-40"
                >
                  Siguiente →
                </button>
              </div>
            </div>
          </>
        )}

        {catalogView === "audiovisuals" && (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              {audiovisuals.map((av) => (
                <article
                  key={av.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900 p-4"
                >
                  <div>
                    <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                      <span className="rounded bg-sky-950 px-2 py-0.5 font-semibold text-sky-300">
                        {av.itemType}
                      </span>
                      <span className="font-mono text-slate-400">
                        {av.inscriptionNumber}
                      </span>
                    </div>
                    <h3 className="mt-2 text-base font-semibold text-white">
                      {av.description || av.itemType}
                    </h3>
                    <p className="text-sm text-slate-400">
                      {[av.author, av.publisher, av.country, av.publicationYear]
                        .filter(Boolean)
                        .join(" · ") || "Sin metadatos adicionales"}
                    </p>
                  </div>
                </article>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4 text-sm text-slate-400">
              <span>
                {loadingTitles
                  ? "Cargando material didáctico..."
                  : `Mostrando ${audiovisuals.length} de ${avTotalElements.toLocaleString()} recursos (página ${
                      avTotalPages === 0 ? 0 : avPage + 1
                    } de ${avTotalPages})`}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={loadingTitles || avPage <= 0}
                  onClick={() =>
                    loadAudiovisuals(searchQuery, selectedSchoolCode, avPage - 1)
                  }
                  className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-40"
                >
                  ← Anterior
                </button>
                <button
                  type="button"
                  disabled={loadingTitles || avPage + 1 >= avTotalPages}
                  onClick={() =>
                    loadAudiovisuals(searchQuery, selectedSchoolCode, avPage + 1)
                  }
                  className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-40"
                >
                  Siguiente →
                </button>
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}