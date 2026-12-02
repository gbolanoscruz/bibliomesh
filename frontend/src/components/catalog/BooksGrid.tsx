"use client";

import type { BibliographicTitle, BookCopy } from "@/lib/api";
import type { LabelQueueItem } from "@/components/LabelsTab";
import {
  BookCoverThumbnail,
  CONDITION_LABELS,
  HighlightText,
  PaginationBar,
} from "./CatalogShared";

interface BooksGridProps {
  readonly titles: BibliographicTitle[];
  readonly searchQuery: string;
  readonly isAdmin: boolean;
  readonly loading: boolean;
  readonly page: number;
  readonly totalPages: number;
  readonly totalElements: number;
  readonly onPageChange: (nextPage: number) => void;
  readonly onPreviewBook: (book: BibliographicTitle) => void;
  readonly onEditBook: (book: BibliographicTitle) => void;
  readonly onEditCopy: (payload: {
    titleId: number;
    bookTitle: string;
    copy: BookCopy;
  }) => void;
  readonly onAddCopy: (titleId: number) => void;
  readonly onQueueLabel: (item: LabelQueueItem) => void;
  readonly onMarkCopyUnavailable: (
    copyId: number,
    inscription: string,
    status: "LOST" | "DAMAGED" | "ERROR_ENTRY" | "WITHDRAWN"
  ) => void;
}

export function BooksGrid({
  titles,
  searchQuery,
  isAdmin,
  loading,
  page,
  totalPages,
  totalElements,
  onPageChange,
  onPreviewBook,
  onEditBook,
  onEditCopy,
  onAddCopy,
  onQueueLabel,
  onMarkCopyUnavailable,
}: BooksGridProps) {
  return (
    <>
      <PaginationBar
        position="top"
        loading={loading}
        loadingText="Cargando catálogo..."
        count={titles.length}
        totalElements={totalElements}
        itemLabel="títulos"
        page={page}
        totalPages={totalPages}
        onPrev={() => onPageChange(page - 1)}
        onNext={() => onPageChange(page + 1)}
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
                    <HighlightText
                      text={t.author || "Autor no registrado"}
                      query={searchQuery}
                    />
                    {t.publicationYear ? ` (${t.publicationYear})` : ""}
                  </p>
                </div>

                <BookCoverThumbnail
                  coverUrl={t.coverUrl}
                  title={t.title}
                  onOpen={() => onPreviewBook(t)}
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
                          onEditCopy({ titleId: t.id, bookTitle: t.title, copy: c })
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
                    onClick={() => onEditBook(t)}
                    className="rounded-lg bg-sky-500/15 px-3 py-1.5 text-xs font-medium text-sky-300 hover:bg-sky-500/25"
                  >
                    ✏️ Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => onAddCopy(t.id)}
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
                          onMarkCopyUnavailable(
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
        loading={loading}
        loadingText="Cargando catálogo..."
        count={titles.length}
        totalElements={totalElements}
        itemLabel="títulos"
        page={page}
        totalPages={totalPages}
        onPrev={() => onPageChange(page - 1)}
        onNext={() => onPageChange(page + 1)}
      />
    </>
  );
}