import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { BibliographicTitle } from "@/lib/api";
import { BooksGrid } from "./BooksGrid";

const sampleTitles = [
  {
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
      {
        id: 102,
        inscriptionNumber: "B-002",
        status: "LOANED",
        physicalCondition: "FAIR",
      },
    ],
  },
] as unknown as BibliographicTitle[];

describe("BooksGrid", () => {
  it("renders admin controls and triggers all callbacks", () => {
    const onPageChange = vi.fn();
    const onPreviewBook = vi.fn();
    const onEditBook = vi.fn();
    const onEditCopy = vi.fn();
    const onAddCopy = vi.fn();
    const onQueueLabel = vi.fn();
    const onMarkCopyUnavailable = vi.fn();

    render(
      <BooksGrid
        titles={sampleTitles}
        searchQuery="Cocorí"
        isAdmin={true}
        loading={false}
        page={1}
        totalPages={3}
        totalElements={50}
        onPageChange={onPageChange}
        onPreviewBook={onPreviewBook}
        onEditBook={onEditBook}
        onEditCopy={onEditCopy}
        onAddCopy={onAddCopy}
        onQueueLabel={onQueueLabel}
        onMarkCopyUnavailable={onMarkCopyUnavailable}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /portada de cocorí/i }));
    expect(onPreviewBook).toHaveBeenCalledWith(sampleTitles[0]);

    fireEvent.click(screen.getByRole("button", { name: /B-001/i }));
    expect(onEditCopy).toHaveBeenCalledWith(
      expect.objectContaining({ titleId: 10, bookTitle: "Cocorí" })
    );

    fireEvent.click(screen.getByRole("button", { name: /editar/i }));
    expect(onEditBook).toHaveBeenCalledWith(sampleTitles[0]);

    fireEvent.click(screen.getByRole("button", { name: /\+ duplicar copia/i }));
    expect(onAddCopy).toHaveBeenCalledWith(10);

    fireEvent.click(screen.getByRole("button", { name: /etiqueta lomo/i }));
    expect(onQueueLabel).toHaveBeenCalledWith({
      inscription: "B-001",
      title: "Cocorí",
      dewey: "863",
      cutter: "G984c",
    });

    fireEvent.click(
      screen.getByRole("button", { name: /marcar no disponible/i })
    );
    expect(onMarkCopyUnavailable).toHaveBeenCalledWith(
      101,
      "B-001",
      "WITHDRAWN"
    );

    fireEvent.click(screen.getAllByRole("button", { name: /anterior/i })[0]);
    fireEvent.click(screen.getAllByRole("button", { name: /siguiente/i })[0]);
    expect(onPageChange).toHaveBeenCalledWith(0);
    expect(onPageChange).toHaveBeenCalledWith(2);
  });

  it("hides admin actions for non-admin users", () => {
    render(
      <BooksGrid
        titles={sampleTitles}
        searchQuery=""
        isAdmin={false}
        loading={false}
        page={0}
        totalPages={1}
        totalElements={1}
        onPageChange={vi.fn()}
        onPreviewBook={vi.fn()}
        onEditBook={vi.fn()}
        onEditCopy={vi.fn()}
        onAddCopy={vi.fn()}
        onQueueLabel={vi.fn()}
        onMarkCopyUnavailable={vi.fn()}
      />
    );

    expect(screen.queryByRole("button", { name: /editar/i })).not.toBeInTheDocument();
    expect(screen.getByText(/B-001 · AVAILABLE · Bueno/i)).toBeInTheDocument();
  });
});