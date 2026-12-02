"use client";

import { useState } from "react";
import type { SyntheticEvent } from "react";
import {
  biblioApi,
  PartnerAvailabilityItem,
  SchoolOption,
} from "@/lib/api";

interface PartnerAvailabilitySectionProps {
  readonly isSuperAdmin: boolean;
  readonly schools: readonly SchoolOption[];
  readonly superAdminSchoolId: string;
  readonly effectiveRequestingSchoolId: number | null;
  readonly onSuperAdminSchoolIdChange: (schoolId: string) => void;
  readonly onRequestLoan: (item: PartnerAvailabilityItem) => void;
  readonly onBanner: (banner: { type: "ok" | "err"; msg: string } | null) => void;
}

export function PartnerAvailabilitySection({
  isSuperAdmin,
  schools,
  superAdminSchoolId,
  effectiveRequestingSchoolId,
  onSuperAdminSchoolIdChange,
  onRequestLoan,
  onBanner,
}: PartnerAvailabilitySectionProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [availability, setAvailability] = useState<PartnerAvailabilityItem[]>(
    []
  );
  const [hasSearched, setHasSearched] = useState(false);

  async function handleSearch(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    const q = searchQuery.trim();
    if (q.length < 2) {
      onBanner({
        type: "err",
        msg: "Ingresa al menos 2 caracteres para buscar en bibliotecas socias.",
      });
      return;
    }
    setSearching(true);
    setHasSearched(true);
    onBanner(null);
    try {
      const results = await biblioApi.searchInterlibraryAvailability(
        q,
        isSuperAdmin ? effectiveRequestingSchoolId ?? undefined : undefined
      );
      setAvailability(results);
    } catch (err) {
      onBanner({
        type: "err",
        msg:
          err instanceof Error
            ? err.message
            : "Error al buscar disponibilidad en bibliotecas socias",
      });
    } finally {
      setSearching(false);
    }
  }

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-100">
            Préstamo Interbibliotecario (ILL)
          </h2>
          <p className="text-xs text-slate-400">
            Consulta disponibilidad en otras bibliotecas de la red sin compartir
            datos personales de estudiantes.
          </p>
        </div>
        {isSuperAdmin && schools.length > 0 && (
          <label className="flex items-center gap-2 text-xs text-slate-300">
            <span>Solicitar como:</span>
            <select
              value={superAdminSchoolId}
              onChange={(e) => onSuperAdminSchoolIdChange(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100"
            >
              {schools.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.code})
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <form onSubmit={handleSearch} className="flex flex-wrap gap-2">
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Buscar título, autor o ISBN en bibliotecas socias..."
          className="min-w-[240px] flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={searching}
          className="rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
        >
          {searching ? "Buscando..." : "Buscar disponibilidad"}
        </button>
      </form>

      {hasSearched && (
        <div className="mt-4">
          {availability.length === 0 ? (
            <p className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-sm text-slate-400">
              No se encontraron ejemplares disponibles en otras bibliotecas para
              esa búsqueda.
            </p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {availability.map((item) => (
                <div
                  key={`${item.lendingSchoolId}-${item.titleId}`}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-300">
                        {item.lendingSchoolName} ({item.lendingSchoolCode})
                      </span>
                      <span className="text-xs font-semibold text-slate-300">
                        {item.availableCopies} disp. / {item.totalCopies}
                      </span>
                    </div>
                    <h3 className="mt-2 font-semibold text-slate-100">
                      {item.title}
                    </h3>
                    <p className="text-xs text-slate-400">
                      {item.author || "Autor no registrado"}
                      {item.publicationYear ? ` · ${item.publicationYear}` : ""}
                      {item.isbn ? ` · ISBN ${item.isbn}` : ""}
                      {item.deweyCode ? ` · Dewey ${item.deweyCode}` : ""}
                    </p>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => onRequestLoan(item)}
                      className="rounded-lg bg-emerald-500/20 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/30"
                    >
                      Solicitar préstamo
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}