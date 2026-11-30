"use client";

import { FormEvent, useEffect, useState } from "react";
import { biblioApi, LoanRecord } from "@/lib/api";

interface CirculationTabProps {
  onBanner: (banner: { type: "ok" | "err"; msg: string } | null) => void;
  onStatsChanged: () => void;
}

export function CirculationTab({
  onBanner,
  onStatsChanged,
}: CirculationTabProps) {
  const [activeLoans, setActiveLoans] = useState<LoanRecord[]>([]);
  const [loadingLoans, setLoadingLoans] = useState(false);
  const [patronId, setPatronId] = useState("");
  const [itemCode, setItemCode] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [roomCode, setRoomCode] = useState("");

  async function loadActiveLoans() {
    setLoadingLoans(true);
    try {
      const list = await biblioApi.listActiveLoans();
      setActiveLoans(list);
    } catch (err) {
      onBanner({
        type: "err",
        msg: err instanceof Error ? err.message : "Error cargando préstamos",
      });
    } finally {
      setLoadingLoans(false);
    }
  }

  useEffect(() => {
    loadActiveLoans();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleCheckout(e: FormEvent) {
    e.preventDefault();
    onBanner(null);
    try {
      const loan = await biblioApi.checkout({
        patronIdentification: patronId,
        itemCode,
        dueDate: dueDate || undefined,
      });
      onBanner({
        type: "ok",
        msg: `Préstamo ${loan.loanCode} registrado: ${loan.itemTitle} (${loan.itemCode}) → ${loan.patronName}.`,
      });
      setItemCode("");
      await loadActiveLoans();
      onStatsChanged();
    } catch (err) {
      onBanner({
        type: "err",
        msg: err instanceof Error ? err.message : "Error en préstamo",
      });
    }
  }

  async function handleQuickReturn(codeToReturn = itemCode) {
    if (!codeToReturn.trim()) return;
    onBanner(null);
    try {
      const returned = await biblioApi.returnItem(codeToReturn.trim());
      onBanner({
        type: "ok",
        msg: `Devolución registrada para ${returned.itemCode} (${returned.itemTitle}).`,
      });
      setItemCode("");
      await loadActiveLoans();
      onStatsChanged();
    } catch (err) {
      onBanner({
        type: "err",
        msg: err instanceof Error ? err.message : "Error en devolución",
      });
    }
  }

  async function handleRoomConsultation(e: FormEvent) {
    e.preventDefault();
    if (!roomCode.trim()) return;
    onBanner(null);
    try {
      await biblioApi.registerRoomConsultation(roomCode.trim());
      onBanner({
        type: "ok",
        msg: `Consulta en sala registrada para ${roomCode.trim().toUpperCase()}.`,
      });
      setRoomCode("");
      onStatsChanged();
    } catch (err) {
      onBanner({
        type: "err",
        msg: err instanceof Error ? err.message : "Error en consulta en sala",
      });
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-6">
        <form
          onSubmit={handleCheckout}
          className="space-y-3 rounded-xl border border-slate-800 bg-slate-900 p-5"
        >
          <h2 className="text-lg font-semibold">
            Préstamo y Devolución por Escáner
          </h2>
          <input
            value={patronId}
            onChange={(e) => setPatronId(e.target.value)}
            placeholder="Código de lector (vacío + Enter en código = Devolución)"
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          />
          <input
            required
            value={itemCode}
            onChange={(e) => setItemCode(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !patronId.trim()) {
                e.preventDefault();
                handleQuickReturn(itemCode);
              }
            }}
            placeholder="Código de inscripción o placa de recurso"
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm"
          />
          <input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          />
          <div className="flex gap-2">
            <button
              type="submit"
              className="flex-1 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
            >
              Registrar Préstamo
            </button>
            <button
              type="button"
              onClick={() => handleQuickReturn(itemCode)}
              className="flex-1 rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-sky-400"
            >
              Registrar Devolución
            </button>
          </div>
        </form>

        <form
          onSubmit={handleRoomConsultation}
          className="space-y-3 rounded-xl border border-slate-800 bg-slate-900 p-5"
        >
          <h2 className="text-lg font-semibold">
            Consulta en Sala (Escáner rápido)
          </h2>
          <div className="flex gap-2">
            <input
              required
              value={roomCode}
              onChange={(e) => setRoomCode(e.target.value)}
              placeholder="Escanear inscripción y presionar Enter"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm"
            />
            <button
              type="submit"
              className="rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-300"
            >
              Registrar
            </button>
          </div>
        </form>
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">
            Préstamos Activos ({activeLoans.length})
          </h2>
          <button
            type="button"
            onClick={loadActiveLoans}
            className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold hover:bg-slate-700"
          >
            {loadingLoans ? "Cargando..." : "Refrescar"}
          </button>
        </div>

        <div className="space-y-3">
          {activeLoans.length === 0 && (
            <p className="text-sm text-slate-400">No hay préstamos activos.</p>
          )}
          {activeLoans.map((l) => (
            <div
              key={l.id}
              className="flex items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950 p-3 text-sm"
            >
              <div>
                <div className="font-mono font-semibold text-emerald-400">
                  {l.itemCode} · {l.itemTitle}
                </div>
                <div className="text-xs text-slate-400">
                  Lector: {l.patronName} ({l.patronIdentification})
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleQuickReturn(l.itemCode)}
                className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold hover:bg-slate-700"
              >
                Devolver
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}