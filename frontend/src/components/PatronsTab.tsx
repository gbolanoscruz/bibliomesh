"use client";

import { FormEvent, useEffect, useState } from "react";
import { biblioApi, PatronRecord } from "@/lib/api";

interface PatronsTabProps {
  readonly onBanner: (banner: { type: "ok" | "err"; msg: string } | null) => void;
}

type PatronType = "STUDENT" | "TEACHER" | "STAFF" | "PARTNER_LIBRARY";

function genericPatronLabel(type: PatronType, code: string) {
  const prefix =
    type === "STUDENT"
      ? "Estudiante"
      : type === "TEACHER"
        ? "Docente"
        : type === "STAFF"
          ? "Personal"
          : "Biblioteca";
  return `${prefix} ${code}`;
}

export function PatronsTab({ onBanner }: PatronsTabProps) {
  const [patrons, setPatrons] = useState<PatronRecord[]>([]);
  const [patronQuery, setPatronQuery] = useState("");
  const [loadingPatrons, setLoadingPatrons] = useState(false);
  const [patronCode, setPatronCode] = useState("");
  const [patronType, setPatronType] = useState<PatronType>("STUDENT");
  const [patronSection, setPatronSection] = useState("");
  const [bulkPatronLines, setBulkPatronLines] = useState("");

  async function loadPatrons(q = patronQuery) {
    setLoadingPatrons(true);
    try {
      const list = await biblioApi.listPatrons(q);
      setPatrons(list);
    } catch (err) {
      onBanner({
        type: "err",
        msg: err instanceof Error ? err.message : "Error cargando lectores",
      });
    } finally {
      setLoadingPatrons(false);
    }
  }

  useEffect(() => {
    void loadPatrons("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleCreatePatron(e: FormEvent) {
    e.preventDefault();
    const code = patronCode.trim();
    if (!code) return;
    onBanner(null);
    try {
      await biblioApi.upsertPatron({
        identificationNumber: code,
        firstName: genericPatronLabel(patronType, code),
        patronType,
        gradeSection: patronSection.trim() || undefined,
      });
      onBanner({
        type: "ok",
        msg: `Código de lector "${code}" guardado (sin datos personales).`,
      });
      setPatronCode("");
      setPatronSection("");
      await loadPatrons();
    } catch (err) {
      onBanner({
        type: "err",
        msg: err instanceof Error ? err.message : "No se pudo guardar el lector",
      });
    }
  }

  async function handleBulkImportPatrons(e: FormEvent) {
    e.preventDefault();
    const lines = bulkPatronLines
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;
    onBanner(null);
    let ok = 0;
    for (const line of lines) {
      const [rawCode, rawSection] = line.split(/[,\t;]/).map((s) => s.trim());
      if (!rawCode) continue;
      await biblioApi.upsertPatron({
        identificationNumber: rawCode,
        firstName: genericPatronLabel(patronType, rawCode),
        patronType,
        gradeSection: rawSection || patronSection.trim() || undefined,
      });
      ok++;
    }
    setBulkPatronLines("");
    onBanner({
      type: "ok",
      msg: `Se registraron ${ok} códigos de lector (Cero PII).`,
    });
    await loadPatrons();
  }

  async function handleDeactivatePatron(code: string) {
    onBanner(null);
    try {
      await biblioApi.deactivatePatron(code);
      onBanner({ type: "ok", msg: `Código "${code}" desactivado.` });
      await loadPatrons();
    } catch (err) {
      onBanner({
        type: "err",
        msg: err instanceof Error ? err.message : "No se pudo desactivar",
      });
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
      <div className="space-y-4">
        <form
          onSubmit={handleCreatePatron}
          className="space-y-3 rounded-xl border border-slate-800 bg-slate-900 p-5"
        >
          <h2 className="text-lg font-semibold">Registrar Código de Lector</h2>
          <p className="text-xs text-slate-400">
            Modo <strong>Cero PII</strong>: no se guardan nombres reales, teléfonos ni correos.
            Usa el mismo código de tu Excel para cruzarlo con{" "}
            <code className="text-emerald-300">XLOOKUP</code>.
          </p>
          <input
            required
            value={patronCode}
            onChange={(e) => setPatronCode(e.target.value)}
            placeholder="Código genérico (ej. 123, EST-123, DOC-04)"
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          />
          <select
            aria-label="Tipo de lector"
            value={patronType}
            onChange={(e) => setPatronType(e.target.value as PatronType)}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          >
            <option value="STUDENT">Estudiante</option>
            <option value="TEACHER">Docente</option>
            <option value="STAFF">Personal</option>
            <option value="PARTNER_LIBRARY">Biblioteca aliada</option>
          </select>
          <input
            value={patronSection}
            onChange={(e) => setPatronSection(e.target.value)}
            placeholder="Sección / Nivel opcional (ej. 4-A)"
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="w-full rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
          >
            Guardar Código
          </button>
        </form>

        <form
          onSubmit={handleBulkImportPatrons}
          className="space-y-3 rounded-xl border border-slate-800 bg-slate-900 p-5"
        >
          <h3 className="text-sm font-semibold">Carga rápida desde Excel (en lote)</h3>
          <p className="text-xs text-slate-400">
            Pega un código por línea (opcionalmente{" "}
            <code className="text-slate-300">código, sección</code>).
          </p>
          <textarea
            rows={5}
            value={bulkPatronLines}
            onChange={(e) => setBulkPatronLines(e.target.value)}
            placeholder={"EST-101, 4-A\nEST-102, 4-A\nEST-103, 4-B"}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs"
          />
          <button
            type="submit"
            className="w-full rounded-lg bg-slate-800 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700"
          >
            Importar códigos
          </button>
        </form>
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">
            Códigos de Lectores Activos ({patrons.length})
          </h2>
          <div className="flex gap-2">
            <input
              value={patronQuery}
              onChange={(e) => {
                setPatronQuery(e.target.value);
                void loadPatrons(e.target.value);
              }}
              placeholder="Buscar código o sección..."
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs"
            />
            <button
              type="button"
              onClick={() => void loadPatrons()}
              className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold hover:bg-slate-700"
            >
              {loadingPatrons ? "Cargando..." : "Refrescar"}
            </button>
          </div>
        </div>

        <div className="space-y-2">
          {patrons.length === 0 ? (
            <p className="text-sm text-slate-400">
              No hay códigos registrados todavía.
            </p>
          ) : (
            patrons.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm"
              >
                <div>
                  <span className="font-mono font-semibold text-emerald-300">
                    {p.identificationNumber}
                  </span>
                  <span className="ml-2 text-slate-300">{p.fullName}</span>
                  {p.gradeSection && (
                    <span className="ml-2 rounded bg-slate-800 px-2 py-0.5 text-xs text-slate-300">
                      {p.gradeSection}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => handleDeactivatePatron(p.identificationNumber)}
                  className="rounded bg-slate-800 px-2.5 py-1 text-xs text-slate-300 hover:bg-rose-900/60 hover:text-rose-200"
                >
                  Desactivar
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}