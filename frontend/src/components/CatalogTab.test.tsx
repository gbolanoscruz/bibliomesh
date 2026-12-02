import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  AudiovisualResource,
  biblioApi,
  BibliographicTitle,
} from "@/lib/api";
import { CatalogTab } from "./CatalogTab";

vi.mock("@/lib/api", () => ({
  biblioApi: {
    searchTitlesPaged: vi.fn(),
    searchAudiovisualsPaged: vi.fn(),
    addCopy: vi.fn(),
    updateCopyStatus: vi.fn(),
  },
}));

const sampleBook = {
  id: 10,
  title: "Cocorí",
  author: "Joaquín Gutiérrez",
  publicationYear: "1947",
  isbn: "9789977231006",
  deweyCode: "863",
  cutterCode: "G984c",
  coverUrl: "https://example.com/cocori.jpg",
  copies: [
    {
      id: 101,
      inscriptionNumber: "B-001",
      status: "AVAILABLE",
      physicalCondition: "GOOD",
    },
  ],
} as unknown as BibliographicTitle;

const sampleAv = {
  id: 5,
  inscriptionNumber: "A-0010",
  itemType: "Lámina",
  description: "Sistema Solar",
  author: "Editorial Santillana",
  publisher: "Santillana",
  country: "Costa Rica",
  publicationYear: "2022",
} as unknown as AudiovisualResource;

describe("CatalogTab", () => {
  const onBanner = vi.fn();
  const onQueueLabel = vi.fn();
  const onStatsChanged = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    vi.mocked(biblioApi.searchTitlesPaged).mockResolvedValue({
      items: [sampleBook],
      page: 0,
      totalPages: 2,
      totalElements: 30,
    } as never);
    vi.mocked(biblioApi.searchAudiovisualsPaged).mockResolvedValue({
      items: [sampleAv],
      page: 0,
      totalPages: 2,
      totalElements: 25,
    } as never);
  });

  it("loads books, applies and clears filters, and paginates", async () => {
    render(
      <CatalogTab
        isAdmin={false}
        selectedSchoolCode="ESC-01"
        onBanner={onBanner}
        onQueueLabel={onQueueLabel}
        onStatsChanged={onStatsChanged}
      />
    );

    await waitFor(() => {
      expect(screen.getByText("Cocorí")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /lectura recreativa/i }));
    fireEvent.click(
      screen.getByRole("button", { name: /lectura recomendada mep/i })
    );
    fireEvent.click(screen.getByRole("button", { name: /solo disponibles/i }));

    await waitFor(() => {
      expect(biblioApi.searchTitlesPaged).toHaveBeenLastCalledWith(
        "",
        "ESC-01",
        0,
        24,
        {
          recreational: true,
          recommended: true,
          availableOnly: true,
        }
      );
    });

    fireEvent.click(screen.getByRole("button", { name: /limpiar filtros/i }));
    await waitFor(() => {
      expect(biblioApi.searchTitlesPaged).toHaveBeenLastCalledWith(
        "",
        "ESC-01",
        0,
        24,
        {
          recreational: false,
          recommended: false,
          availableOnly: false,
        }
      );
    });

    fireEvent.click(screen.getAllByRole("button", { name: /siguiente/i })[0]);
    await waitFor(() => {
      expect(biblioApi.searchTitlesPaged).toHaveBeenCalledWith(
        "",
        "ESC-01",
        1,
        24,
        expect.any(Object)
      );
    });
  });

  it("switches to audiovisuals, debounces search, and paginates", async () => {
    render(
      <CatalogTab
        isAdmin={true}
        selectedSchoolCode="ESC-01"
        onBanner={onBanner}
        onQueueLabel={onQueueLabel}
        onStatsChanged={onStatsChanged}
      />
    );

    await waitFor(() => {
      expect(screen.getByText("Cocorí")).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText(/buscar libros/i), {
      target: { value: "Cocorí" },
    });

    await waitFor(
      () => {
        expect(biblioApi.searchTitlesPaged).toHaveBeenCalledWith(
          "Cocorí",
          "ESC-01",
          0,
          24,
          expect.any(Object)
        );
      },
      { timeout: 1000 }
    );

    fireEvent.click(
      screen.getByRole("button", { name: /audiovisuales y material didáctico/i })
    );

    await waitFor(() => {
      expect(screen.getByText("Sistema Solar")).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText(/buscar láminas/i), {
      target: { value: "Solar" },
    });

    await waitFor(
      () => {
        expect(biblioApi.searchAudiovisualsPaged).toHaveBeenCalledWith(
          "Solar",
          "ESC-01",
          0,
          24
        );
      },
      { timeout: 1000 }
    );

    fireEvent.click(screen.getAllByRole("button", { name: /siguiente/i })[0]);
    await waitFor(() => {
      expect(biblioApi.searchAudiovisualsPaged).toHaveBeenCalledWith(
        "Solar",
        "ESC-01",
        1,
        24
      );
    });

    fireEvent.click(screen.getByRole("button", { name: /libros/i }));
    await waitFor(() => {
      expect(biblioApi.searchTitlesPaged).toHaveBeenCalled();
    });
  });

  it("handles admin copy duplication and unavailability with error reporting", async () => {
    vi.mocked(biblioApi.addCopy)
      .mockResolvedValueOnce({} as never)
      .mockRejectedValueOnce(new Error("Fallo al duplicar"));
    vi.mocked(biblioApi.updateCopyStatus)
      .mockResolvedValueOnce({} as never)
      .mockRejectedValueOnce(new Error("Fallo al actualizar"));

    render(
      <CatalogTab
        isAdmin={true}
        selectedSchoolCode="ESC-01"
        onBanner={onBanner}
        onQueueLabel={onQueueLabel}
        onStatsChanged={onStatsChanged}
      />
    );

    await waitFor(() => {
      expect(screen.getByText("Cocorí")).toBeInTheDocument();
    });

    const addCopyBtn = screen.getByRole("button", { name: /\+ duplicar copia/i });
    fireEvent.click(addCopyBtn);
    await waitFor(() => {
      expect(biblioApi.addCopy).toHaveBeenCalledWith(10);
      expect(onStatsChanged).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(addCopyBtn);
    await waitFor(() => {
      expect(onBanner).toHaveBeenCalledWith({
        type: "err",
        msg: "Fallo al duplicar",
      });
    });

    const markUnavailableBtn = screen.getByRole("button", {
      name: /marcar no disponible/i,
    });
    fireEvent.click(markUnavailableBtn);
    await waitFor(() => {
      expect(biblioApi.updateCopyStatus).toHaveBeenCalledWith(101, {
        status: "WITHDRAWN",
        unavailableReason: "WITHDRAWN",
      });
      expect(onBanner).toHaveBeenCalledWith(
        expect.objectContaining({ type: "ok" })
      );
    });

    fireEvent.click(markUnavailableBtn);
    await waitFor(() => {
      expect(onBanner).toHaveBeenCalledWith({
        type: "err",
        msg: "Fallo al actualizar",
      });
    });
  });
});