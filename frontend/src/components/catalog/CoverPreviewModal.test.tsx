import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { BibliographicTitle } from "@/lib/api";
import { CoverPreviewModal } from "./CoverPreviewModal";

const sampleBook = {
  id: 1,
  title: "Don Quijote",
  author: "Miguel de Cervantes",
  publicationYear: "1605",
  isbn: "9788420412146",
  coverUrl: "https://example.com/quijote.jpg",
  copies: [],
} as unknown as BibliographicTitle;

describe("CoverPreviewModal", () => {
  it("renders nothing when book or coverUrl is missing", () => {
    const { container } = render(
      <CoverPreviewModal book={null} onClose={vi.fn()} />
    );
    expect(container.firstChild).toBeNull();
  });

  it("displays cover details and closes on button click or Escape", () => {
    const onClose = vi.fn();
    render(<CoverPreviewModal book={sampleBook} onClose={onClose} />);

    expect(screen.getByText("Don Quijote")).toBeInTheDocument();
    expect(screen.getByAltText("Portada de Don Quijote")).toHaveAttribute(
      "src",
      "https://example.com/quijote.jpg"
    );

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);

    const closeButtons = screen.getAllByRole("button", {
      name: /cerrar vista previa/i,
    });
    fireEvent.click(closeButtons[0]);
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});