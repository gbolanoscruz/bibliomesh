"use client";

import { useEffect, useState } from "react";
import {
  biblioApi,
  OverdueLoanEntry,
  ReportPeriod,
  ReportsOverview,
} from "@/lib/api";

interface ReportsTabProps {
  readonly selectedSchoolCode: string;
  readonly onBanner: (banner: { type: "ok" | "err"; msg: string } | null) => void;
}

const PERIOD_OPTIONS: { value: ReportPeriod; label: string; subtitle: string }[] = [
  { value: "DAY", label: "Día", subtitle: "Últimos 30 días" },
  { value: "WEEK", label: "Semana", subtitle: "Últimas 12 semanas" },
  { value: "MONTH", label: "Mes", subtitle: "Últimos 12 meses" },
  { value: "YEAR", label: "Año", subtitle: "Últimos 5 años" },
];

export function ReportsTab({ selectedSchoolCode, onBanner }: ReportsTabProps) {
  const [period, setPeriod] = useState<ReportPeriod>("MONTH");
  const [data, setData] = useState<ReportsOverview | null>(null);
  const [loading, setLoading] = useState(false);

  async function loadReports(
    targetPeriod = period,
    school = selectedSchoolCode
  ) {
    setLoading(true);
    try {
      const res = await biblioApi.getReportsOverview(
        targetPeriod,
        school || undefined
      );
      setData(res);
    } catch (err) {
      onBanner({
        type: "err",
        msg:
          err instanceof Error
            ? err.message
            : "Error cargando reportes de biblioteca",
      });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadReports(period, selectedSchoolCode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [period, selectedSchoolCode]);

  async function copyOverdueNotice(loan: OverdueLoanEntry) {
    const notice = [
      `Hola ${loan.patronName}${loan.gradeSection ? ` (${loan.gradeSection})` : ""},`,
      `Te recordamos amablemente devolver el material "${loan.itemTitle}" (código #${loan.itemCode}) a la biblioteca.`,
      `Fecha de vencimiento: ${loan.dueDate} (${loan.daysOverdue} día(s) de atraso).`,
      `¡Gracias!`,
    ].join("\n");

    try {
      await navigator.clipboard.writeText(notice);
      onBanner({
        type: "ok",
        msg: `Aviso de morosidad copiado para ${loan.patronName}. Listo para pegar en WhatsApp o correo.`,
      });
    } catch {
      onBanner({
        type: "err",
        msg: "No se pudo copiar al portapapeles en este navegador.",
      });
    }
  }

  function exportOverdueCsv() {
    if (!data || data.overdueLoans.length === 0) return;
    const headers = [
      "CodigoPrestamo",
      "Inscripcion",
      "Titulo",
      "Lector",
      "Identificacion",
      "Seccion",
      "Telefono",
      "Correo",
      "FechaVencimiento",
      "DiasAtraso",
    ];
    const escapeCsv = (val?: string | number | null) =>
      `"${String(val ?? "").replace(/"/g, '""')}"`;

    const rows = data.overdueLoans.map((l) =>
      [
        l.loanCode,
        l.itemCode,
        l.itemTitle,
        l.patronName,
        l.patronIdentification,
        l.gradeSection,
        l.phone,
        l.email,
        l.dueDate,
        l.daysOverdue,
      ]
        .map(escapeCsv)
        .join(",")
    );

    const csv = "\uFEFF" + [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `morosidad-bibliomesh-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const series = data?.loansByPeriod ?? [];
  const maxLoanCount = Math.max(1, ...series.map((p) => p.loanCount));
  const maxBookReq = Math.max(
    1,
    ...(data?.topBooks.map((b) => b.totalRequests) ?? [1])
  );
  const maxPatronLoans = Math.max(
    1,
    ...(data?.topPatrons.map((p) => p.loanCount) ?? [1])
  );
  const activePeriodMeta = PERIOD_OPTIONS.find((o) => o.value === period);

  return (
    <div className="space-y-6">
      {/* Avisos de morosidad */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-white">
              ⚠️ Avisos de Morosidad ({data?.overdueCount ?? 0})
            </h2>
            <p className="text-xs text-slate-400">
              Préstamos activos cuya fecha de devolución ya venció.
            </p>
          </div>
          <div className="flex gap-2">
            {(data?.overdueLoans.length ?? 0) > 0 && (
              <button
                type="button"
                onClick={exportOverdueCsv}
                className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
              >
                ⬇️ Exportar CSV
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadReports(period, selectedSchoolCode)}
              className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
            >
              {loading ? "Cargando..." : "Refrescar"}
            </button>
          </div>
        </div>

        {!data || data.overdueLoans.length === 0 ? (
          <div className="rounded-xl border border-emerald-900/50 bg-emerald-950/30 p-4 text-sm text-emerald-300">
            ✅ ¡Al día! No hay préstamos vencidos en este momento.
          </div>
        ) : (
          <div className="space-y-2">
            {data.overdueLoans.map((loan) => (
              <div
                key={loan.loanId}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-900/50 bg-rose-950/20 px-4 py-3"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-rose-500/20 px-2 py-0.5 font-mono text-xs font-bold text-rose-300">
                      {loan.daysOverdue} día{loan.daysOverdue === 1 ? "" : "s"} de atraso
                    </span>
                    <span className="font-mono text-xs text-slate-400">
                      #{loan.itemCode}
                    </span>
                    <span className="font-semibold text-white">
                      {loan.itemTitle}
                    </span>
                  </div>
                  <div className="text-xs text-slate-400">
                    Lector:{" "}
                    <span className="text-slate-200">{loan.patronName}</span> (
                    {loan.patronIdentification})
                    {loan.gradeSection ? ` · ${loan.gradeSection}` : ""}
                    {" · "}Venció: {loan.dueDate}
                    {loan.phone ? ` · Tel: ${loan.phone}` : ""}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => copyOverdueNotice(loan)}
                  className="shrink-0 rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-300"
                >
                  📋 Copiar aviso
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Gráfica de préstamos por período */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-white">
              📊 Préstamos por {activePeriodMeta?.label}
            </h2>
            <p className="text-xs text-slate-400">
              {activePeriodMeta?.subtitle} · Total en el período:{" "}
              <span className="font-semibold text-emerald-400">
                {data?.totalLoansInPeriod ?? 0}
              </span>
            </p>
          </div>
          <div className="flex rounded-lg border border-slate-700 bg-slate-950 p-1">
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setPeriod(opt.value)}
                className={`rounded-md px-3 py-1 text-xs font-semibold transition ${
                  period === opt.value
                    ? "bg-emerald-500 text-slate-950"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <svg
            viewBox={`0 0 ${Math.max(600, series.length * 42)} 220`}
            className="h-56 w-full min-w-[540px]"
            role="img"
            aria-label="Gráfica de libros prestados"
          >
            {series.map((pt, idx) => {
              const step = Math.max(600, series.length * 42) / Math.max(1, series.length);
              const barWidth = Math.max(12, Math.min(34, step * 0.58));
              const barHeight = Math.round((pt.loanCount / maxLoanCount) * 150);
              const x = idx * step + (step - barWidth) / 2;
              const y = 175 - barHeight;
              const showLabel =
                series.length <= 14 || idx % 3 === 0 || idx === series.length - 1;

              return (
                <g key={`${pt.label}-${idx}`}>
                  <title>{`${pt.label}: ${pt.loanCount} préstamo(s)`}</title>
                  <rect
                    x={x}
                    y={y}
                    width={barWidth}
                    height={Math.max(2, barHeight)}
                    rx={4}
                    className={
                      pt.loanCount > 0
                        ? "fill-emerald-500 transition-opacity hover:opacity-80"
                        : "fill-slate-800"
                    }
                  />
                  {pt.loanCount > 0 && (
                    <text
                      x={x + barWidth / 2}
                      y={y - 6}
                      textAnchor="middle"
                      className="fill-slate-300 text-[10px] font-semibold"
                    >
                      {pt.loanCount}
                    </text>
                  )}
                  {showLabel && (
                    <text
                      x={x + barWidth / 2}
                      y={198}
                      textAnchor="middle"
                      className="fill-slate-400 text-[10px]"
                    >
                      {pt.label}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      </section>

      {/* Top 10 Libros y Top 10 Lectores */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
          <h2 className="mb-1 text-base font-semibold text-white">
            🏆 Top 10 Libros más solicitados
          </h2>
          <p className="mb-4 text-xs text-slate-400">
            Incluye préstamos a domicilio y consultas en sala.
          </p>

          {!data || data.topBooks.length === 0 ? (
            <p className="text-sm text-slate-400">
              Aún no hay suficientes movimientos registrados.
            </p>
          ) : (
            <ol className="space-y-3">
              {data.topBooks.map((book, idx) => (
                <li key={book.titleId} className="space-y-1">
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="truncate font-medium text-white">
                      <span className="mr-2 font-mono text-xs text-emerald-400">
                        #{idx + 1}
                      </span>
                      {book.title}
                    </span>
                    <span className="shrink-0 font-mono text-xs text-slate-300">
                      {book.totalRequests} ({book.loanCount}P / {book.consultationCount}S)
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full bg-emerald-500"
                      style={{
                        width: `${Math.round((book.totalRequests / maxBookReq) * 100)}%`,
                      }}
                    />
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
          <h2 className="mb-1 text-base font-semibold text-white">
            🎓 Top 10 Lectores más activos
          </h2>
          <p className="mb-4 text-xs text-slate-400">
            Estudiantes y personal con más préstamos registrados.
          </p>

          {!data || data.topPatrons.length === 0 ? (
            <p className="text-sm text-slate-400">
              Aún no hay préstamos registrados.
            </p>
          ) : (
            <ol className="space-y-3">
              {data.topPatrons.map((patron, idx) => (
                <li key={patron.patronId} className="space-y-1">
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="truncate font-medium text-white">
                      <span className="mr-2 font-mono text-xs text-sky-400">
                        #{idx + 1}
                      </span>
                      {patron.fullName}
                      {patron.gradeSection ? (
                        <span className="ml-1.5 text-xs text-slate-400">
                          ({patron.gradeSection})
                        </span>
                      ) : null}
                    </span>
                    <span className="shrink-0 font-mono text-xs text-slate-300">
                      {patron.loanCount} préstamo{patron.loanCount === 1 ? "" : "s"}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full bg-sky-500"
                      style={{
                        width: `${Math.round((patron.loanCount / maxPatronLoans) * 100)}%`,
                      }}
                    />
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}