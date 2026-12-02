"use client";
import { useEffect, useRef, useState } from "react";
import type { ReactNode, SyntheticEvent } from "react";
import {
  AudiovisualResource,
  biblioApi,
  BibliographicTitle,
  BookCopy,
  CatalogTitleFilters,
} from "@/lib/api";
import { LabelQueueItem } from "@/components/LabelsTab";
import { EditTitleModal } from "@/components/EditTitleModal";
import { EditCopyModal } from "@/components/EditCopyModal";
import { EditAudiovisualModal } from "@/components/EditAudiovisualModal";

const CONDITION_LABELS: Record<string, string> = {
  EXCELLENT: "Excelente",
  GOOD: "Bueno",
  FAIR: "Regular",
  POOR: "Mal estado",
};

interface CatalogTabProps {
  readonly isAdmin: boolean;
  readonly selectedSchoolCode: string;
  readonly onBanner: (banner: { type: "ok" | "err"; msg: string } | null) => void;
  readonly onQueueLabel: (item: LabelQueueItem) => void;
  readonly onStatsChanged: () => void;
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

function normalizeForSearch(str: string): string {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function scrollToTop() {
  if (typeof window !== "undefined") {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
}

function HighlightText({ text, query }: { readonly text: string; readonly query: string }) {
  const cleanQuery = normalizeForSearch(query.trim());
  if (!cleanQuery || !text) return <>{text}</>;

  let norm = "";
  const origIndices: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const base = normalizeForSearch(text[i]);
    for (const character of base) {
      norm += character;
      origIndices.push(i);
    }
  }

  const parts: ReactNode[] = [];
  let cursorOrig = 0;
  let searchFrom = 0;

  while (searchFrom < norm.length) {
    const matchIdx = norm.indexOf(cleanQuery, searchFrom);
    if (matchIdx === -1) break;

    const startOrig = origIndices[matchIdx];
    const endOrig = origIndices[matchIdx + cleanQuery.length - 1] + 1;

    if (startOrig > cursorOrig) {
      parts.push(text.slice(cursorOrig, startOrig));
    }
    parts.push(
      <mark
        key={`${startOrig}-${endOrig}`}
        className="rounded bg-amber-400/35 px-0.5 font-semibold text-inherit"
      >
        {text.slice(startOrig, endOrig)}
      </mark>
    );
    cursorOrig = endOrig;
    searchFrom = matchIdx + cleanQuery.length;
  }

  if (cursorOrig < text.length) {
    parts.push(text.slice(cursorOrig));
  }

  return <>{parts.length > 0 ? parts : text}</>;
}

function BookCoverThumbnail({
  coverUrl,
  title,
  onOpen,
}: {
  readonly coverUrl: string | null;
  readonly title: string;
  readonly onOpen?: () => void;
}) {
  const [failed, setFailed] = useState(false);

  if (coverUrl && !failed) {
    return (
      <button
        type="button"
        onClick={onOpen}
        title="Ver portada en grande"
        className="group relative h-20 w-14 shrink-0 cursor-zoom-in overflow-hidden rounded border border-slate-700/80 bg-slate-950 shadow-sm transition hover:border-emerald-400 hover:ring-2 hover:ring-emerald-500/40"
      >
        <img
          src={coverUrl}
          alt={`Portada de ${title}`}
          loading="lazy"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover transition group-hover:scale-105"
        />
      </button>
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

function PaginationBar({
  loading,
  loadingText,
  count,
  totalElements,
  itemLabel,
  page,
  totalPages,
  onPrev,
  onNext,
  position = "bottom",
}: {
  readonly loading: boolean;
  readonly loadingText: string;
  readonly count: number;
  readonly totalElements: number;
  readonly itemLabel: string;
  readonly page: number;
  readonly totalPages: number;
  readonly onPrev: () => void;
  readonly onNext: () => void;
  readonly position?: "top" | "bottom";
}) {
  const displayedPage = totalPages === 0 ? 0 : page + 1;
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 text-sm text-slate-400 ${
        position === "top"
          ? "border-b border-slate-800 pb-3"
          : "border-t border-slate-800 pt-4"
      }`}
    >
      <span>
        {loading
          ? loadingText
          : `Mostrando ${count} de ${totalElements.toLocaleString()} ${itemLabel} (página ${displayedPage} de ${totalPages})`}
      </span>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={loading || page <= 0}
          onClick={onPrev}
          className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-40"
        >
          ← Anterior
        </button>
        <button
          type="button"
          disabled={loading || page + 1 >= totalPages}
          onClick={onNext}
          className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-40"
        >
          Siguiente →
        </button>
      </div>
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

  const [coverPreviewError, setCoverPreviewError] = useState(false);

  const [previewBook, setPreviewBook] = useState<BibliographicTitle | null>(null);

  const [editingBook, setEditingBook] = useState<BibliographicTitle | null>(null);
  const [editingCopy, setEditingCopy] = useState<{
  titleId: number;
  bookTitle: string;
  copy: BookCopy;
} | null>(null);

  const searchReqIdRef = useRef(0);
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const safeCoverPreviewUrl = toSafeImageUrl(coverUrl);

  const [editingAv, setEditingAv] = useState<AudiovisualResource | null>(null);
  const [avForm, setAvForm] = useState({
    inscriptionNumber: "",
    itemType: "",
    description: "",
    author: "",
    publisher: "",
    country: "",
    publicationYear: "",
  });

  useEffect(() => {
    if (!previewBook) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setPreviewBook(null);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [previewBook]);

  function handleBooksPageChange(nextPage: number) {
    void loadBooks(searchQuery, selectedSchoolCode, nextPage);
    scrollToTop();
  }

  function handleAvPageChange(nextPage: number) {
    void loadAudiovisuals(searchQuery, selectedSchoolCode, nextPage);
    scrollToTop();
  }

  async function loadBooks(
    q = searchQuery,
    schoolCode = selectedSchoolCode,
    targetPage = page,
    filters?: CatalogTitleFilters
  ) {
    const effectiveFilters = filters ?? {
      recreational: filterRecreational,
      recommended: filterRecommended,
      availableOnly: filterAvailableOnly,
    };
    const reqId = ++searchReqIdRef.current;
    setLoadingTitles(true);
    try {
      const paged = await biblioApi.searchTitlesPaged(
        q,
        schoolCode || undefined,
        targetPage,
        24,
        effectiveFilters
      );
      if (reqId !== searchReqIdRef.current) return;
      setTitles(paged.items);
      setPage(paged.page);
      setTotalPages(paged.totalPages);
      setTotalElements(paged.totalElements);
    } catch {
      // handled silently
    } finally {
      if (reqId === searchReqIdRef.current) {
        setLoadingTitles(false);
      }
    }
  }

  async function loadAudiovisuals(
    q = searchQuery,
    schoolCode = selectedSchoolCode,
    targetPage = avPage
  ) {
    const reqId = ++searchReqIdRef.current;
    setLoadingTitles(true);
    try {
      const paged = await biblioApi.searchAudiovisualsPaged(
        q,
        schoolCode || undefined,
        targetPage,
        24
      );
      if (reqId !== searchReqIdRef.current) return;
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
    void loadBooks(searchQuery, selectedSchoolCode, 0);
    if (catalogView === "audiovisuals") {
      void loadAudiovisuals(searchQuery, selectedSchoolCode, 0);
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

  async function handleCreateAudiovisual(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    onBanner(null);
    try {
      const created = await biblioApi.createAudiovisual({
        inscriptionNumber: avForm.inscriptionNumber.trim(),
        itemType: avForm.itemType.trim(),
        description: avForm.description.trim() || undefined,
        author: avForm.author.trim() || undefined,
        publisher: avForm.publisher.trim() || undefined,
        country: avForm.country.trim() || undefined,
        publicationYear: avForm.publicationYear.trim() || undefined,
        schoolCode: selectedSchoolCode || undefined,
      });
      setAvForm({
        inscriptionNumber: "",
        itemType: "",
        description: "",
        author: "",
        publisher: "",
        country: "",
        publicationYear: "",
      });
      onBanner({
        type: "ok",
        msg: `Recurso "${created.description || created.itemType}" (#${created.inscriptionNumber}) guardado.`,
      });
      void loadAudiovisuals(searchQuery, selectedSchoolCode, 0);
    } catch (err) {
      onBanner({
        type: "err",
        msg: err instanceof Error ? err.message : "No se pudo guardar el recurso",
      });
    }
  }

  return (
    <div
      className={`grid gap-6 ${
        isAdmin ? "lg:grid-cols-[360px_1fr]" : "grid-cols-1"
      }`}
    >
      {isAdmin && catalogView === "books" && (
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
      )}

      {isAdmin && catalogView === "audiovisuals" && (
        <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
          <h2 className="mb-3 text-lg font-semibold">
            Nuevo Audiovisual / Material Didáctico
          </h2>
          <form onSubmit={handleCreateAudiovisual} className="space-y-3">
            <input
              required
              value={avForm.inscriptionNumber}
              onChange={(e) =>
                setAvForm((f) => ({ ...f, inscriptionNumber: e.target.value }))
              }
              placeholder="Inscripción (ej. A-00500) (*)"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm"
            />
            <input
              required
              value={avForm.itemType}
              onChange={(e) => setAvForm((f) => ({ ...f, itemType: e.target.value }))}
              placeholder="Tipo (Cassette, Lámina, Mapa, DVD, Ficha...) (*)"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            />
            <textarea
              rows={2}
              value={avForm.description}
              onChange={(e) =>
                setAvForm((f) => ({ ...f, description: e.target.value }))
              }
              placeholder="Descripción o título del material"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            />
            <input
              value={avForm.author}
              onChange={(e) => setAvForm((f) => ({ ...f, author: e.target.value }))}
              placeholder="Autor / Creador"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                value={avForm.publisher}
                onChange={(e) =>
                  setAvForm((f) => ({ ...f, publisher: e.target.value }))
                }
                placeholder="Editorial"
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
              />
              <input
                value={avForm.country}
                onChange={(e) =>
                  setAvForm((f) => ({ ...f, country: e.target.value }))
                }
                placeholder="País"
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
            <input
              value={avForm.publicationYear}
              onChange={(e) =>
                setAvForm((f) => ({ ...f, publicationYear: e.target.value }))
              }
              placeholder="Año"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="w-full rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
            >
              Guardar Recurso
            </button>
          </form>
        </section>
      )}

      <main className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setCatalogView("books");
              void loadBooks(searchQuery, selectedSchoolCode, 0);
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
              void loadAudiovisuals(searchQuery, selectedSchoolCode, 0);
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
              if (searchTimerRef.current) {
                clearTimeout(searchTimerRef.current);
              }
              searchTimerRef.current = setTimeout(() => {
                if (catalogView === "books") {
                  setPage(0);
                  void loadBooks(val, selectedSchoolCode, 0);
                } else {
                  setAvPage(0);
                  void loadAudiovisuals(val, selectedSchoolCode, 0);
                }
              }, 300);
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
                void loadBooks(searchQuery, selectedSchoolCode, 0, {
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
                void loadBooks(searchQuery, selectedSchoolCode, 0, {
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
                void loadBooks(searchQuery, selectedSchoolCode, 0, {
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
                  void loadBooks(searchQuery, selectedSchoolCode, 0, {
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
            <PaginationBar
              position="top"
              loading={loadingTitles}
              loadingText="Cargando catálogo..."
              count={titles.length}
              totalElements={totalElements}
              itemLabel="títulos"
              page={page}
              totalPages={totalPages}
              onPrev={() => handleBooksPageChange(page - 1)}
              onNext={() => handleBooksPageChange(page + 1)}
            />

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
                          <HighlightText text={t.title} query={searchQuery} />
                        </h3>
                        <p className="text-sm text-slate-400">
                          <HighlightText text={t.author || "Autor no registrado"} query={searchQuery} />
                          {t.publicationYear ? ` (${t.publicationYear})` : ""}
                        </p>
                      </div>

                      <BookCoverThumbnail
                        coverUrl={t.coverUrl}
                        title={t.title}
                        onOpen={() => setPreviewBook(t)}
                        />
                    </div>
                  </div>

                  <div className="mt-4 border-t border-slate-800 pt-3">
                    <div className="mb-2 flex flex-wrap gap-1.5">
                      {t.copies.map((c) => {
                        const condLabel = c.physicalCondition
                          ? CONDITION_LABELS[c.physicalCondition] || c.physicalCondition
                          : null;
                        const badgeClass =
                          c.status === "AVAILABLE"
                            ? "bg-emerald-950 text-emerald-300"
                            : "bg-amber-950 text-amber-300";

                        if (isAdmin) {
                          return (
                            <button
                              key={c.id}
                              type="button"
                              title="Clic para editar estado y condición física de este ejemplar"
                              onClick={() =>
                                setEditingCopy({ titleId: t.id, bookTitle: t.title, copy: c })
                              }
                              className={`rounded px-2 py-0.5 font-mono text-xs transition hover:ring-1 hover:ring-sky-400 ${badgeClass}`}
                            >
                              {c.inscriptionNumber} · {c.status}
                              {condLabel ? ` · ${condLabel}` : ""} ✎
                            </button>
                          );
                        }

                        return (
                          <span
                            key={c.id}
                            className={`rounded px-2 py-0.5 font-mono text-xs ${badgeClass}`}
                          >
                            {c.inscriptionNumber} · {c.status}
                            {condLabel ? ` · ${condLabel}` : ""}
                          </span>
                        );
                      })}
                    </div>

                    {isAdmin && (
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingBook(t)}
                          className="rounded-lg bg-sky-500/15 px-3 py-1.5 text-xs font-medium text-sky-300 hover:bg-sky-500/25"
                        >
                          ✏️ Editar
                        </button>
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

            <PaginationBar
              position="bottom"
              loading={loadingTitles}
              loadingText="Cargando catálogo..."
              count={titles.length}
              totalElements={totalElements}
              itemLabel="títulos"
              page={page}
              totalPages={totalPages}
              onPrev={() => handleBooksPageChange(page - 1)}
              onNext={() => handleBooksPageChange(page + 1)}
            />
          </>
        )}

        {catalogView === "audiovisuals" && (
          <>
            <PaginationBar
              position="top"
              loading={loadingTitles}
              loadingText="Cargando material didáctico..."
              count={audiovisuals.length}
              totalElements={avTotalElements}
              itemLabel="recursos"
              page={avPage}
              totalPages={avTotalPages}
              onPrev={() => handleAvPageChange(avPage - 1)}
              onNext={() => handleAvPageChange(avPage + 1)}
            />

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
                      <HighlightText text={av.description || av.itemType} query={searchQuery} />
                    </h3>
                    <p className="text-sm text-slate-400">
                      {[av.author, av.publisher, av.country, av.publicationYear]
                        .filter(Boolean)
                        .join(" · ") || "Sin metadatos adicionales"}
                    </p>
                    {isAdmin && (
                      <div className="mt-3 flex justify-end">
                        <button
                          type="button"
                          onClick={() => setEditingAv(av)}
                          className="rounded-lg bg-sky-500/15 px-3 py-1 text-xs font-medium text-sky-300 hover:bg-sky-500/25"
                        >
                          ✏️ Editar
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              ))}
            </div>

            <PaginationBar
              position="bottom"
              loading={loadingTitles}
              loadingText="Cargando material didáctico..."
              count={audiovisuals.length}
              totalElements={avTotalElements}
              itemLabel="recursos"
              page={avPage}
              totalPages={avTotalPages}
              onPrev={() => handleAvPageChange(avPage - 1)}
              onNext={() => handleAvPageChange(avPage + 1)}
            />
          </>
        )}
      </main>

      {previewBook?.coverUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm"
        >
          <dialog
            open
            aria-label={`Portada de ${previewBook.title}`}
            className="relative flex max-h-[90vh] max-w-md flex-col items-center gap-3 rounded-2xl border border-slate-700 bg-slate-900 p-4 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setPreviewBook(null)}
              aria-label="Cerrar vista previa"
              className="absolute right-3 top-3 rounded-full bg-slate-800 px-2.5 py-1 text-sm font-bold text-slate-300 hover:bg-slate-700 hover:text-white"
            >
              ×
            </button>

            <img
              src={previewBook.coverUrl}
              alt={`Portada de ${previewBook.title}`}
              className="max-h-[70vh] w-auto rounded-lg border border-slate-700 object-contain shadow-lg"
            />

            <div className="w-full text-center">
              <h3 className="text-base font-semibold text-white">
                {previewBook.title}
              </h3>
              <p className="text-xs text-slate-400">
                {previewBook.author || "Autor no registrado"}
                {previewBook.publicationYear ? ` (${previewBook.publicationYear})` : ""}
                {previewBook.isbn ? ` · ISBN ${previewBook.isbn}` : ""}
              </p>
            </div>
          </dialog>
        </div>
      )}

      <EditTitleModal
        book={editingBook}
        onClose={() => setEditingBook(null)}
        onSaved={(updated) => {
          setTitles((prev) =>
            prev.map((item) => (item.id === updated.id ? updated : item))
          );
          onBanner({
            type: "ok",
            msg: `Cambios guardados en "${updated.title}".`,
          });
        }}
      />

      <EditCopyModal
        bookTitle={editingCopy?.bookTitle || ""}
        copy={editingCopy?.copy || null}
        onClose={() => setEditingCopy(null)}
        onSaved={(updatedCopy) => {
          if (!editingCopy) return;
          setTitles((prev) =>
            prev.map((item) =>
              item.id === editingCopy.titleId
                ? {
                    ...item,
                    copies: item.copies.map((c) =>
                      c.id === updatedCopy.id ? updatedCopy : c
                    ),
                  }
                : item
            )
          );
          onBanner({
            type: "ok",
            msg: `Ejemplar #${updatedCopy.inscriptionNumber} actualizado.`,
          });
        }}
      />

      <EditAudiovisualModal
        item={editingAv}
        onClose={() => setEditingAv(null)}
        onSaved={(updated) => {
          setAudiovisuals((prev) =>
            prev.map((item) => (item.id === updated.id ? updated : item))
          );
          onBanner({
            type: "ok",
            msg: `Cambios guardados en #${updated.inscriptionNumber}.`,
          });
        }}
      />
    </div>
  );
}