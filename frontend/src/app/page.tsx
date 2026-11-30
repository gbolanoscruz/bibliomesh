"use client";

import { FormEvent, useEffect, useState } from "react";
import {
  AudiovisualResource,
  biblioApi,
  AdminUserRecord,
  BibliographicTitle,
  CatalogTitleFilters,
  DashboardStats,
  LoanRecord,
  PatronRecord,
} from "@/lib/api";
import {
  AdminSession,
  getSavedSchoolCode,
  loadAdminSession,
  saveAdminSession,
  saveSchoolCodeCookie,
} from "@/lib/session";

type Tab = "catalog" | "circulation" | "patrons" | "labels" | "team";

interface SchoolOption {
  id: number;
  code: string;
  name: string;
  seqPadding?: number;
  lastInscriptionSeq?: number;
}

function BookCoverThumbnail({
  coverUrl,
  title,
}: {
  coverUrl: string | null;
  title: string;
}) {
  const [failed, setFailed] = useState(false);

  if (coverUrl && !failed) {
    return (
      <img
        src={coverUrl}
        alt={`Portada de ${title}`}
        loading="lazy"
        onError={() => setFailed(true)}
        className="h-20 w-14 shrink-0 rounded border border-slate-700/80 bg-slate-950 object-cover shadow-sm"
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className="flex h-20 w-14 shrink-0 flex-col items-center justify-center rounded border border-slate-800 bg-gradient-to-b from-slate-800/80 to-slate-950 text-slate-500 shadow-sm"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        className="h-6 w-6 opacity-75"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M12 6.042A8.967 8.967 0 0 0 6 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 0 1 6 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 0 1 6-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0 0 18 18a8.967 8.967 0 0 0-6 2.292m0-14.25v14.25"
        />
      </svg>
    </div>
  );
}

export default function HomePage() {
  const [tab, setTab] = useState<Tab>("catalog");
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [titles, setTitles] = useState<BibliographicTitle[]>([]);
  const [activeLoans, setActiveLoans] = useState<LoanRecord[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);
  const [loadingTitles, setLoadingTitles] = useState(false);
  const [banner, setBanner] = useState<{ type: "ok" | "err"; msg: string } | null>(
    null
  );

  // Audiovisuals & didactic materials state
  const [catalogView, setCatalogView] = useState<"books" | "audiovisuals">("books");
  const [audiovisuals, setAudiovisuals] = useState<AudiovisualResource[]>([]);
  const [avPage, setAvPage] = useState(0);
  const [avTotalPages, setAvTotalPages] = useState(0);
  const [avTotalElements, setAvTotalElements] = useState(0);

  // Reader school selection persisted in cookie + Admin session
  const [schools, setSchools] = useState<SchoolOption[]>([]);
  const [selectedSchoolCode, setSelectedSchoolCode] = useState<string>("");
  const [adminSession, setAdminSession] = useState<AdminSession | null>(null);
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);

  // Catalog form + ISBN lookup
  const [isbn, setIsbn] = useState("");
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [publisher, setPublisher] = useState("");
  const [publicationYear, setPublicationYear] = useState("");
  const [deweyCode, setDeweyCode] = useState("");
  const [cutterCode, setCutterCode] = useState("");
  const [inscriptionNumber, setInscriptionNumber] = useState("");
  const [coverUrl, setCoverUrl] = useState("");
  const [synopsis, setSynopsis] = useState("");
  const [lookingUpIsbn, setLookingUpIsbn] = useState(false);

  // Circulation & scanner inputs
  const [patronId, setPatronId] = useState("");
  const [itemCode, setItemCode] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [roomCode, setRoomCode] = useState("");

  // Label print queue
  const [labelQueue, setLabelQueue] = useState<
    { inscription: string; title: string; dewey: string; cutter: string }[]
  >([]);

  const isAdmin = Boolean(adminSession?.token);
  const isSuperAdmin = adminSession?.role === "SUPER_ADMIN";

  const canManageTeam =
    adminSession?.role === "SUPER_ADMIN" || adminSession?.role === "SCHOOL_ADMIN";

  const [teamUsers, setTeamUsers] = useState<AdminUserRecord[]>([]);
  const [loadingTeam, setLoadingTeam] = useState(false);
  const [newUserEmail, setNewUserEmail] = useState("");
  const [newUserName, setNewUserName] = useState("");
  const [newUserPassword, setNewUserPassword] = useState("");
  const [newUserRole, setNewUserRole] = useState<"LIBRARIAN" | "SCHOOL_ADMIN" | "SUPER_ADMIN">("LIBRARIAN");
  const [newUserSchoolId, setNewUserSchoolId] = useState<string>("");

  const [filterRecreational, setFilterRecreational] = useState(false);
  const [filterRecommended, setFilterRecommended] = useState(false);
  const [filterAvailableOnly, setFilterAvailableOnly] = useState(false);

  const [patrons, setPatrons] = useState<PatronRecord[]>([]);
  const [patronQuery, setPatronQuery] = useState("");
  const [loadingPatrons, setLoadingPatrons] = useState(false);
  const [patronCode, setPatronCode] = useState("");
  const [patronType, setPatronType] = useState<
    "STUDENT" | "TEACHER" | "STAFF" | "PARTNER_LIBRARY"
  >("STUDENT");
  const [patronSection, setPatronSection] = useState("");
  const [bulkPatronLines, setBulkPatronLines] = useState("");
  async function refreshAll(
    q = searchQuery,
    schoolCode = selectedSchoolCode,
    targetPage = page,
    filters: CatalogTitleFilters = {
      recreational: filterRecreational,
      recommended: filterRecommended,
      availableOnly: filterAvailableOnly,
    }
  ) {
    setLoadingTitles(true);
    try {
      const requests: Promise<unknown>[] = [
        biblioApi.getStats(),
        biblioApi.searchTitlesPaged(
          q,
          schoolCode || undefined,
          targetPage,
          24,
          filters
        ),
      ];
      if (isAdmin) {
        requests.push(biblioApi.listActiveLoans());
      }
      requests.push(biblioApi.listPublicSchools());

      const results = await Promise.allSettled(requests);
      if (results[0]?.status === "fulfilled") {
        setStats(results[0].value as DashboardStats);
      }
      if (results[1]?.status === "fulfilled") {
        const paged = results[1].value as {
          items: BibliographicTitle[];
          page: number;
          totalPages: number;
          totalElements: number;
        };
        setTitles(paged.items);
        setPage(paged.page);
        setTotalPages(paged.totalPages);
        setTotalElements(paged.totalElements);
      }
      if (isAdmin && results[2]?.status === "fulfilled") {
        setActiveLoans(results[2].value as LoanRecord[]);
      }
      const schoolsIdx = isAdmin ? 3 : 2;
      if (results[schoolsIdx]?.status === "fulfilled") {
        setSchools(results[schoolsIdx].value as SchoolOption[]);
      }
    } catch {
      // handled per-request
    } finally {
      setLoadingTitles(false);
    }
  }

  async function loadAudiovisuals(
    q = searchQuery,
    schoolCode = selectedSchoolCode,
    targetPage = avPage
  ) {
    setLoadingTitles(true);
    try {
      const paged = await biblioApi.searchAudiovisualsPaged(
        q,
        schoolCode || undefined,
        targetPage,
        24
      );
      setAudiovisuals(paged.items);
      setAvPage(paged.page);
      setAvTotalPages(paged.totalPages);
      setAvTotalElements(paged.totalElements);
    } catch {
      // handled silently
    } finally {
      setLoadingTitles(false);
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

    refreshAll("", initialSchool, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleSelectSchool(code: string) {
    const normalized = code.trim().toUpperCase();
    setSelectedSchoolCode(normalized);
    setPage(0);
    setAvPage(0);
    if (normalized) {
      saveSchoolCodeCookie(normalized);
    }
    refreshAll(searchQuery, normalized, 0);
    if (catalogView === "audiovisuals") {
      loadAudiovisuals(searchQuery, normalized, 0);
    }
  }

  async function handleAdminLogin(e: FormEvent) {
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
      await refreshAll(searchQuery, targetSchool, 0);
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
    setActiveLoans([]);
    setTab("catalog");
    setBanner({
      type: "ok",
      msg: "Sesión de administrador cerrada. Modo lector libre activo.",
    });
  }

  async function handleMarkCopyUnavailable(
    copyId: number,
    inscription: string,
    status: "LOST" | "DAMAGED" | "ERROR_ENTRY" | "WITHDRAWN"
  ) {
    if (!isAdmin) return;
    setBanner(null);
    try {
      await biblioApi.updateCopyStatus(copyId, {
        status,
        unavailableReason: status,
      });
      setBanner({
        type: "ok",
        msg: `Ejemplar ${inscription} marcado como ${status}.`,
      });
      await refreshAll();
    } catch (err) {
      setBanner({
        type: "err",
        msg: err instanceof Error ? err.message : "No se pudo actualizar estado",
      });
    }
  }

  async function handleIsbnLookup() {
    if (!isbn.trim()) return;
    setLookingUpIsbn(true);
    setBanner(null);
    try {
      const res = await biblioApi.lookupIsbn(isbn.trim());
      if (!res.found) {
        setBanner({
          type: "err",
          msg: `No se encontraron metadatos para el ISBN ${res.isbn}. Puedes llenarlos manualmente.`,
        });
        return;
      }
      setTitle(res.title || "");
      setAuthor(res.author || "");
      setPublisher(res.publisher || "");
      setPublicationYear(res.publicationYear || "");
      setSynopsis(res.synopsis || "");
      setCoverUrl(res.coverUrl || "");
      setBanner({
        type: "ok",
        msg: res.alreadyInCatalog
          ? `Título ya existente en catálogo (${res.existingCopyCount} copia(s)). Si guardas, se creará un nuevo ejemplar.`
          : `Metadatos cargados desde ${res.source} para ISBN ${res.isbn}.`,
      });
    } catch (err) {
      setBanner({
        type: "err",
        msg: err instanceof Error ? err.message : "Error consultando ISBN",
      });
    } finally {
      setLookingUpIsbn(false);
    }
  }

  async function handleCreateTitle(e: FormEvent) {
    e.preventDefault();
    if (!isAdmin) return;
    setBanner(null);
    try {
      const created = await biblioApi.createTitle({
        isbn: isbn || undefined,
        title,
        author: author || undefined,
        publisher: publisher || undefined,
        publicationYear: publicationYear || undefined,
        deweyCode: deweyCode || undefined,
        cutterCode: cutterCode || undefined,
        inscriptionNumber: inscriptionNumber || undefined,
        coverUrl: coverUrl || undefined,
        synopsis: synopsis || undefined,
      });
      const firstIns = created.copies[0]?.inscriptionNumber || "";
      setBanner({
        type: "ok",
        msg: `Guardado "${created.title}" (Inscripción: ${firstIns}).`,
      });
      setIsbn("");
      setTitle("");
      setAuthor("");
      setPublisher("");
      setPublicationYear("");
      setDeweyCode("");
      setCutterCode("");
      setInscriptionNumber("");
      setCoverUrl("");
      setSynopsis("");
      await refreshAll();
    } catch (err) {
      setBanner({
        type: "err",
        msg: err instanceof Error ? err.message : "No se pudo guardar",
      });
    }
  }

  async function handleCheckout(e: FormEvent) {
    e.preventDefault();
    if (!isAdmin) return;
    setBanner(null);
    try {
      const loan = await biblioApi.checkout({
        patronIdentification: patronId,
        itemCode,
        dueDate: dueDate || undefined,
      });
      setBanner({
        type: "ok",
        msg: `Préstamo ${loan.loanCode} registrado: ${loan.itemTitle} (${loan.itemCode}) → ${loan.patronName}.`,
      });
      setItemCode("");
      await refreshAll();
    } catch (err) {
      setBanner({
        type: "err",
        msg: err instanceof Error ? err.message : "Error en préstamo",
      });
    }
  }

  async function handleQuickReturn(codeToReturn = itemCode) {
    if (!isAdmin || !codeToReturn.trim()) return;
    setBanner(null);
    try {
      const returned = await biblioApi.returnItem(codeToReturn.trim());
      setBanner({
        type: "ok",
        msg: `Devolución registrada para ${returned.itemCode} (${returned.itemTitle}).`,
      });
      setItemCode("");
      await refreshAll();
    } catch (err) {
      setBanner({
        type: "err",
        msg: err instanceof Error ? err.message : "Error en devolución",
      });
    }
  }

  async function handleRoomConsultation(e: FormEvent) {
    e.preventDefault();
    if (!isAdmin || !roomCode.trim()) return;
    setBanner(null);
    try {
      await biblioApi.registerRoomConsultation(roomCode.trim());
      setBanner({
        type: "ok",
        msg: `Consulta en sala registrada para ${roomCode.trim().toUpperCase()}.`,
      });
      setRoomCode("");
      await refreshAll();
    } catch (err) {
      setBanner({
        type: "err",
        msg: err instanceof Error ? err.message : "Error en consulta en sala",
      });
    }
  }

  function queueBookLabel(t: BibliographicTitle, inscription: string) {
    setLabelQueue((prev) => [
      ...prev,
      {
        inscription,
        title: t.title,
        dewey: t.deweyCode || "-",
        cutter: t.cutterCode || "-",
      },
    ]);
    setBanner({
      type: "ok",
      msg: `Etiqueta ${inscription} añadida a la cola de impresión.`,
    });
  }

  async function loadTeamUsers() {
    if (!canManageTeam) return;
    setLoadingTeam(true);
    try {
      const list = await biblioApi.listAdminUsers();
      setTeamUsers(list);
    } catch (err) {
      setBanner({
        type: "err",
        msg: err instanceof Error ? err.message : "Error cargando equipo",
      });
    } finally {
      setLoadingTeam(false);
    }
  }

  async function handleCreateTeamUser(e: FormEvent) {
    e.preventDefault();
    if (!canManageTeam) return;
    setBanner(null);
    try {
      const targetSchoolId =
        newUserRole === "SUPER_ADMIN"
          ? null
          : isSuperAdmin
            ? Number(newUserSchoolId) || null
            : adminSession?.schoolId ?? null;

      const created = await biblioApi.createAdminUser({
        email: newUserEmail.trim(),
        fullName: newUserName.trim(),
        password: newUserPassword,
        role: newUserRole,
        schoolId: targetSchoolId,
      });
      setBanner({
        type: "ok",
        msg: `Usuario ${created.fullName} (${created.role}) creado correctamente.`,
      });
      setNewUserEmail("");
      setNewUserName("");
      setNewUserPassword("");
      await loadTeamUsers();
    } catch (err) {
      setBanner({
        type: "err",
        msg: err instanceof Error ? err.message : "No se pudo crear el usuario",
      });
    }
  }

  async function handleToggleUserActive(u: AdminUserRecord) {
    setBanner(null);
    try {
      await biblioApi.setAdminUserActive(u.id, !u.active);
      setBanner({
        type: "ok",
        msg: `Cuenta de ${u.fullName} ${!u.active ? "activada" : "desactivada"}.`,
      });
      await loadTeamUsers();
    } catch (err) {
      setBanner({
        type: "err",
        msg: err instanceof Error ? err.message : "No se pudo cambiar el estado",
      });
    }
  }

  function genericPatronLabel(
    type: "STUDENT" | "TEACHER" | "STAFF" | "PARTNER_LIBRARY",
    code: string
  ) {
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

  async function loadPatrons(q = patronQuery) {
    if (!isAdmin) return;
    setLoadingPatrons(true);
    try {
      const list = await biblioApi.listPatrons(q);
      setPatrons(list);
    } catch (err) {
      setBanner({
        type: "err",
        msg: err instanceof Error ? err.message : "Error cargando lectores",
      });
    } finally {
      setLoadingPatrons(false);
    }
  }

  async function handleCreatePatron(e: FormEvent) {
    e.preventDefault();
    const code = patronCode.trim();
    if (!code) return;
    setBanner(null);
    try {
      await biblioApi.upsertPatron({
        identificationNumber: code,
        firstName: genericPatronLabel(patronType, code),
        patronType,
        gradeSection: patronSection.trim() || undefined,
      });
      setBanner({
        type: "ok",
        msg: `Código de lector "${code}" guardado (sin datos personales).`,
      });
      setPatronCode("");
      setPatronSection("");
      await loadPatrons();
    } catch (err) {
      setBanner({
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
    setBanner(null);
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
    setBanner({
      type: "ok",
      msg: `Se registraron ${ok} códigos de lector (Cero PII).`,
    });
    await loadPatrons();
  }

  async function handleDeactivatePatron(code: string) {
    setBanner(null);
    try {
      await biblioApi.deactivatePatron(code);
      setBanner({ type: "ok", msg: `Código "${code}" desactivado.` });
      await loadPatrons();
    } catch (err) {
      setBanner({
        type: "err",
        msg: err instanceof Error ? err.message : "No se pudo desactivar",
      });
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-emerald-400">
            📚 BiblioMesh
          </h1>
          <p className="text-sm text-slate-400">
            {isAdmin
              ? `Admin: ${adminSession?.fullName || adminSession?.email} (${adminSession?.role}${
                  adminSession?.schoolCode ? ` · ${adminSession.schoolCode}` : ""
                })`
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

          {isAdmin && (
            <nav className="flex gap-2">
              {(
                [
                  ["catalog", "Catálogo & ISBN"],
                  ["circulation", "Circulación y Sala"],
                  ["patrons", "Lectores"],
                  ["labels", `Etiquetas (${labelQueue.length})`],
                  ...(canManageTeam ? ([["team", "Equipo"]] as const) : []),
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setTab(id);
                    if (id === "patrons") {
                      loadPatrons();
                    } else if (id === "team") {
                      loadTeamUsers();
                    }
                  }}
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
        <div
          className={`grid gap-6 ${
            isAdmin ? "lg:grid-cols-[360px_1fr]" : "grid-cols-1"
          }`}
        >
          {isAdmin && (
            <aside className="rounded-xl border border-slate-800 bg-slate-900 p-5">
              <h2 className="mb-4 text-lg font-semibold">
                Nuevo Libro / Autocompletar ISBN
              </h2>

              <div className="mb-4 flex gap-2">
                <input
                  value={isbn}
                  onChange={(e) => setIsbn(e.target.value)}
                  placeholder="ISBN 10 o 13 (ej. 9780134685991)"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
                />
                <button
                  type="button"
                  onClick={handleIsbnLookup}
                  disabled={lookingUpIsbn}
                  className="shrink-0 rounded-lg bg-sky-500 px-3 py-2 text-sm font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
                >
                  {lookingUpIsbn ? "..." : "Buscar ISBN"}
                </button>
              </div>

              <form onSubmit={handleCreateTitle} className="space-y-3">
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Título principal (*)"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
                />
                <input
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  placeholder="Autor / Creador"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    value={deweyCode}
                    onChange={(e) => setDeweyCode(e.target.value)}
                    placeholder="Dewey (ej. 005.13)"
                    className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
                  />
                  <input
                    value={cutterCode}
                    onChange={(e) => setCutterCode(e.target.value)}
                    placeholder="Cutter (ej. B651e)"
                    className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    value={publisher}
                    onChange={(e) => setPublisher(e.target.value)}
                    placeholder="Editorial"
                    className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
                  />
                  <input
                    value={publicationYear}
                    onChange={(e) => setPublicationYear(e.target.value)}
                    placeholder="Año"
                    className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
                  />
                </div>
                <input
                  value={inscriptionNumber}
                  onChange={(e) => setInscriptionNumber(e.target.value)}
                  placeholder="Inscripción (vacío = consecutivo de escuela)"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
                />
                <input
                  value={coverUrl}
                  onChange={(e) => setCoverUrl(e.target.value)}
                  placeholder="URL de portada"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
                />
                <textarea
                  rows={3}
                  value={synopsis}
                  onChange={(e) => setSynopsis(e.target.value)}
                  placeholder="Resumen o sinopsis"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  className="w-full rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
                >
                  Guardar Título y Ejemplar
                </button>
              </form>
            </aside>
          )}

          <main className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setCatalogView("books");
                  refreshAll(searchQuery, selectedSchoolCode, 0);
                }}
                className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition ${
                  catalogView === "books"
                    ? "bg-emerald-500 text-slate-950"
                    : "border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800"
                }`}
              >
                📚 Libros ({totalElements.toLocaleString()})
              </button>
              <button
                type="button"
                onClick={() => {
                  setCatalogView("audiovisuals");
                  loadAudiovisuals(searchQuery, selectedSchoolCode, 0);
                }}
                className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition ${
                  catalogView === "audiovisuals"
                    ? "bg-sky-500 text-slate-950"
                    : "border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800"
                }`}
              >
                🎬 Audiovisuales y Material Didáctico
                {avTotalElements > 0 ? ` (${avTotalElements.toLocaleString()})` : ""}
              </button>
            </div>
            
             <div className="flex gap-2">
              <input
                value={searchQuery}
                onChange={(e) => {
                  const val = e.target.value;
                  setSearchQuery(val);
                  if (catalogView === "books") {
                    setPage(0);
                    refreshAll(val, selectedSchoolCode, 0);
                  } else {
                    setAvPage(0);
                    loadAudiovisuals(val, selectedSchoolCode, 0);
                  }
                }}
                placeholder={
                  catalogView === "books"
                    ? "Buscar libros por título, autor, ISBN o inscripción..."
                    : "Buscar láminas, mapas, DVDs, fichas, autor o inscripción..."
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm"
              />
            </div>

            {catalogView === "books" && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    const next = !filterRecreational;
                    setFilterRecreational(next);
                    setPage(0);
                    refreshAll(searchQuery, selectedSchoolCode, 0, {
                      recreational: next,
                      recommended: filterRecommended,
                      availableOnly: filterAvailableOnly,
                    });
                  }}
                  className={`rounded-full border px-3 py-1 font-medium transition ${
                    filterRecreational
                      ? "border-emerald-400 bg-emerald-500/20 text-emerald-300"
                      : "border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800"
                  }`}
                >
                  📖 Lectura Recreativa
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const next = !filterRecommended;
                    setFilterRecommended(next);
                    setPage(0);
                    refreshAll(searchQuery, selectedSchoolCode, 0, {
                      recreational: filterRecreational,
                      recommended: next,
                      availableOnly: filterAvailableOnly,
                    });
                  }}
                  className={`rounded-full border px-3 py-1 font-medium transition ${
                    filterRecommended
                      ? "border-amber-400 bg-amber-500/20 text-amber-300"
                      : "border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800"
                  }`}
                >
                  ⭐ Lectura Recomendada MEP
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const next = !filterAvailableOnly;
                    setFilterAvailableOnly(next);
                    setPage(0);
                    refreshAll(searchQuery, selectedSchoolCode, 0, {
                      recreational: filterRecreational,
                      recommended: filterRecommended,
                      availableOnly: next,
                    });
                  }}
                  className={`rounded-full border px-3 py-1 font-medium transition ${
                    filterAvailableOnly
                      ? "border-sky-400 bg-sky-500/20 text-sky-300"
                      : "border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800"
                  }`}
                >
                  ✅ Solo disponibles
                </button>

                {(filterRecreational || filterRecommended || filterAvailableOnly) && (
                  <button
                    type="button"
                    onClick={() => {
                      setFilterRecreational(false);
                      setFilterRecommended(false);
                      setFilterAvailableOnly(false);
                      setPage(0);
                      refreshAll(searchQuery, selectedSchoolCode, 0, {
                        recreational: false,
                        recommended: false,
                        availableOnly: false,
                      });
                    }}
                    className="rounded-full px-2.5 py-1 text-slate-400 hover:text-white"
                  >
                    Limpiar filtros ×
                  </button>
                )}
              </div>
            )}

            {catalogView === "books" && (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  {titles.map((t) => (
                    <article
                      key={t.id}
                      className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900 p-4"
                    >
                      <div>
                        <div className="mb-1 flex items-center justify-between gap-2 text-xs text-slate-400">
                          <span>
                            {t.deweyCode || "-"} {t.cutterCode || ""}
                          </span>
                          <span>{t.isbn || "Sin ISBN"}</span>
                        </div>

                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h3 className="text-base font-semibold text-white">
                              {t.title}
                            </h3>
                            <p className="text-sm text-slate-400">
                              {t.author || "Autor no registrado"}
                              {t.publicationYear ? ` (${t.publicationYear})` : ""}
                            </p>
                          </div>

                          <BookCoverThumbnail coverUrl={t.coverUrl} title={t.title} />
                        </div>
                      </div>

                      <div className="mt-4 border-t border-slate-800 pt-3">
                        <div className="mb-2 flex flex-wrap gap-1.5">
                          {t.copies.map((c) => (
                            <span
                              key={c.id}
                              className={`rounded px-2 py-0.5 font-mono text-xs ${
                                c.status === "AVAILABLE"
                                  ? "bg-emerald-950 text-emerald-300"
                                  : "bg-amber-950 text-amber-300"
                              }`}
                            >
                              {c.inscriptionNumber} · {c.status}
                            </span>
                          ))}
                        </div>

                        {isAdmin && (
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={async () => {
                                await biblioApi.addCopy(t.id);
                                await refreshAll();
                              }}
                              className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium hover:bg-slate-700"
                            >
                              + Duplicar copia
                            </button>
                            {t.copies[0] && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    queueBookLabel(t, t.copies[0].inscriptionNumber)
                                  }
                                  className="rounded-lg bg-amber-500/15 px-3 py-1.5 text-xs font-medium text-amber-300 hover:bg-amber-500/25"
                                >
                                  Etiqueta lomo
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleMarkCopyUnavailable(
                                      t.copies[0].id,
                                      t.copies[0].inscriptionNumber,
                                      "WITHDRAWN"
                                    )
                                  }
                                  className="rounded-lg bg-rose-500/15 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/25"
                                >
                                  Marcar no disponible
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    </article>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4 text-sm text-slate-400">
                  <span>
                    {loadingTitles
                      ? "Cargando catálogo..."
                      : `Mostrando ${titles.length} de ${totalElements.toLocaleString()} títulos (página ${
                          totalPages === 0 ? 0 : page + 1
                        } de ${totalPages})`}
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={loadingTitles || page <= 0}
                      onClick={() =>
                        refreshAll(searchQuery, selectedSchoolCode, page - 1)
                      }
                      className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-40"
                    >
                      ← Anterior
                    </button>
                    <button
                      type="button"
                      disabled={loadingTitles || page + 1 >= totalPages}
                      onClick={() =>
                        refreshAll(searchQuery, selectedSchoolCode, page + 1)
                      }
                      className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-40"
                    >
                      Siguiente →
                    </button>
                  </div>
                </div>
              </>
            )}

            {catalogView === "audiovisuals" && (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  {audiovisuals.map((av) => (
                    <article
                      key={av.id}
                      className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900 p-4"
                    >
                      <div>
                        <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                          <span className="rounded bg-sky-950 px-2 py-0.5 font-semibold text-sky-300">
                            {av.itemType}
                          </span>
                          <span className="font-mono text-slate-400">
                            {av.inscriptionNumber}
                          </span>
                        </div>
                        <h3 className="mt-2 text-base font-semibold text-white">
                          {av.description || av.itemType}
                        </h3>
                        <p className="text-sm text-slate-400">
                          {[av.author, av.publisher, av.country, av.publicationYear]
                            .filter(Boolean)
                            .join(" · ") || "Sin metadatos adicionales"}
                        </p>
                      </div>
                    </article>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4 text-sm text-slate-400">
                  <span>
                    {loadingTitles
                      ? "Cargando material didáctico..."
                      : `Mostrando ${audiovisuals.length} de ${avTotalElements.toLocaleString()} recursos (página ${
                          avTotalPages === 0 ? 0 : avPage + 1
                        } de ${avTotalPages})`}
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={loadingTitles || avPage <= 0}
                      onClick={() =>
                        loadAudiovisuals(searchQuery, selectedSchoolCode, avPage - 1)
                      }
                      className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-40"
                    >
                      ← Anterior
                    </button>
                    <button
                      type="button"
                      disabled={loadingTitles || avPage + 1 >= avTotalPages}
                      onClick={() =>
                        loadAudiovisuals(searchQuery, selectedSchoolCode, avPage + 1)
                      }
                      className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-40"
                    >
                      Siguiente →
                    </button>
                  </div>
                </div>
              </>
            )}
          </main>
        </div>
      )}

      {isAdmin && tab === "circulation" && (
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
                placeholder="Cédula / ID del lector (vacío + Enter en código = Devolución)"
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
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-mono"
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
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-mono"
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
            <h2 className="mb-4 text-lg font-semibold">Préstamos Activos</h2>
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
      )}

      {isAdmin && tab === "labels" && (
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
                onClick={() => setLabelQueue([])}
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
      )}

      {canManageTeam && tab === "team" && (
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
                        {school
                          ? ` · ${school.code} — ${school.name}`
                          : u.role === "SUPER_ADMIN"
                            ? " · Todas las bibliotecas"
                            : ""}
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
      )}

      {isAdmin && tab === "patrons" && (
        <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
          <div className="space-y-4">
            <form
              onSubmit={handleCreatePatron}
              className="space-y-3 rounded-xl border border-slate-800 bg-slate-900 p-5"
            >
              <h2 className="text-lg font-semibold">Registrar Código de Lector</h2>
              <p className="text-xs text-slate-400">
                Modo <strong>Cero PII</strong>: no se guardan nombres reales, teléfonos ni correos.
                Usa el mismo código de tu Excel para cruzarlo con <code className="text-emerald-300">XLOOKUP</code>.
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
                onChange={(e) =>
                  setPatronType(
                    e.target.value as "STUDENT" | "TEACHER" | "STAFF" | "PARTNER_LIBRARY"
                  )
                }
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
                Pega un código por línea (opcionalmente <code className="text-slate-300">código, sección</code>).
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
                    loadPatrons(e.target.value);
                  }}
                  placeholder="Buscar código o sección..."
                  className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() => loadPatrons()}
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
      )}
    </div>
  );
}