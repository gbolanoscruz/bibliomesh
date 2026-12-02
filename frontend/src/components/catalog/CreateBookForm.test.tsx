import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { biblioApi } from "@/lib/api";
import { CreateBookForm } from "./CreateBookForm";

vi.mock("@/lib/api", () => ({
  biblioApi: {
    lookupIsbn: vi.fn(),
    createTitle: vi.fn(),
  },
}));

describe("CreateBookForm", () => {
  const onBanner = vi.fn();
  const onCreated = vi.fn().mockResolvedValue(undefined);

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("populates fields from ISBN lookup and creates a title", async () => {
    vi.mocked(biblioApi.lookupIsbn).mockResolvedValueOnce({
      found: true,
      isbn: "9780134685991",
      source: "Google Books",
      alreadyInCatalog: false,
      existingCopyCount: 0,
      title: "Effective Java",
      author: "Joshua Bloch",
      publisher: "Addison-Wesley",
      publicationYear: "2018",
      synopsis: "Java best practices",
      coverUrl: "https://example.com/java.jpg",
    } as never);

    vi.mocked(biblioApi.createTitle).mockResolvedValueOnce({
      id: 1,
      title: "Effective Java",
      copies: [{ id: 10, inscriptionNumber: "B-0001", status: "AVAILABLE" }],
    } as never);

    render(<CreateBookForm onBanner={onBanner} onCreated={onCreated} />);

    fireEvent.change(screen.getByPlaceholderText(/ISBN 10 o 13/i), {
      target: { value: "9780134685991" },
    });
    fireEvent.click(screen.getByRole("button", { name: /buscar isbn/i }));

    await waitFor(() => {
      expect(screen.getByDisplayValue("Effective Java")).toBeInTheDocument();
    });
    expect(screen.getByAltText("Vista previa de portada")).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /guardar título y ejemplar/i })
    );

    await waitFor(() => {
      expect(biblioApi.createTitle).toHaveBeenCalledTimes(1);
      expect(onCreated).toHaveBeenCalledTimes(1);
      expect(onBanner).toHaveBeenCalledWith(
        expect.objectContaining({ type: "ok" })
      );
    });
  });

  it("shows error banner when ISBN is not found or lookup fails", async () => {
    vi.mocked(biblioApi.lookupIsbn).mockResolvedValueOnce({
      found: false,
      isbn: "0000000000",
    } as never);

    render(<CreateBookForm onBanner={onBanner} onCreated={onCreated} />);

    fireEvent.change(screen.getByPlaceholderText(/ISBN 10 o 13/i), {
      target: { value: "0000000000" },
    });
    fireEvent.click(screen.getByRole("button", { name: /buscar isbn/i }));

    await waitFor(() => {
      expect(onBanner).toHaveBeenCalledWith(
        expect.objectContaining({ type: "err" })
      );
    });

    vi.mocked(biblioApi.lookupIsbn).mockRejectedValueOnce(new Error("Timeout"));
    fireEvent.click(screen.getByRole("button", { name: /buscar isbn/i }));

    await waitFor(() => {
      expect(onBanner).toHaveBeenCalledWith({
        type: "err",
        msg: "Timeout",
      });
    });
  });

  it("shows invalid cover URL fallback and handles create errors", async () => {
    vi.mocked(biblioApi.createTitle).mockRejectedValueOnce(
      new Error("Error al guardar")
    );

    render(<CreateBookForm onBanner={onBanner} onCreated={onCreated} />);

    fireEvent.change(screen.getByPlaceholderText(/título principal/i), {
      target: { value: "Libro de prueba" },
    });
    fireEvent.change(screen.getByPlaceholderText(/url de portada/i), {
      target: { value: "ftp://invalid.url/cover.jpg" },
    });

    expect(screen.getByText("URL inválida")).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /guardar título y ejemplar/i })
    );

    await waitFor(() => {
      expect(onBanner).toHaveBeenCalledWith({
        type: "err",
        msg: "Error al guardar",
      });
    });
  });
});