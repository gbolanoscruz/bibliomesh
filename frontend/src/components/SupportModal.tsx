"use client";

import { useEffect, useState } from "react";
import type { SyntheticEvent } from "react";
import { biblioApi } from "@/lib/api";

const GITHUB_ISSUES_BASE = "https://github.com/gbolanoscruz/bibliomesh/issues";

interface SupportModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly schoolCode: string;
  readonly currentTab: string;
  readonly userRole: string;
}

function toSafeGitHubUrl(raw: string): string {
  try {
    const parsed = new URL(raw);
    if (
      parsed.protocol === "https:" &&
      parsed.hostname === "github.com" &&
      parsed.pathname.startsWith("/gbolanoscruz/bibliomesh/issues")
    ) {
      return parsed.href;
    }
  } catch {
    // fallback below
  }
  return GITHUB_ISSUES_BASE;
}

export function SupportModal({
  open,
  onClose,
  schoolCode,
  currentTab,
  userRole,
}: SupportModalProps) {
  const [category, setCategory] = useState<"BUG" | "QUESTION" | "ENHANCEMENT">(
    "BUG"
  );
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [contact, setContact] = useState("");
  const [website, setWebsite] = useState(""); // honeypot
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<{
    issueNumber: number;
    issueUrl: string;
  } | null>(null);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setCreated(null);
        setError(null);
        onClose();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const prefilledGitHubUrl = (() => {
    const params = new URLSearchParams();
    if (title.trim()) params.set("title", title.trim());
    const bodyText = [
      description.trim() || "Describe aquí tu pregunta o el fallo encontrado:",
      "",
      `Biblioteca: ${schoolCode || "Todas"}`,
      `Pestaña: ${currentTab}`,
    ].join("\n");
    params.set("body", bodyText);
    return `${GITHUB_ISSUES_BASE}/new?${params.toString()}`;
  })();

  async function handleSubmit(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await biblioApi.createSupportIssue({
        category,
        title: title.trim(),
        description: description.trim(),
        contact: contact.trim() || undefined,
        schoolCode: schoolCode || undefined,
        currentTab,
        userRole,
        website: website || undefined,
      });
      setCreated({
        issueNumber: res.issueNumber,
        issueUrl: toSafeGitHubUrl(res.issueUrl),
      });
      setTitle("");
      setDescription("");
      setContact("");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No se pudo enviar el reporte. Puedes usar el enlace directo a GitHub."
      );
    } finally {
      setSubmitting(false);
    }
  }

  function handleResetAndClose() {
    setCreated(null);
    setError(null);
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Cerrar ventana de soporte"
        onClick={handleResetAndClose}
        className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm"
      />
      <dialog
        open
        aria-label="Soporte y reporte de fallos"
        className="relative z-10 m-0 w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-900 p-6 text-slate-100 shadow-2xl"
      >
        <div className="mb-4 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold text-white">
              🛠️ Soporte y Reporte de Fallos
            </h2>
            <p className="text-xs text-slate-400">
              Envía una pregunta, reporte o sugerencia sin necesidad de cuenta en GitHub.
            </p>
          </div>
          <button
            type="button"
            onClick={handleResetAndClose}
            aria-label="Cerrar ventana de soporte"
            className="rounded-full bg-slate-800 px-2.5 py-1 text-sm font-bold text-slate-300 hover:bg-slate-700 hover:text-white"
          >
            ×
          </button>
        </div>

        {created ? (
          <div className="space-y-4 rounded-xl border border-emerald-700/60 bg-emerald-950/40 p-4 text-sm text-emerald-200">
            <p className="font-semibold">
              ¡Gracias! Tu reporte quedó registrado
              {created.issueNumber > 0 ? ` (#${created.issueNumber})` : ""}.
            </p>
            <div className="flex flex-wrap gap-2">
              <a
                href={created.issueUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
              >
                Ver reporte en GitHub ↗
              </a>
              <button
                type="button"
                onClick={handleResetAndClose}
                className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
              >
                Cerrar
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
            {error && (
              <div className="rounded-lg border border-rose-700/60 bg-rose-950/50 px-3 py-2 text-xs text-rose-300">
                {error}
              </div>
            )}

            {/* Honeypot invisible para bots */}
            <input
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              className="hidden"
              aria-hidden="true"
            />

            <select
              aria-label="Tipo de reporte"
              value={category}
              onChange={(e) =>
                setCategory(
                  e.target.value as "BUG" | "QUESTION" | "ENHANCEMENT"
                )
              }
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            >
              <option value="BUG">🐛 Reportar un fallo</option>
              <option value="QUESTION">❓ Hacer una pregunta</option>
              <option value="ENHANCEMENT">💡 Sugerir una mejora</option>
            </select>

            <input
              required
              minLength={5}
              maxLength={140}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Asunto breve (*)"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            />

            <textarea
              required
              minLength={10}
              maxLength={3000}
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Cuéntanos qué pasó o qué necesitas (*)..."
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            />

            <input
              maxLength={120}
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder="Tu nombre o correo (opcional, para responderte)"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            />

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <a
                href={prefilledGitHubUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-slate-400 underline hover:text-emerald-300"
              >
                ¿Tienes cuenta? Abrir directo en GitHub ↗
              </a>

              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
              >
                {submitting ? "Enviando..." : "Enviar reporte"}
              </button>
            </div>
          </form>
        )}
      </dialog>
    </div>
  );
}