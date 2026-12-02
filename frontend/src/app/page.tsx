"use client";

import { SyntheticEvent, useEffect, useState } from "react";
import { biblioApi, DashboardStats, SchoolOption } from "@/lib/api";
import {
  AdminSession,
  getSavedSchoolCode,
  getSavedTheme,
  loadAdminSession,
  saveAdminSession,
  saveSchoolCodeCookie,
  saveThemeCookie,
  ThemeId,
} from "@/lib/session";
import { CatalogTab } from "@/components/CatalogTab";
import { CirculationTab } from "@/components/CirculationTab";
import { LabelQueueItem, LabelsTab } from "@/components/LabelsTab";
import { PatronsTab } from "@/components/PatronsTab";
import { TeamTab } from "@/components/TeamTab";
import { SupportModal } from "@/components/SupportModal";
import { ReportsTab } from "@/components/ReportsTab";
import { InterlibraryTab } from "@/components/InterlibraryTab";

type Tab = "catalog" | "circulation" | "patrons" | "labels" | "reports" | "interlibrary" | "team";

export default function HomePage() {
  const [tab, setTab] = useState<Tab>("catalog");
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [schools, setSchools] = useState<SchoolOption[]>([]);
  const [selectedSchoolCode, setSelectedSchoolCode] = useState<string>("");
  const [adminSession, setAdminSession] = useState<AdminSession | null>(null);
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);
  const [banner, setBanner] = useState<{ type: "ok" | "err"; msg: string } | null>(
    null
  );
  const [labelQueue, setLabelQueue] = useState<LabelQueueItem[]>([]);

  const isAdmin = Boolean(adminSession?.token);
  const isSuperAdmin = adminSession?.role === "SUPER_ADMIN";
  const canManageTeam =
    adminSession?.role === "SUPER_ADMIN" || adminSession?.role === "SCHOOL_ADMIN";

  const [showSupportModal, setShowSupportModal] = useState(false);

  const [theme, setTheme] = useState<ThemeId>("dark");

  function handleSelectTheme(nextTheme: ThemeId) {
    setTheme(nextTheme);
    saveThemeCookie(nextTheme);
    if (typeof document !== "undefined") {
      document.documentElement.dataset.theme = nextTheme;
    }
  }

  async function loadStats(schoolCode = selectedSchoolCode) {
    try {
      const nextStats = await biblioApi.getStats(schoolCode || undefined);
      setStats(nextStats);
    } catch {
      // handled silently
    }
  }

  useEffect(() => {
    const existingSession = loadAdminSession();
    setAdminSession(existingSession);

    const params =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search)
        : null;
    const urlSchool = params?.get("school")?.trim().toUpperCase() || "";
    const cookieSchool = getSavedSchoolCode() || "";
    const initialSchool =
      existingSession?.role !== "SUPER_ADMIN" && existingSession?.schoolCode
        ? existingSession.schoolCode.toUpperCase()
        : urlSchool || cookieSchool;

    if (initialSchool) {
      setSelectedSchoolCode(initialSchool);
      saveSchoolCodeCookie(initialSchool);
    }

    const savedTheme = getSavedTheme();
    setTheme(savedTheme);
    document.documentElement.dataset.theme = savedTheme;

    void loadStats();
    biblioApi
      .listPublicSchools()
      .then(setSchools)
      .catch(() => {});
  }, []);

  function handleSelectSchool(code: string) {
    const normalized = code.trim().toUpperCase();
    setSelectedSchoolCode(normalized);
    if (normalized) {
      saveSchoolCodeCookie(normalized);
    }
    void loadStats(normalized);
  }

  async function handleAdminLogin(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoggingIn(true);
    setBanner(null);
    try {
      const session = await biblioApi.loginAdmin({
        email: loginEmail.trim(),
        password: loginPassword,
      });
      saveAdminSession(session);
      setAdminSession(session);
      setShowLoginModal(false);
      setLoginPassword("");

      const targetSchool =
        session.role !== "SUPER_ADMIN" && session.schoolCode
          ? session.schoolCode.toUpperCase()
          : selectedSchoolCode;
      if (targetSchool) {
        setSelectedSchoolCode(targetSchool);
        saveSchoolCodeCookie(targetSchool);
      }

      setBanner({
        type: "ok",
        msg: `Sesión iniciada como ${session.fullName || session.email} (${session.role}).`,
      });
      void loadStats();
    } catch (err) {
      setBanner({
        type: "err",
        msg: err instanceof Error ? err.message : "Error al iniciar sesión",
      });
    } finally {
      setLoggingIn(false);
    }
  }

  function handleLogout() {
    saveAdminSession(null);
    setAdminSession(null);
    setTab("catalog");
    setBanner({
      type: "ok",
      msg: "Sesión de administrador cerrada. Modo lector libre activo.",
    });
  }

  function handleQueueLabel(item: LabelQueueItem) {
    setLabelQueue((prev) => [...prev, item]);
    setBanner({
      type: "ok",
      msg: `Etiqueta ${item.inscription} añadida a la cola de impresión.`,
    });
  }

  const schoolBadge = adminSession?.schoolCode ? ` · ${adminSession.schoolCode}` : "";

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-emerald-400">
            📚 BiblioMesh
          </h1>
          <p className="text-sm text-slate-400">
            {isAdmin
              ? `Admin: ${adminSession?.fullName || adminSession?.email} (${adminSession?.role}${schoolBadge})`
              : "Modo lector libre (sin login) · Consulta de catálogo por biblioteca"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Seleccionar biblioteca o escuela"
            value={selectedSchoolCode}
            disabled={isAdmin && !isSuperAdmin && Boolean(adminSession?.schoolCode)}
            onChange={(e) => handleSelectSchool(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-200 disabled:opacity-70"
          >
            <option value="">Todas las bibliotecas</option>
            {schools.map((s) => (
              <option key={s.id} value={s.code}>
                {s.code} — {s.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Seleccionar tema visual"
            value={theme}
            onChange={(e) => handleSelectTheme(e.target.value as ThemeId)}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-200"
          >
            <option value="dark">🌙 Oscuro</option>
            <option value="light">☀️ Claro</option>
            <option value="blue">🌊 Azul</option>
            <option value="pink">🌸 Rosado</option>
          </select>

          {isAdmin && (
            <nav className="flex flex-wrap gap-2">
              {(
                [
                  ["catalog", "Catálogo & ISBN"],
                  ["circulation", "Circulación y Sala"],
                  ["patrons", "Lectores"],
                  ["labels", `Etiquetas (${labelQueue.length})`],
                  ["reports", "Informes"],
                  ["interlibrary", "Intercambio de materiales"],
                  ...(canManageTeam ? ([["team", "Equipo"]] as const) : []),
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
                    tab === id
                      ? "bg-emerald-500 text-slate-950"
                      : "bg-slate-900 text-slate-300 hover:bg-slate-800"
                  }`}
                >
                  {label}
                </button>
              ))}
            </nav>
          )}

          {isAdmin ? (
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-lg bg-slate-800 px-3 py-2 text-sm font-semibold text-rose-300 hover:bg-slate-700"
            >
              Cerrar sesión
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowLoginModal((prev) => !prev)}
              className="rounded-lg bg-sky-500 px-3 py-2 text-sm font-semibold text-slate-950 hover:bg-sky-400"
            >
              Admin Login
            </button>
          )}
        </div>
      </header>

      {!isAdmin && showLoginModal && (
        <form
          onSubmit={handleAdminLogin}
          className="mb-6 grid gap-3 rounded-xl border border-slate-800 bg-slate-900 p-4 sm:grid-cols-[1fr_1fr_auto]"
        >
          <input
            type="email"
            required
            value={loginEmail}
            onChange={(e) => setLoginEmail(e.target.value)}
            placeholder="Correo de administrador"
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          />
          <input
            type="password"
            required
            value={loginPassword}
            onChange={(e) => setLoginPassword(e.target.value)}
            placeholder="Contraseña"
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={loggingIn}
            className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
          >
            {loggingIn ? "Entrando..." : "Ingresar"}
          </button>
        </form>
      )}

      {isAdmin && (
        <section className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
            <div className="text-2xl font-bold">{stats?.totalBookCopies ?? 0}</div>
            <div className="text-xs uppercase text-slate-400">Ejemplares</div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
            <div className="text-2xl font-bold">{stats?.activePatrons ?? 0}</div>
            <div className="text-xs uppercase text-slate-400">Lectores activos</div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
            <div className="text-2xl font-bold text-amber-400">
              {stats?.activeLoans ?? 0}
            </div>
            <div className="text-xs uppercase text-slate-400">Préstamos activos</div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
            <div className="text-2xl font-bold text-emerald-400">
              {stats?.roomConsultations ?? 0}
            </div>
            <div className="text-xs uppercase text-slate-400">Consultas en sala</div>
          </div>
        </section>
      )}

      {banner && (
        <div
          className={`mb-6 rounded-xl border px-4 py-3 text-sm font-medium ${
            banner.type === "ok"
              ? "border-emerald-700/60 bg-emerald-950/50 text-emerald-300"
              : "border-rose-700/60 bg-rose-950/50 text-rose-300"
          }`}
        >
          {banner.msg}
        </div>
      )}

      {tab === "catalog" && (
        <CatalogTab
          isAdmin={isAdmin}
          selectedSchoolCode={selectedSchoolCode}
          onBanner={setBanner}
          onQueueLabel={handleQueueLabel}
          onStatsChanged={loadStats}
        />
      )}

      {isAdmin && tab === "circulation" && (
        <CirculationTab onBanner={setBanner} onStatsChanged={loadStats} />
      )}

      {isAdmin && tab === "patrons" && <PatronsTab onBanner={setBanner} />}

      {isAdmin && tab === "labels" && (
        <LabelsTab
          labelQueue={labelQueue}
          onClear={() => setLabelQueue([])}
        />
      )}

      {isAdmin && tab === "reports" && (
        <ReportsTab
          selectedSchoolCode={selectedSchoolCode}
          onBanner={setBanner}
        />
      )}

      {isAdmin && tab === "interlibrary" && (
        <InterlibraryTab
          adminSession={adminSession}
          schools={schools}
          selectedSchoolCode={selectedSchoolCode}
          onBanner={setBanner}
        />
      )}

      {canManageTeam && tab === "team" && (
        <TeamTab
          adminSession={adminSession}
          schools={schools}
          onBanner={setBanner}
        />
      )}
      <footer className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-5 text-xs text-slate-400">
        <span>BiblioMesh · Red de Bibliotecas Escolares</span>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setShowSupportModal(true)}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 font-medium text-slate-200 hover:border-emerald-500/60 hover:text-emerald-300"
          >
            🛠️ Soporte / Reportar fallo
          </button>
          <a
            href="https://github.com/gbolanoscruz/bibliomesh/issues"
            target="_blank"
            rel="noopener noreferrer"
            className="text-slate-400 underline hover:text-slate-200"
          >
            GitHub Issues ↗
          </a>
        </div>
      </footer>

      <SupportModal
        open={showSupportModal}
        onClose={() => setShowSupportModal(false)}
        schoolCode={selectedSchoolCode}
        currentTab={tab}
        userRole={adminSession?.role ?? "LECTOR"}
      />
    </div>
  );
}