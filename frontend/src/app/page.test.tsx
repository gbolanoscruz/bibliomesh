import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import HomePage from "./page";
import { biblioApi } from "@/lib/api";

const mockSession = vi.hoisted(() => ({
  loadAdminSession: vi.fn(),
  saveAdminSession: vi.fn(),
  getSavedSchoolCode: vi.fn(),
  saveSchoolCodeCookie: vi.fn(),
  getSavedTheme: vi.fn(),
  saveThemeCookie: vi.fn(),
}));

vi.mock("@/lib/session", () => ({
  loadAdminSession: mockSession.loadAdminSession,
  saveAdminSession: mockSession.saveAdminSession,
  getSavedSchoolCode: mockSession.getSavedSchoolCode,
  saveSchoolCodeCookie: mockSession.saveSchoolCodeCookie,
  getSavedTheme: mockSession.getSavedTheme,
  saveThemeCookie: mockSession.saveThemeCookie,
}));

vi.mock("@/lib/api", () => ({
  biblioApi: {
    getStats: vi.fn(),
    listPublicSchools: vi.fn(),
    loginAdmin: vi.fn(),
  },
}));

vi.mock("@/components/CatalogTab", () => ({
  CatalogTab: () => <div>Catálogo activo</div>,
}));
vi.mock("@/components/CirculationTab", () => ({
  CirculationTab: () => <div>Circulación activa</div>,
}));
vi.mock("@/components/LabelsTab", () => ({
  LabelsTab: () => <div>Etiquetas activas</div>,
}));
vi.mock("@/components/PatronsTab", () => ({
  PatronsTab: () => <div>Lectores activos</div>,
}));
vi.mock("@/components/TeamTab", () => ({
  TeamTab: () => <div>Equipo activo</div>,
}));
vi.mock("@/components/SupportModal", () => ({
  SupportModal: ({ open }: { open: boolean }) =>
    open ? <div>Modal de soporte activo</div> : null,
}));
vi.mock("@/components/ReportsTab", () => ({
  ReportsTab: () => <div>Informes activos</div>,
}));
vi.mock("@/components/InterlibraryTab", () => ({
  InterlibraryTab: () => <div>Interbibliotecario activo</div>,
}));

describe("HomePage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSession.loadAdminSession.mockReturnValue(null);
    mockSession.getSavedSchoolCode.mockReturnValue("ESC-01");
    mockSession.getSavedTheme.mockReturnValue("dark");
    vi.mocked(biblioApi.getStats).mockResolvedValue({
      totalBookCopies: 10,
      totalTechResources: 2,
      activePatrons: 5,
      activeLoans: 3,
      returnedLoans: 7,
      roomConsultations: 4,
    });
    vi.mocked(biblioApi.listPublicSchools).mockResolvedValue([
      { id: 1, code: "ESC-01", name: "Escuela Central" },
    ]);
  });

  it("loads public mode, changes filters and theme, and opens support", async () => {
    render(<HomePage />);

    await waitFor(() => {
      expect(biblioApi.listPublicSchools).toHaveBeenCalled();
      expect(biblioApi.getStats).toHaveBeenCalled();
      expect(screen.getByText("Catálogo activo")).toBeInTheDocument();
    });

    fireEvent.change(
      screen.getByLabelText("Seleccionar biblioteca o escuela"),
      { target: { value: "ESC-01" } }
    );
    await waitFor(() => {
      expect(mockSession.saveSchoolCodeCookie).toHaveBeenCalledWith("ESC-01");
    });

    fireEvent.change(
      screen.getByLabelText("Seleccionar tema visual"),
      { target: { value: "blue" } }
    );
    expect(mockSession.saveThemeCookie).toHaveBeenCalledWith("blue");

    fireEvent.click(
      screen.getByRole("button", { name: /Soporte \/ Reportar fallo/i })
    );
    expect(screen.getByText("Modal de soporte activo")).toBeInTheDocument();
  });

  it("opens login, authenticates, navigates tabs, and logs out", async () => {
    vi.mocked(biblioApi.loginAdmin).mockResolvedValue({
      token: "token",
      email: "admin@example.test",
      fullName: "Administrador",
      role: "SUPER_ADMIN",
      schoolId: null,
      schoolCode: null,
    });

    render(<HomePage />);

    fireEvent.click(screen.getByRole("button", { name: "Admin Login" }));
    fireEvent.change(
      screen.getByPlaceholderText("Correo de administrador"),
      { target: { value: "admin@example.test" } }
    );
    fireEvent.change(
      screen.getByPlaceholderText("Contraseña"),
      { target: { value: "secreto123" } }
    );
    fireEvent.click(screen.getByRole("button", { name: "Ingresar" }));

    await waitFor(() => {
      expect(mockSession.saveAdminSession).toHaveBeenCalled();
      expect(
        screen.getAllByText(/Administrador \(SUPER_ADMIN/)
          .length
      ).toBeGreaterThan(0);
    });

    fireEvent.click(
      screen.getByRole("button", { name: "Circulación y Sala" })
    );
    expect(screen.getByText("Circulación activa")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Lectores" }));
    expect(
      screen.getAllByText("Lectores activos").length
    ).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("button", { name: /Etiquetas/ }));
    expect(screen.getByText("Etiquetas activas")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Informes" }));
    expect(screen.getByText("Informes activos")).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Intercambio de materiales" })
    );
    expect(screen.getByText("Interbibliotecario activo")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Equipo" }));
    expect(screen.getByText("Equipo activo")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Cerrar sesión" }));
    expect(
      screen.getAllByText(/Modo lector libre/).length
    ).toBeGreaterThan(0);
  });

  it("reports login failures", async () => {
    vi.mocked(biblioApi.loginAdmin).mockRejectedValue(
      new Error("Credenciales inválidas")
    );
    render(<HomePage />);

    fireEvent.click(screen.getByRole("button", { name: "Admin Login" }));
    fireEvent.change(
      screen.getByPlaceholderText("Correo de administrador"),
      { target: { value: "admin@example.test" } }
    );
    fireEvent.change(
      screen.getByPlaceholderText("Contraseña"),
      { target: { value: "incorrecta" } }
    );
    fireEvent.click(screen.getByRole("button", { name: "Ingresar" }));

    await waitFor(() => {
      expect(screen.getByText("Credenciales inválidas")).toBeInTheDocument();
    });
  });
});
