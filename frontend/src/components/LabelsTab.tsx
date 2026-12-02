"use client";

export interface LabelQueueItem {
  inscription: string;
  title: string;
  dewey: string;
  cutter: string;
}

interface LabelsTabProps {
  readonly labelQueue: readonly LabelQueueItem[];
  readonly onClear: () => void;
}

export function LabelsTab({ labelQueue, onClear }: LabelsTabProps) {
  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Cola de Impresión de Lomos</h2>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950"
          >
            Imprimir
          </button>
          <button
            type="button"
            onClick={onClear}
            className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white"
          >
            Vaciar
          </button>
        </div>
      </div>

      <div id="print-canvas" className="flex flex-wrap gap-3">
        {labelQueue.map((lbl, idx) => (
          <div
            key={`${lbl.inscription}-${idx}`}
            className="flex h-[2in] w-[1.5in] flex-col justify-center rounded border border-dashed border-slate-400 bg-white p-2.5 font-mono text-black"
          >
            <div className="text-sm font-bold">{lbl.dewey}</div>
            <div className="text-sm font-bold">{lbl.cutter}</div>
            <div className="mt-2 font-sans text-xs font-semibold">
              {lbl.inscription}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}