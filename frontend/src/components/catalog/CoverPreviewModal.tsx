"use client";

import { useEffect } from "react";
import type { BibliographicTitle } from "@/lib/api";

interface CoverPreviewModalProps {
  readonly book: BibliographicTitle | null;
  readonly onClose: () => void;
}

export function CoverPreviewModal({ book, onClose }: CoverPreviewModalProps) {
  useEffect(() => {
    if (!book?.coverUrl) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [book, onClose]);

  if (!book?.coverUrl) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Cerrar vista previa"
        onClick={onClose}
        className="fixed inset-0 bg-slate-950/85 backdrop-blur-sm"
      />
      <dialog
        open
        aria-label={`Portada de ${book.title}`}
        className="relative z-10 m-0 flex max-h-[90vh] max-w-md flex-col items-center gap-3 rounded-2xl border border-slate-700 bg-slate-900 p-4 text-slate-100 shadow-2xl"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar vista previa"
          className="absolute right-3 top-3 rounded-full bg-slate-800 px-2.5 py-1 text-sm font-bold text-slate-300 hover:bg-slate-700 hover:text-white"
        >
          ×
        </button>

        <img
          src={book.coverUrl}
          alt={`Portada de ${book.title}`}
          className="max-h-[70vh] w-auto rounded-lg border border-slate-700 object-contain shadow-lg"
        />

        <div className="w-full text-center">
          <h3 className="text-base font-semibold text-white">{book.title}</h3>
          <p className="text-xs text-slate-400">
            {book.author || "Autor no registrado"}
            {book.publicationYear ? ` (${book.publicationYear})` : ""}
            {book.isbn ? ` · ISBN ${book.isbn}` : ""}
          </p>
        </div>
      </dialog>
    </div>
  );
}