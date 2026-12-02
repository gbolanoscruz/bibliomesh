import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { biblioApi } from "@/lib/api";
import { EditAudiovisualModal } from "./EditAudiovisualModal";
import { EditCopyModal } from "./EditCopyModal";
import { EditTitleModal } from "./EditTitleModal";

vi.mock("@/lib/api", () => ({
  biblioApi: {
    updateAudiovisual: vi.fn(),
    updateCopyStatus: vi.fn(),
    updateTitle: vi.fn(),
    lookupIsbn: vi.fn(),
  },
}));

describe("edit modals", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("updates an audiovisual resource and handles close/Escape", async () => {
    const onClose = vi.fn();
    const onSaved = vi.fn();
    const item = {
      id: 5,
      inscriptionNumber: "A-001",
      itemType: "Lámina",
      description: "Sistema Solar",
      author: "Editorial",
      publisher: "Santillana",
      country: "Costa Rica",
      publicationYear: "2026",
    };
    vi.mocked(biblioApi.updateAudiovisual).mockResolvedValue(item);

    render(
      <EditAudiovisualModal item={item} onClose={onClose} onSaved={onSaved} />
    );

    fireEvent.change(
      screen.getByPlaceholderText("Descripción o título del material"),
      { target: { value: "Sistema actualizado" } }
    );
    fireEvent.change(screen.getByPlaceholderText("Autor / Creador"), {
      target: { value: "Nuevo autor" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Guardar cambios" })
    );

    await waitFor(() => {
      expect(biblioApi.updateAudiovisual).toHaveBeenCalledWith(
        5,
        expect.objectContaining({
          inscriptionNumber: "A-001",
          itemType: "Lámina",
          description: "Sistema actualizado",
          author: "Nuevo autor",
        })
      );
      expect(onSaved).toHaveBeenCalledWith(item);
      expect(onClose).toHaveBeenCalled();
    });

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalled();
  });

  it("shows audiovisual save errors", async () => {
    vi.mocked(biblioApi.updateAudiovisual).mockRejectedValue(
      new Error("No se pudo guardar")
    );
    const item = {
      id: 5,
      inscriptionNumber: "A-001",
      itemType: "Lámina",
      description: null,
      author: null,
      publisher: null,
      country: null,
      publicationYear: null,
    };

    render(
      <EditAudiovisualModal
        item={item}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Guardar cambios" })
    );

    await waitFor(() => {
      expect(screen.getByText("No se pudo guardar")).toBeInTheDocument();
    });
  });

  it("updates a damaged copy with unavailable details", async () => {
    const onSaved = vi.fn();
    const copy = {
      id: 12,
      inscriptionNumber: "B-012",
      status: "AVAILABLE",
      physicalCondition: "GOOD" as const,
      inLibrary: true,
    };
    vi.mocked(biblioApi.updateCopyStatus).mockResolvedValue(copy);

    render(
      <EditCopyModal
        bookTitle="Cocorí"
        copy={copy}
        onClose={vi.fn()}
        onSaved={onSaved}
      />
    );

    fireEvent.change(
      screen.getByLabelText("Disponibilidad"),
      { target: { value: "DAMAGED" } }
    );
    fireEvent.change(
      screen.getByPlaceholderText(/Motivo/i),
      { target: { value: "Portada rota" } }
    );
    fireEvent.change(
      screen.getByPlaceholderText(/Notas adicionales/i),
      { target: { value: "Pendiente de reparación" } }
    );
    fireEvent.click(
      screen.getByRole("checkbox")
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Guardar estado" })
    );

    await waitFor(() => {
      expect(biblioApi.updateCopyStatus).toHaveBeenCalledWith(
        12,
        expect.objectContaining({
          status: "DAMAGED",
          unavailableReason: "Portada rota",
          unavailableNotes: "Pendiente de reparación",
          inLibrary: false,
        })
      );
      expect(onSaved).toHaveBeenCalled();
    });
  });

  it("shows copy update errors", async () => {
    vi.mocked(biblioApi.updateCopyStatus).mockRejectedValue(
      new Error("No se pudo actualizar")
    );
    const copy = {
      id: 12,
      inscriptionNumber: "B-012",
      status: "LOANED",
      physicalCondition: "FAIR" as const,
      inLibrary: false,
    };

    render(
      <EditCopyModal
        bookTitle="Cocorí"
        copy={copy}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Guardar estado" })
    );

    await waitFor(() => {
      expect(screen.getByText("No se pudo actualizar")).toBeInTheDocument();
    });
  });

  it("looks up ISBN metadata and saves title changes", async () => {
    const onSaved = vi.fn();
    const onClose = vi.fn();
    const book = {
      id: 10,
      isbn: "978123",
      title: "Cocorí",
      subtitle: null,
      author: "Joaquín",
      publisher: "Editorial",
      publicationYear: "1947",
      deweyCode: "863",
      cutterCode: "G984c",
      descriptors: [],
      synopsis: "Sinopsis",
      coverUrl: "https://example.com/cocori.jpg",
      copies: [],
    };
    vi.mocked(biblioApi.lookupIsbn).mockResolvedValue({
      isbn: "978123",
      found: true,
      source: "test",
      alreadyInCatalog: false,
      existingTitleId: null,
      existingCopyCount: 0,
      title: "Cocorí actualizada",
      subtitle: null,
      author: "Autor nuevo",
      publisher: "Editorial nueva",
      publicationYear: "1948",
      descriptors: [],
      synopsis: "Nueva sinopsis",
      coverUrl: "https://example.com/nueva.jpg",
    });
    vi.mocked(biblioApi.updateTitle).mockResolvedValue(book);

    render(
      <EditTitleModal book={book} onClose={onClose} onSaved={onSaved} />
    );
    fireEvent.click(screen.getByRole("button", { name: "Buscar ISBN" }));

    await waitFor(() => {
      expect(screen.getByDisplayValue("Cocorí actualizada")).toBeInTheDocument();
    });

    fireEvent.change(
      screen.getByPlaceholderText("URL de portada"),
      { target: { value: "javascript:alert(1)" } }
    );
    expect(screen.getByText(/URL inválida/)).toBeInTheDocument();

    fireEvent.change(
      screen.getByPlaceholderText("Título principal (*)"),
      { target: { value: "Cocorí editado" } }
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Guardar cambios" })
    );

    await waitFor(() => {
      expect(biblioApi.updateTitle).toHaveBeenCalledWith(
        10,
        expect.objectContaining({ title: "Cocorí editado" })
      );
      expect(onSaved).toHaveBeenCalled();
      expect(onClose).toHaveBeenCalled();
    });
  });

  it("reports ISBN lookup and title save failures", async () => {
    vi.mocked(biblioApi.lookupIsbn).mockResolvedValue({
      isbn: "000",
      found: false,
      source: "test",
      alreadyInCatalog: false,
      existingTitleId: null,
      existingCopyCount: 0,
      title: null,
      subtitle: null,
      author: null,
      publisher: null,
      publicationYear: null,
      descriptors: [],
      synopsis: null,
      coverUrl: null,
    });
    vi.mocked(biblioApi.updateTitle).mockRejectedValue(
      new Error("No se pudo actualizar")
    );
    const book = {
      id: 10,
      isbn: "000",
      title: "Sin coincidencia",
      subtitle: null,
      author: null,
      publisher: null,
      publicationYear: null,
      deweyCode: null,
      cutterCode: null,
      descriptors: [],
      synopsis: null,
      coverUrl: null,
      copies: [],
    };

    render(
      <EditTitleModal book={book} onClose={vi.fn()} onSaved={vi.fn()} />
    );
    fireEvent.click(screen.getByRole("button", { name: "Buscar ISBN" }));
    await waitFor(() => {
      expect(screen.getByText(/No se encontraron metadatos/)).toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole("button", { name: "Guardar cambios" })
    );
    await waitFor(() => {
      expect(screen.getByText("No se pudo actualizar")).toBeInTheDocument();
    });
  });
});
