"use client";

import { useEffect, useRef, useState } from "react";
import {
  AudiovisualResource,
  biblioApi,
  BibliographicTitle,
  BookCopy,
  CatalogTitleFilters,
} from "@/lib/api";
import type { LabelQueueItem } from "@/components/LabelsTab";
import { EditTitleModal } from "@/components/EditTitleModal";
import { EditCopyModal } from "@/components/EditCopyModal";
import { EditAudiovisualModal } from "@/components/EditAudiovisualModal";
import { scrollToTop } from "./catalog/CatalogShared";
import { CoverPreviewModal } from "./catalog/CoverPreviewModal";
import { CreateBookForm } from "./catalog/CreateBookForm";
import { CreateAudiovisualForm } from "./catalog/CreateAudiovisualForm";
import { BooksGrid } from "./catalog/BooksGrid";
import { AudiovisualsGrid } from "./catalog/AudiovisualsGrid";

interface CatalogTabProps {
  readonly isAdmin: boolean;
  readonly selectedSchoolCode: string;
  readonly onBanner: (banner: { type: "ok" | "err"; msg: string } | null) => void;
  readonly onQueueLabel: (item: LabelQueueItem) => void;
  readonly onStatsChanged: () => void;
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

  const [previewBook, setPreviewBook] = useState<BibliographicTitle | null>(null);
  const [editingBook, setEditingBook] = useState<BibliographicTitle | null>(null);
  const [editingCopy, setEditingCopy] = useState<{
    titleId: number;
    bookTitle: string;
    copy: BookCopy;
  } | null>(null);
  const [editingAv, setEditingAv] = useState<AudiovisualResource | null>(null);

  const searchReqIdRef = useRef(0);
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (searchTimerRef.current) {
        clearTimeout(searchTimerRef.current);
      }
    };
  }, []);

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
      if (reqId === searchReqIdRef.current) {
        setLoadingTitles(false);
      }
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

  function handleBooksPageChange(nextPage: number) {
    void loadBooks(searchQuery, selectedSchoolCode, nextPage);
    scrollToTop();
  }

  function handleAvPageChange(nextPage: number) {
    void loadAudiovisuals(searchQuery, selectedSchoolCode, nextPage);
    scrollToTop();
  }

  async function handleAddCopy(titleId: number) {
    if (!isAdmin) return;
    try {
      await biblioApi.addCopy(titleId);
      await loadBooks();
      onStatsChanged();
    } catch (err) {
      onBanner({
        type: "err",
        msg: err instanceof Error ? err.message : "No se pudo duplicar la copia",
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

  function handleSearchChange(val: string) {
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
  }

  return (
    <div
      className={`grid gap-6 ${
        isAdmin ? "lg:grid-cols-[360px_1fr]" : "grid-cols-1"
      }`}
    >
      {isAdmin && catalogView === "books" && (
        <CreateBookForm
          onBanner={onBanner}
          onCreated={async () => {
            await loadBooks();
            onStatsChanged();
          }}
        />
      )}

      {isAdmin && catalogView === "audiovisuals" && (
        <CreateAudiovisualForm
          selectedSchoolCode={selectedSchoolCode}
          onBanner={onBanner}
          onCreated={() => {
            void loadAudiovisuals(searchQuery, selectedSchoolCode, 0);
          }}
        />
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
            onChange={(e) => handleSearchChange(e.target.value)}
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
          <BooksGrid
            titles={titles}
            searchQuery={searchQuery}
            isAdmin={isAdmin}
            loading={loadingTitles}
            page={page}
            totalPages={totalPages}
            totalElements={totalElements}
            onPageChange={handleBooksPageChange}
            onPreviewBook={setPreviewBook}
            onEditBook={setEditingBook}
            onEditCopy={setEditingCopy}
            onAddCopy={(titleId) => {
              void handleAddCopy(titleId);
            }}
            onQueueLabel={onQueueLabel}
            onMarkCopyUnavailable={(copyId, inscription, status) => {
              void handleMarkCopyUnavailable(copyId, inscription, status);
            }}
          />
        )}

        {catalogView === "audiovisuals" && (
          <AudiovisualsGrid
            audiovisuals={audiovisuals}
            searchQuery={searchQuery}
            isAdmin={isAdmin}
            loading={loadingTitles}
            page={avPage}
            totalPages={avTotalPages}
            totalElements={avTotalElements}
            onPageChange={handleAvPageChange}
            onEditAudiovisual={setEditingAv}
          />
        )}
      </main>

      <CoverPreviewModal
        book={previewBook}
        onClose={() => setPreviewBook(null)}
      />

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