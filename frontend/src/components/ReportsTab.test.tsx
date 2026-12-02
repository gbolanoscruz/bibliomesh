import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { biblioApi, ReportsOverview } from "@/lib/api";
import { ReportsTab } from "./ReportsTab";

vi.mock("@/lib/api", () => ({
  biblioApi: {
    getReportsOverview: vi.fn(),
  },
}));

const report: ReportsOverview = {
  period: "MONTH",
  totalLoansInPeriod: 7,
  overdueCount: 1,
  loansByPeriod: [
    { label: "Oct 2026", loanCount: 3 },
    { label: "Nov 2026", loanCount: 4 },
  ],
  topBooks: [
    {
      titleId: 10,
      title: "Cocorí",
      loanCount: 4,
      consultationCount: 2,
      totalRequests: 6,
    },
  ],
  topPatrons: [
    {
      patronId: 20,
      identificationNumber: "EST-101",
      fullName: "Estudiante 101",
      gradeSection: "4-A",
      patronType: "STUDENT",
      loanCount: 5,
    },
  ],
  overdueLoans: [
    {
      loanId: 30,
      loanCode: "PR-030",
      itemCode: "B-001",
      itemTitle: "Cocorí",
      patronName: "Estudiante 101",
      patronIdentification: "EST-101",
      gradeSection: "4-A",
      phone: "5555-5555",
      email: "estudiante@example.test",
      dueDate: "2026-11-30",
      daysOverdue: 2,
    },
  ],
};

describe("ReportsTab", () => {
  const onBanner = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("loads reports, switches periods, and copies an overdue notice", async () => {
    vi.mocked(biblioApi.getReportsOverview).mockResolvedValue(report);
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    render(
      <ReportsTab selectedSchoolCode="ESC-01" onBanner={onBanner} />
    );

    await waitFor(() => {
      expect(screen.getAllByText("Cocorí").length).toBeGreaterThan(0);
      expect(screen.getAllByText("Estudiante 101").length).toBeGreaterThan(0);
    });

    fireEvent.click(screen.getByRole("button", { name: "Semana" }));
    await waitFor(() => {
      expect(biblioApi.getReportsOverview).toHaveBeenCalledWith(
        "WEEK",
        "ESC-01"
      );
    });

    fireEvent.click(screen.getByRole("button", { name: /Copiar aviso/ }));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(
        expect.stringContaining('material "Cocorí"')
      );
      expect(onBanner).toHaveBeenCalledWith({
        type: "ok",
        msg: expect.stringContaining("Estudiante 101"),
      });
    });
  });

  it("exports overdue loans as CSV", async () => {
    vi.mocked(biblioApi.getReportsOverview).mockResolvedValue(report);
    const createObjectURL = vi.fn(() => "blob:test");
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      value: createObjectURL,
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      configurable: true,
      value: revokeObjectURL,
    });

    render(
      <ReportsTab selectedSchoolCode="ESC-01" onBanner={onBanner} />
    );

    await waitFor(() => {
      expect(screen.getByText("#B-001")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Exportar CSV/ })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: /Exportar CSV/ }));

    expect(createObjectURL).toHaveBeenCalled();
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:test");
  });

  it("handles report loading errors and the no-overdue state", async () => {
    vi.mocked(biblioApi.getReportsOverview)
      .mockRejectedValueOnce(new Error("Fallo cargando reportes"))
      .mockResolvedValueOnce({
        ...report,
        overdueCount: 0,
        overdueLoans: [],
        topBooks: [],
        topPatrons: [],
        loansByPeriod: [],
      });

    render(
      <ReportsTab selectedSchoolCode="" onBanner={onBanner} />
    );

    await waitFor(() => {
      expect(onBanner).toHaveBeenCalledWith({
        type: "err",
        msg: "Fallo cargando reportes",
      });
    });

    fireEvent.click(screen.getByRole("button", { name: "Refrescar" }));
    await waitFor(() => {
      expect(screen.getByText(/No hay préstamos vencidos/i)).toBeInTheDocument();
    });
  });
});
