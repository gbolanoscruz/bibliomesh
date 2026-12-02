"use client";

import { useEffect, useState } from "react";
import type { SyntheticEvent } from "react";
import { AdminUserRecord, biblioApi, SchoolOption } from "@/lib/api";
import { AdminSession } from "@/lib/session";

interface TeamTabProps {
  readonly adminSession: AdminSession | null;
  readonly schools: readonly SchoolOption[];
  readonly onBanner: (banner: { type: "ok" | "err"; msg: string } | null) => void;
}

export function TeamTab({ adminSession, schools, onBanner }: TeamTabProps) {
  const isSuperAdmin = adminSession?.role === "SUPER_ADMIN";

  const [teamUsers, setTeamUsers] = useState<AdminUserRecord[]>([]);
  const [loadingTeam, setLoadingTeam] = useState(false);
  const [newUserEmail, setNewUserEmail] = useState("");
  const [newUserName, setNewUserName] = useState("");
  const [newUserPassword, setNewUserPassword] = useState("");
  const [newUserRole, setNewUserRole] = useState<
    "LIBRARIAN" | "SCHOOL_ADMIN" | "SUPER_ADMIN"
  >("LIBRARIAN");
  const [newUserSchoolId, setNewUserSchoolId] = useState<string>("");

  async function loadTeamUsers() {
    setLoadingTeam(true);
    try {
      const list = await biblioApi.listAdminUsers();
      setTeamUsers(list);
    } catch (err) {
      onBanner({
        type: "err",
        msg: err instanceof Error ? err.message : "Error cargando equipo",
      });
    } finally {
      setLoadingTeam(false);
    }
  }

  useEffect(() => {
    void loadTeamUsers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleCreateTeamUser(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    onBanner(null);
    try {
      let targetSchoolId = adminSession?.schoolId ?? null;
      if (newUserRole === "SUPER_ADMIN") {
        targetSchoolId = null;
      } else if (isSuperAdmin) {
        targetSchoolId = Number(newUserSchoolId) || null;
      }

      const created = await biblioApi.createAdminUser({
        email: newUserEmail.trim(),
        fullName: newUserName.trim(),
        password: newUserPassword,
        role: newUserRole,
        schoolId: targetSchoolId,
      });
      onBanner({
        type: "ok",
        msg: `Usuario ${created.fullName} (${created.role}) creado correctamente.`,
      });
      setNewUserEmail("");
      setNewUserName("");
      setNewUserPassword("");
      await loadTeamUsers();
    } catch (err) {
      onBanner({
        type: "err",
        msg: err instanceof Error ? err.message : "No se pudo crear el usuario",
      });
    }
  }

  async function handleToggleUserActive(u: AdminUserRecord) {
    onBanner(null);
    try {
      await biblioApi.setAdminUserActive(u.id, !u.active);
      onBanner({
        type: "ok",
        msg: `Cuenta de ${u.fullName} ${!u.active ? "activada" : "desactivada"}.`,
      });
      await loadTeamUsers();
    } catch (err) {
      onBanner({
        type: "err",
        msg: err instanceof Error ? err.message : "No se pudo cambiar el estado",
      });
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
      <form
        onSubmit={handleCreateTeamUser}
        className="space-y-3 rounded-xl border border-slate-800 bg-slate-900 p-5"
      >
        <h2 className="text-lg font-semibold">Nuevo Bibliotecario / Admin</h2>
        <p className="text-xs text-slate-400">
          {isSuperAdmin
            ? "Puedes crear cuentas para cualquier biblioteca registrada."
            : `Las cuentas nuevas quedarán asignadas automáticamente a tu biblioteca (${adminSession?.schoolCode || ""}).`}
        </p>
        <input
          required
          value={newUserName}
          onChange={(e) => setNewUserName(e.target.value)}
          placeholder="Nombre completo (*)"
          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
        />
        <input
          type="email"
          required
          value={newUserEmail}
          onChange={(e) => setNewUserEmail(e.target.value)}
          placeholder="Correo electrónico (*)"
          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
        />
        <input
          type="password"
          required
          minLength={8}
          value={newUserPassword}
          onChange={(e) => setNewUserPassword(e.target.value)}
          placeholder="Contraseña temporal (mín. 8 caracteres)"
          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
        />
        <select
          aria-label="Rol del usuario"
          value={newUserRole}
          onChange={(e) =>
            setNewUserRole(
              e.target.value as "LIBRARIAN" | "SCHOOL_ADMIN" | "SUPER_ADMIN"
            )
          }
          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
        >
          <option value="LIBRARIAN">LIBRARIAN — Bibliotecario</option>
          <option value="SCHOOL_ADMIN">SCHOOL_ADMIN — Admin de Biblioteca</option>
          {isSuperAdmin && (
            <option value="SUPER_ADMIN">SUPER_ADMIN — Administrador Global</option>
          )}
        </select>

        {isSuperAdmin && newUserRole !== "SUPER_ADMIN" && (
          <select
            required
            aria-label="Biblioteca asignada"
            value={newUserSchoolId}
            onChange={(e) => setNewUserSchoolId(e.target.value)}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          >
            <option value="">Seleccionar biblioteca (*)</option>
            {schools.map((s) => (
              <option key={s.id} value={String(s.id)}>
                {s.code} — {s.name}
              </option>
            ))}
          </select>
        )}

        <button
          type="submit"
          className="w-full rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
        >
          Crear Cuenta
        </button>
      </form>

      <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">
            Administradores y Bibliotecarios ({teamUsers.length})
          </h2>
          <button
            type="button"
            onClick={loadTeamUsers}
            className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold hover:bg-slate-700"
          >
            {loadingTeam ? "Cargando..." : "Refrescar"}
          </button>
        </div>

        <div className="space-y-3">
          {teamUsers.map((u) => {
            const school = schools.find((s) => s.id === u.schoolId);
            const isSelf =
              u.email.toLowerCase() === adminSession?.email?.toLowerCase();
            return (
              <div
                key={u.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950 p-3 text-sm"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2 font-semibold text-white">
                    <span>{u.fullName}</span>
                    <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-xs text-sky-300">
                      {u.role}
                    </span>
                    <span
                      className={`rounded px-2 py-0.5 text-xs ${
                        u.active
                          ? "bg-emerald-950 text-emerald-300"
                          : "bg-rose-950 text-rose-300"
                      }`}
                    >
                      {u.active ? "Activo" : "Inactivo"}
                    </span>
                  </div>
                  <div className="text-xs text-slate-400">
                    {u.email}
                    {school && ` · ${school.code} — ${school.name}`}
                    {!school && u.role === "SUPER_ADMIN" && " · Todas las bibliotecas"}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isSelf}
                  onClick={() => handleToggleUserActive(u)}
                  className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-40"
                >
                  {u.active ? "Desactivar" : "Activar"}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}