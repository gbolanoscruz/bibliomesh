"use client";

import type { AudiovisualResource } from "@/lib/api";
import { HighlightText, PaginationBar } from "./CatalogShared";

interface AudiovisualsGridProps {
  readonly audiovisuals: AudiovisualResource[];
  readonly searchQuery: string;
  readonly isAdmin: boolean;
  readonly loading: boolean;
  readonly page: number;
  readonly totalPages: number;
  readonly totalElements: number;
  readonly onPageChange: (nextPage: number) => void;
  readonly onEditAudiovisual: (item: AudiovisualResource) => void;
}

export function AudiovisualsGrid({
  audiovisuals,
  searchQuery,
  isAdmin,
  loading,
  page,
  totalPages,
  totalElements,
  onPageChange,
  onEditAudiovisual,
}: AudiovisualsGridProps) {
  return (
    <>
      <PaginationBar
        position="top"
        loading={loading}
        loadingText="Cargando material didáctico..."
        count={audiovisuals.length}
        totalElements={totalElements}
        itemLabel="recursos"
        page={page}
        totalPages={totalPages}
        onPrev={() => onPageChange(page - 1)}
        onNext={() => onPageChange(page + 1)}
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
                <HighlightText
                  text={av.description || av.itemType}
                  query={searchQuery}
                />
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
                    onClick={() => onEditAudiovisual(av)}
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
        loading={loading}
        loadingText="Cargando material didáctico..."
        count={audiovisuals.length}
        totalElements={totalElements}
        itemLabel="recursos"
        page={page}
        totalPages={totalPages}
        onPrev={() => onPageChange(page - 1)}
        onNext={() => onPageChange(page + 1)}
      />
    </>
  );
}