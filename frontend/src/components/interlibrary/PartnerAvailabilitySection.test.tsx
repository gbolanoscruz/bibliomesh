import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  biblioApi,
  PartnerAvailabilityItem,
  SchoolOption,
} from "@/lib/api";
import { PartnerAvailabilitySection } from "./PartnerAvailabilitySection";

vi.mock("@/lib/api", () => ({
  biblioApi: {
    searchInterlibraryAvailability: vi.fn(),
  },
}));

const schools = [
  { id: 1, code: "ESC-01", name: "Escuela Central" },
  { id: 2, code: "ESC-02", name: "Escuela Norte" },
] as unknown as SchoolOption[];

const availabilityItem = {
  lendingSchoolId: 2,
  lendingSchoolCode: "ESC-02",
  lendingSchoolName: "Escuela Norte",
  titleId: 50,
  title: "Rayuela",
  author: "Julio Cortázar",
  publicationYear: "1963",
  isbn: "9788437604572",
  deweyCode: "863",
  availableCopies: 2,
  totalCopies: 3,
} as unknown as PartnerAvailabilityItem;

describe("PartnerAvailabilitySection", () => {
  const onSuperAdminSchoolIdChange = vi.fn();
  const onRequestLoan = vi.fn();
  const onBanner = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("validates minimum query length before searching", () => {
    render(
      <PartnerAvailabilitySection
        isSuperAdmin={false}
        schools={schools}
        superAdminSchoolId=""
        effectiveRequestingSchoolId={1}
        onSuperAdminSchoolIdChange={onSuperAdminSchoolIdChange}
        onRequestLoan={onRequestLoan}
        onBanner={onBanner}
      />
    );

    fireEvent.change(screen.getByPlaceholderText(/buscar título/i), {
      target: { value: "a" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /buscar disponibilidad/i })
    );

    expect(biblioApi.searchInterlibraryAvailability).not.toHaveBeenCalled();
    expect(onBanner).toHaveBeenCalledWith(
      expect.objectContaining({ type: "err" })
    );
  });

  it("allows super admin school selection, renders results, and requests loan", async () => {
    vi.mocked(biblioApi.searchInterlibraryAvailability).mockResolvedValueOnce([
      availabilityItem,
    ]);

    render(
      <PartnerAvailabilitySection
        isSuperAdmin={true}
        schools={schools}
        superAdminSchoolId="1"
        effectiveRequestingSchoolId={1}
        onSuperAdminSchoolIdChange={onSuperAdminSchoolIdChange}
        onRequestLoan={onRequestLoan}
        onBanner={onBanner}
      />
    );

    fireEvent.change(screen.getByRole("combobox"), { target: { value: "2" } });
    expect(onSuperAdminSchoolIdChange).toHaveBeenCalledWith("2");

    fireEvent.change(screen.getByPlaceholderText(/buscar título/i), {
      target: { value: "Rayuela" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /buscar disponibilidad/i })
    );

    await waitFor(() => {
      expect(screen.getByText("Rayuela")).toBeInTheDocument();
    });
    expect(biblioApi.searchInterlibraryAvailability).toHaveBeenCalledWith(
      "Rayuela",
      1
    );

    fireEvent.click(
      screen.getByRole("button", { name: /solicitar préstamo/i })
    );
    expect(onRequestLoan).toHaveBeenCalledWith(availabilityItem);
  });

  it("shows empty state and handles search errors", async () => {
    vi.mocked(biblioApi.searchInterlibraryAvailability)
      .mockResolvedValueOnce([])
      .mockRejectedValueOnce(new Error("Fallo de red"));

    render(
      <PartnerAvailabilitySection
        isSuperAdmin={false}
        schools={schools}
        superAdminSchoolId=""
        effectiveRequestingSchoolId={1}
        onSuperAdminSchoolIdChange={onSuperAdminSchoolIdChange}
        onRequestLoan={onRequestLoan}
        onBanner={onBanner}
      />
    );

    fireEvent.change(screen.getByPlaceholderText(/buscar título/i), {
      target: { value: "Inexistente" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /buscar disponibilidad/i })
    );

    await waitFor(() => {
      expect(
        screen.getByText(/no se encontraron ejemplares disponibles/i)
      ).toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole("button", { name: /buscar disponibilidad/i })
    );

    await waitFor(() => {
      expect(onBanner).toHaveBeenCalledWith({
        type: "err",
        msg: "Fallo de red",
      });
    });
  });
});