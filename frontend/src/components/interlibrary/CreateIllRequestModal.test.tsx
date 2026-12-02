import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { biblioApi, PartnerAvailabilityItem } from "@/lib/api";
import { CreateIllRequestModal } from "./CreateIllRequestModal";

vi.mock("@/lib/api", () => ({
  biblioApi: {
    createInterlibraryRequest: vi.fn(),
  },
}));

const sampleTarget = {
  lendingSchoolId: 2,
  lendingSchoolCode: "ESC-02",
  lendingSchoolName: "Escuela Norte",
  titleId: 99,
  title: "El Principito",
  author: "Antoine de Saint-Exupéry",
  isbn: "9780156012195",
  deweyCode: "843",
  publicationYear: "1943",
  availableCopies: 3,
  totalCopies: 4,
} as PartnerAvailabilityItem;

describe("CreateIllRequestModal", () => {
  const onClose = vi.fn();
  const onCreated = vi.fn().mockResolvedValue(undefined);
  const onBanner = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders nothing when target is null", () => {
    const { container } = render(
      <CreateIllRequestModal
        target={null}
        isSuperAdmin={false}
        requestingSchoolId={1}
        onClose={onClose}
        onCreated={onCreated}
        onBanner={onBanner}
      />
    );
    expect(container.firstChild).toBeNull();
  });

  it("submits request, closes modal, and refreshes list", async () => {
    vi.mocked(biblioApi.createInterlibraryRequest).mockResolvedValueOnce({
      requestCode: "ILL-2026-001",
      lendingSchoolName: "Escuela Norte",
    } as never);

    render(
      <CreateIllRequestModal
        target={sampleTarget}
        isSuperAdmin={true}
        requestingSchoolId={5}
        onClose={onClose}
        onCreated={onCreated}
        onBanner={onBanner}
      />
    );

    fireEvent.change(screen.getByPlaceholderText(/taller de lectura/i), {
      target: { value: "Para club de lectura" },
    });
    fireEvent.click(screen.getByRole("button", { name: /enviar solicitud/i }));

    await waitFor(() => {
      expect(biblioApi.createInterlibraryRequest).toHaveBeenCalledWith(
        expect.objectContaining({
          lendingSchoolId: 2,
          titleId: 99,
          notes: "Para club de lectura",
          requestingSchoolId: 5,
        })
      );
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(onCreated).toHaveBeenCalledTimes(1);
    });
  });

  it("closes on Escape and reports API errors", async () => {
    vi.mocked(biblioApi.createInterlibraryRequest).mockRejectedValueOnce(
      new Error("Sin ejemplares")
    );

    render(
      <CreateIllRequestModal
        target={sampleTarget}
        isSuperAdmin={false}
        requestingSchoolId={1}
        onClose={onClose}
        onCreated={onCreated}
        onBanner={onBanner}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /enviar solicitud/i }));
    await waitFor(() => {
      expect(onBanner).toHaveBeenCalledWith({
        type: "err",
        msg: "Sin ejemplares",
      });
    });

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});