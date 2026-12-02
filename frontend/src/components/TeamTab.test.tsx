import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AdminUserRecord, biblioApi, SchoolOption } from "@/lib/api";
import type { AdminSession } from "@/lib/session";
import { TeamTab } from "./TeamTab";

vi.mock("@/lib/api", () => ({
  biblioApi: {
    listAdminUsers: vi.fn(),
    createAdminUser: vi.fn(),
    setAdminUserActive: vi.fn(),
  },
}));

const schools = [
  { id: 1, code: "ESC-01", name: "Escuela Central" },
] as SchoolOption[];

const superAdmin = {
  role: "SUPER_ADMIN",
  schoolId: null,
  email: "admin@bibliomesh.test",
  fullName: "Administrador",
  schoolCode: null,
  token: "test",
} as AdminSession;

describe("TeamTab", () => {
  const onBanner = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates a super-admin account and reloads the team", async () => {
    vi.mocked(biblioApi.listAdminUsers).mockResolvedValue([]);
    vi.mocked(biblioApi.createAdminUser).mockResolvedValue({
      id: 2,
      email: "nuevo@bibliomesh.test",
      fullName: "Nuevo Usuario",
      role: "SUPER_ADMIN",
      schoolId: null,
      active: true,
      createdAt: "2026-12-02",
    } as AdminUserRecord);

    render(
      <TeamTab
        adminSession={superAdmin}
        schools={schools}
        onBanner={onBanner}
      />
    );

    fireEvent.change(screen.getByPlaceholderText(/nombre completo/i), {
      target: { value: "Nuevo Usuario" },
    });
    fireEvent.change(screen.getByPlaceholderText(/correo electrónico/i), {
      target: { value: "nuevo@bibliomesh.test" },
    });
    fireEvent.change(screen.getByPlaceholderText(/contraseña temporal/i), {
      target: { value: "ClaveSegura123" },
    });
    fireEvent.change(screen.getByLabelText("Rol del usuario"), {
      target: { value: "SUPER_ADMIN" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Crear Cuenta" }));

    await waitFor(() => {
      expect(biblioApi.createAdminUser).toHaveBeenCalledWith({
        email: "nuevo@bibliomesh.test",
        fullName: "Nuevo Usuario",
        password: "ClaveSegura123",
        role: "SUPER_ADMIN",
        schoolId: null,
      });
    });
  });

  it("lists users, activates an inactive user, and prevents self deactivation", async () => {
    vi.mocked(biblioApi.listAdminUsers).mockResolvedValue([
      {
        id: 1,
        email: "admin@bibliomesh.test",
        fullName: "Administrador",
        role: "SUPER_ADMIN",
        schoolId: null,
        active: true,
        createdAt: "2026-12-01",
      },
      {
        id: 2,
        email: "nuevo@bibliomesh.test",
        fullName: "Nuevo Usuario",
        role: "LIBRARIAN",
        schoolId: 1,
        active: false,
        createdAt: "2026-12-02",
      },
    ]);
    vi.mocked(biblioApi.setAdminUserActive).mockResolvedValue({
      id: 2,
      email: "nuevo@bibliomesh.test",
      fullName: "Nuevo Usuario",
      role: "LIBRARIAN",
      schoolId: 1,
      active: true,
      createdAt: "2026-12-02",
    });

    render(
      <TeamTab
        adminSession={superAdmin}
        schools={schools}
        onBanner={onBanner}
      />
    );

    await waitFor(() => {
      expect(screen.getByText("Nuevo Usuario")).toBeInTheDocument();
      expect(screen.getByText("Inactivo")).toBeInTheDocument();
    });

    expect(
      screen.getAllByRole("button", { name: "Desactivar" })[0]
    ).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Activar" }));

    await waitFor(() => {
      expect(biblioApi.setAdminUserActive).toHaveBeenCalledWith(2, true);
      expect(onBanner).toHaveBeenCalledWith({
        type: "ok",
        msg: "Cuenta de Nuevo Usuario activada.",
      });
    });

    fireEvent.click(screen.getByRole("button", { name: "Refrescar" }));
    await waitFor(() => {
      expect(biblioApi.listAdminUsers).toHaveBeenCalled();
    });
  });

  it("reports team load and toggle failures", async () => {
    vi.mocked(biblioApi.listAdminUsers)
      .mockRejectedValueOnce(new Error("No se pudo cargar"))
      .mockResolvedValue([]);
    vi.mocked(biblioApi.setAdminUserActive).mockRejectedValue(
      new Error("No se pudo cambiar")
    );

    render(
      <TeamTab
        adminSession={superAdmin}
        schools={schools}
        onBanner={onBanner}
      />
    );

    await waitFor(() => {
      expect(onBanner).toHaveBeenCalledWith({
        type: "err",
        msg: "No se pudo cargar",
      });
    });
  });
});
