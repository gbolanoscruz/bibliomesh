"use client";

import { useState } from "react";
import type { SyntheticEvent } from "react";
import { biblioApi } from "@/lib/api";

interface CreateAudiovisualFormProps {
  readonly selectedSchoolCode: string;
  readonly onBanner: (banner: { type: "ok" | "err"; msg: string } | null) => void;
  readonly onCreated: () => void;
}

const EMPTY_FORM = {
  inscriptionNumber: "",
  itemType: "",
  description: "",
  author: "",
  publisher: "",
  country: "",
  publicationYear: "",
};

export function CreateAudiovisualForm({
  selectedSchoolCode,
  onBanner,
  onCreated,
}: CreateAudiovisualFormProps) {
  const [avForm, setAvForm] = useState(EMPTY_FORM);

  async function handleCreateAudiovisual(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    onBanner(null);
    try {
      const created = await biblioApi.createAudiovisual({
        inscriptionNumber: avForm.inscriptionNumber.trim(),
        itemType: avForm.itemType.trim(),
        description: avForm.description.trim() || undefined,
        author: avForm.author.trim() || undefined,
        publisher: avForm.publisher.trim() || undefined,
        country: avForm.country.trim() || undefined,
        publicationYear: avForm.publicationYear.trim() || undefined,
        schoolCode: selectedSchoolCode || undefined,
      });
      setAvForm(EMPTY_FORM);
      onBanner({
        type: "ok",
        msg: `Recurso "${created.description || created.itemType}" (#${created.inscriptionNumber}) guardado.`,
      });
      onCreated();
    } catch (err) {
      onBanner({
        type: "err",
        msg:
          err instanceof Error ? err.message : "No se pudo guardar el recurso",
      });
    }
  }

  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
      <h2 className="mb-3 text-lg font-semibold">
        Nuevo Audiovisual / Material Didáctico
      </h2>
      <form onSubmit={handleCreateAudiovisual} className="space-y-3">
        <input
          required
          value={avForm.inscriptionNumber}
          onChange={(e) =>
            setAvForm((f) => ({ ...f, inscriptionNumber: e.target.value }))
          }
          placeholder="Inscripción (ej. A-00500) (*)"
          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm"
        />
        <input
          required
          value={avForm.itemType}
          onChange={(e) =>
            setAvForm((f) => ({ ...f, itemType: e.target.value }))
          }
          placeholder="Tipo (Cassette, Lámina, Mapa, DVD, Ficha...) (*)"
          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
        />
        <textarea
          rows={2}
          value={avForm.description}
          onChange={(e) =>
            setAvForm((f) => ({ ...f, description: e.target.value }))
          }
          placeholder="Descripción o título del material"
          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
        />
        <input
          value={avForm.author}
          onChange={(e) => setAvForm((f) => ({ ...f, author: e.target.value }))}
          placeholder="Autor / Creador"
          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
        />
        <div className="grid grid-cols-2 gap-2">
          <input
            value={avForm.publisher}
            onChange={(e) =>
              setAvForm((f) => ({ ...f, publisher: e.target.value }))
            }
            placeholder="Editorial"
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          />
          <input
            value={avForm.country}
            onChange={(e) =>
              setAvForm((f) => ({ ...f, country: e.target.value }))
            }
            placeholder="País"
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          />
        </div>
        <input
          value={avForm.publicationYear}
          onChange={(e) =>
            setAvForm((f) => ({ ...f, publicationYear: e.target.value }))
          }
          placeholder="Año"
          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
        />
        <button
          type="submit"
          className="w-full rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
        >
          Guardar Recurso
        </button>
      </form>
    </section>
  );
}