"use client";

import { useState } from "react";
import type { ReactNode } from "react";

export const CONDITION_LABELS: Record<string, string> = {
  EXCELLENT: "Excelente",
  GOOD: "Bueno",
  FAIR: "Regular",
  POOR: "Mal estado",
};

export function toSafeImageUrl(raw: string): string | null {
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

export function scrollToTop() {
  if (typeof window !== "undefined") {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
}

export function HighlightText({
  text,
  query,
}: {
  readonly text: string;
  readonly query: string;
}) {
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

export function BookCoverThumbnail({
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

export function PaginationBar({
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