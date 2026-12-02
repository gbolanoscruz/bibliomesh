import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { biblioApi } from "@/lib/api";
import { CirculationTab } from "./CirculationTab";

vi.mock("@/lib/api", () => ({
  biblioApi: {
    listActiveLoans: vi.fn(),
    listRoomConsultations: vi.fn(),
    checkout: vi.fn(),
    returnItem: vi.fn(),
    registerRoomConsultation: vi.fn(),
    deleteRoomConsultation: vi.fn(),
  },
}));

describe("CirculationTab", () => {
  const onBanner = vi.fn();
  const onStatsChanged = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("loads and returns loans, and registers room consultations", async () => {
    vi.mocked(biblioApi.listActiveLoans)
      .mockResolvedValueOnce([
        {
          id: 1,
          loanCode: "PR-001",
          itemType: "BOOK",
          itemCode: "B-001",
          itemTitle: "Cocorí",
          patronIdentification: "EST-101",
          patronName: "Estudiante 101",
          loanedAt: "2026-12-01",
          dueDate: "2026-12-20",
          returnedAt: null,
          status: "ACTIVE",
        },
      ])
      .mockResolvedValue([]);
    vi.mocked(biblioApi.listRoomConsultations).mockResolvedValue([
      {
        id: 2,
        movementCode: "MV-2",
        inscriptionNumber: "B-001",
        title: "Cocorí",
        consultedAt: "2026-12-02T12:00:00",
      },
    ]);
    vi.mocked(biblioApi.checkout).mockResolvedValue({
      loanCode: "PR-002",
      itemCode: "B-002",
      itemTitle: "La Nube",
      patronName: "Estudiante 102",
    } as never);
    vi.mocked(biblioApi.returnItem).mockResolvedValue({
      itemCode: "B-001",
      itemTitle: "Cocorí",
    } as never);
    vi.mocked(biblioApi.registerRoomConsultation).mockResolvedValue({} as never);
    vi.mocked(biblioApi.deleteRoomConsultation).mockResolvedValue(undefined as never);

    render(
      <CirculationTab
        onBanner={onBanner}
        onStatsChanged={onStatsChanged}
      />
    );

    await waitFor(() => {
      expect(screen.getByText(/B-001 · Cocorí/)).toBeInTheDocument();
      expect(screen.getByText("Cocorí")).toBeInTheDocument();
    });

    fireEvent.change(
      screen.getByPlaceholderText(/Código de lector/i),
      { target: { value: "EST-102" } }
    );
    fireEvent.change(
      screen.getByPlaceholderText(/Código de inscripción/i),
      { target: { value: "B-002" } }
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Registrar Préstamo" })
    );
    await waitFor(() => {
      expect(biblioApi.checkout).toHaveBeenCalledWith({
        patronIdentification: "EST-102",
        itemCode: "B-002",
        dueDate: undefined,
      });
    });

    fireEvent.change(
      screen.getByPlaceholderText(/Código de inscripción/i),
      { target: { value: "B-002" } }
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Registrar Devolución" })
    );
    await waitFor(() => {
      expect(biblioApi.returnItem).toHaveBeenCalledWith("B-002");
    });

    fireEvent.change(
      screen.getByPlaceholderText(/Escanear inscripción/i),
      { target: { value: "b-003" } }
    );
    fireEvent.click(screen.getByRole("button", { name: "Registrar" }));
    await waitFor(() => {
      expect(biblioApi.registerRoomConsultation).toHaveBeenCalledWith("b-003");
    });

    fireEvent.click(
      screen.getByRole("button", { name: "Deshacer" })
    );
    await waitFor(() => {
      expect(biblioApi.deleteRoomConsultation).toHaveBeenCalledWith(2);
      expect(onStatsChanged).toHaveBeenCalled();
    });
  });

  it("reports checkout, return, and consultation errors", async () => {
    vi.mocked(biblioApi.listActiveLoans).mockResolvedValue([]);
    vi.mocked(biblioApi.listRoomConsultations).mockResolvedValue([]);
    vi.mocked(biblioApi.checkout).mockRejectedValue(
      new Error("Error prestando")
    );
    vi.mocked(biblioApi.returnItem).mockRejectedValue(
      new Error("Error devolviendo")
    );
    vi.mocked(biblioApi.registerRoomConsultation).mockRejectedValue(
      new Error("Error registrando")
    );
    vi.mocked(biblioApi.deleteRoomConsultation).mockRejectedValue(
      new Error("Error eliminando")
    );

    render(
      <CirculationTab
        onBanner={onBanner}
        onStatsChanged={onStatsChanged}
      />
    );

    fireEvent.change(
      screen.getByPlaceholderText(/Código de lector/i),
      { target: { value: "EST-1" } }
    );
    fireEvent.change(
      screen.getByPlaceholderText(/Código de inscripción/i),
      { target: { value: "B-1" } }
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Registrar Préstamo" })
    );
    await waitFor(() =>
      expect(onBanner).toHaveBeenCalledWith({
        type: "err",
        msg: "Error prestando",
      })
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Registrar Devolución" })
    );
    await waitFor(() =>
      expect(onBanner).toHaveBeenCalledWith({
        type: "err",
        msg: "Error devolviendo",
      })
    );

    fireEvent.change(
      screen.getByPlaceholderText(/Escanear inscripción/i),
      { target: { value: "B-2" } }
    );
    fireEvent.click(screen.getByRole("button", { name: "Registrar" }));
    await waitFor(() =>
      expect(onBanner).toHaveBeenCalledWith({
        type: "err",
        msg: "Error registrando",
      })
    );
  });
});
