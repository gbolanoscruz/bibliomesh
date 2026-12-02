import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { biblioApi, IllLoanRecord, SchoolOption } from "@/lib/api";
import type { AdminSession } from "@/lib/session";
import { InterlibraryTab } from "./InterlibraryTab";

vi.mock("@/lib/api", () => ({
  biblioApi: {
    listInterlibraryLoans: vi.fn(),
    searchInterlibraryAvailability: vi.fn(),
    createInterlibraryRequest: vi.fn(),
    approveInterlibraryLoan: vi.fn(),
  },
}));

const schools = [
  { id: 1, code: "ESC-01", name: "Escuela Central" },
  { id: 2, code: "ESC-02", name: "Escuela Norte" },
] as unknown as SchoolOption[];

const sampleLoan = {
  id: 10,
  requestCode: "ILL-2026-010",
  status: "REQUESTED",
  title: "Pedro Páramo",
  author: "Juan Rulfo",
  lendingSchoolId: 1,
  lendingSchoolCode: "ESC-01",
  lendingSchoolName: "Escuela Central",
  requestingSchoolId: 2,
  requestingSchoolCode: "ESC-02",
  requestingSchoolName: "Escuela Norte",
  dueDate: "2026-12-25",
} as unknown as IllLoanRecord;

describe("InterlibraryTab", () => {
  const onBanner = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("loads loans, switches direction, and opens action modal", async () => {
    vi.mocked(biblioApi.listInterlibraryLoans).mockResolvedValue([sampleLoan]);

    render(
      <InterlibraryTab
        adminSession={
          { role: "SUPER_ADMIN", schoolId: null } as unknown as AdminSession
        }
        schools={schools}
        selectedSchoolCode="ESC-02"
        onBanner={onBanner}
      />
    );

    await waitFor(() => {
      expect(screen.getByText("Pedro Páramo")).toBeInTheDocument();
    });
    expect(biblioApi.listInterlibraryLoans).toHaveBeenCalledWith("ALL");

    fireEvent.click(screen.getByRole("button", { name: /^aprobar$/i }));
    expect(screen.getByText("Aprobar solicitud")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /enviadas \(pido\)/i }));
    await waitFor(() => {
      expect(biblioApi.listInterlibraryLoans).toHaveBeenCalledWith("OUTGOING");
    });
  });

  it("reports error banner when loading loans fails", async () => {
    vi.mocked(biblioApi.listInterlibraryLoans).mockRejectedValueOnce(
      new Error("Error cargando bandeja")
    );

    render(
      <InterlibraryTab
        adminSession={
          { role: "LIBRARIAN", schoolId: 1 } as unknown as AdminSession
        }
        schools={schools}
        selectedSchoolCode="ESC-01"
        onBanner={onBanner}
      />
    );

    await waitFor(() => {
      expect(onBanner).toHaveBeenCalledWith({
        type: "err",
        msg: "Error cargando bandeja",
      });
    });
  });
});