import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { biblioApi } from "@/lib/api";
import { SupportModal } from "./SupportModal";

vi.mock("@/lib/api", () => ({
  biblioApi: {
    createSupportIssue: vi.fn(),
  },
}));

describe("SupportModal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("submits a support issue and shows the created report", async () => {
    vi.mocked(biblioApi.createSupportIssue).mockResolvedValue({
      issueNumber: 42,
      issueUrl: "https://github.com/gbolanoscruz/bibliomesh/issues/42",
    });

    render(
      <SupportModal
        open
        onClose={vi.fn()}
        schoolCode="ESC-01"
        currentTab="Catálogo"
        userRole="LIBRARIAN"
      />
    );

    fireEvent.change(screen.getByPlaceholderText(/asunto breve/i), {
      target: { value: "Error al buscar libros" },
    });
    fireEvent.change(screen.getByPlaceholderText(/cuéntanos qué pasó/i), {
      target: { value: "La búsqueda no devuelve resultados válidos." },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Enviar reporte" })
    );

    await waitFor(() => {
      expect(biblioApi.createSupportIssue).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Error al buscar libros",
          description: "La búsqueda no devuelve resultados válidos.",
          schoolCode: "ESC-01",
          currentTab: "Catálogo",
          userRole: "LIBRARIAN",
        })
      );
      expect(screen.getByText(/tu reporte quedó registrado/i)).toBeInTheDocument();
    });
  });

  it("shows an error when submission fails", async () => {
    vi.mocked(biblioApi.createSupportIssue).mockRejectedValue(
      new Error("Servicio temporalmente fuera")
    );

    render(
      <SupportModal
        open
        onClose={vi.fn()}
        schoolCode=""
        currentTab="Equipo"
        userRole="SCHOOL_ADMIN"
      />
    );

    fireEvent.change(screen.getByPlaceholderText(/asunto breve/i), {
      target: { value: "Problema de acceso" },
    });
    fireEvent.change(screen.getByPlaceholderText(/cuéntanos qué pasó/i), {
      target: { value: "No puedo iniciar sesión con mi cuenta." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enviar reporte" }));

    await waitFor(() => {
      expect(screen.getByText("Servicio temporalmente fuera")).toBeInTheDocument();
    });
  });

  it("closes with Escape and closes with the backdrop", () => {
    const onClose = vi.fn();
    render(
      <SupportModal
        open
        onClose={onClose}
        schoolCode="ESC-01"
        currentTab="Catálogo"
        userRole="LIBRARIAN"
      />
    );

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalled();

    fireEvent.click(
      screen.getAllByRole("button", { name: "Cerrar ventana de soporte" })[0]
    );
    expect(onClose).toHaveBeenCalled();
  });
});
