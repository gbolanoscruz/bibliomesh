import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { biblioApi, PatronRecord } from "@/lib/api";
import { PatronsTab } from "./PatronsTab";

vi.mock("@/lib/api", () => ({
  biblioApi: {
    listPatrons: vi.fn(),
    upsertPatron: vi.fn(),
    deactivatePatron: vi.fn(),
  },
}));

const patron = {
  id: 1,
  identificationNumber: "EST-101",
  firstName: "Estudiante",
  firstSurname: null,
  secondSurname: null,
  fullName: "Estudiante EST-101",
  patronType: "STUDENT",
  gradeSection: "4-A",
  phone: null,
  email: null,
  observations: null,
  active: true,
} as PatronRecord;

describe("PatronsTab", () => {
  const onBanner = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("loads, creates, and deactivates patrons", async () => {
    vi.mocked(biblioApi.listPatrons).mockResolvedValue([patron]);
    vi.mocked(biblioApi.upsertPatron).mockResolvedValue(patron);
    vi.mocked(biblioApi.deactivatePatron).mockResolvedValue(undefined as never);

    render(<PatronsTab onBanner={onBanner} />);

    await waitFor(() => {
      expect(screen.getByText("EST-101")).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText(/código genérico/i), {
      target: { value: "EST-102" },
    });
    fireEvent.change(screen.getByPlaceholderText(/sección \/ nivel/i), {
      target: { value: "5-B" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Guardar Código" }));

    await waitFor(() => {
      expect(biblioApi.upsertPatron).toHaveBeenCalledWith({
        identificationNumber: "EST-102",
        firstName: "Estudiante EST-102",
        patronType: "STUDENT",
        gradeSection: "5-B",
      });
    });

    fireEvent.click(screen.getByRole("button", { name: "Desactivar" }));
    await waitFor(() => {
      expect(biblioApi.deactivatePatron).toHaveBeenCalledWith("EST-101");
    });
  });

  it("imports bulk patron lines and ignores empty lines", async () => {
    vi.mocked(biblioApi.listPatrons).mockResolvedValue([]);
    vi.mocked(biblioApi.upsertPatron).mockResolvedValue(patron);

    render(<PatronsTab onBanner={onBanner} />);

    fireEvent.change(screen.getByPlaceholderText(/EST-101, 4-A/i), {
      target: { value: "EST-201, 4-A\n\nEST-202;4-B" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Importar códigos" }));

    await waitFor(() => {
      expect(biblioApi.upsertPatron).toHaveBeenCalledTimes(2);
      expect(onBanner).toHaveBeenCalledWith({
        type: "ok",
        msg: "Se registraron 2 códigos de lector (Cero PII).",
      });
    });
  });

  it("shows loading and search states, and reports API errors", async () => {
    vi.mocked(biblioApi.listPatrons)
      .mockRejectedValueOnce(new Error("Fallo al cargar lectores"))
      .mockResolvedValueOnce([patron]);

    render(<PatronsTab onBanner={onBanner} />);

    await waitFor(() => {
      expect(onBanner).toHaveBeenCalledWith({
        type: "err",
        msg: "Fallo al cargar lectores",
      });
    });

    fireEvent.change(screen.getByPlaceholderText(/buscar código o sección/i), {
      target: { value: "EST" },
    });

    await waitFor(() => {
      expect(biblioApi.listPatrons).toHaveBeenLastCalledWith("EST");
    });

    fireEvent.click(screen.getByRole("button", { name: "Refrescar" }));
    await waitFor(() => {
      expect(biblioApi.listPatrons).toHaveBeenCalled();
    });
  });

  it("reports patron creation and deactivation failures", async () => {
    vi.mocked(biblioApi.listPatrons).mockResolvedValue([patron]);
    vi.mocked(biblioApi.upsertPatron).mockRejectedValue(
      new Error("No se pudo crear")
    );
    vi.mocked(biblioApi.deactivatePatron).mockRejectedValue(
      new Error("No se pudo desactivar")
    );

    render(<PatronsTab onBanner={onBanner} />);

    await waitFor(() => {
      expect(screen.getByText("EST-101")).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText(/código genérico/i), {
      target: { value: "DOC-04" },
    });
    fireEvent.change(screen.getByLabelText("Tipo de lector"), {
      target: { value: "TEACHER" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Guardar Código" }));

    await waitFor(() => {
      expect(onBanner).toHaveBeenCalledWith({
        type: "err",
        msg: "No se pudo crear",
      });
    });

    fireEvent.click(screen.getByRole("button", { name: "Desactivar" }));
    await waitFor(() => {
      expect(onBanner).toHaveBeenCalledWith({
        type: "err",
        msg: "No se pudo desactivar",
      });
    });
  });
});
