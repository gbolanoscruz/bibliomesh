import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  BookCoverThumbnail,
  HighlightText,
  PaginationBar,
  scrollToTop,
  toSafeImageUrl,
} from "./CatalogShared";

describe("toSafeImageUrl", () => {
  it("accepts http and https URLs", () => {
    expect(toSafeImageUrl(" https://example.com/a.jpg ")).toBe("https://example.com/a.jpg");
    expect(toSafeImageUrl("http://example.com/b.png")).toBe("http://example.com/b.png");
  });

  it("rejects empty, invalid, or non-http protocols", () => {
    expect(toSafeImageUrl("")).toBeNull();
    expect(toSafeImageUrl("not-a-url")).toBeNull();
    expect(toSafeImageUrl("javascript:alert(1)")).toBeNull();
  });
});

describe("scrollToTop", () => {
  it("calls window.scrollTo smoothly", () => {
    const spy = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    scrollToTop();
    expect(spy).toHaveBeenCalledWith({ top: 0, behavior: "smooth" });
    spy.mockRestore();
  });
});

describe("HighlightText", () => {
  it("returns plain text when query is empty or has no match", () => {
    const { container } = render(<HighlightText text="Cien años de soledad" query="" />);
    expect(container.textContent).toBe("Cien años de soledad");
    expect(container.querySelector("mark")).toBeNull();
  });

  it("highlights accent-insensitive matches", () => {
    const { container } = render(<HighlightText text="Árboles y matemáticas" query="matematicas" />);
    const mark = container.querySelector("mark");
    expect(mark).toHaveTextContent("matemáticas");
  });
});

describe("BookCoverThumbnail", () => {
  it("renders cover button and falls back to placeholder on image error", () => {
    const onOpen = vi.fn();
    render(
      <BookCoverThumbnail
        coverUrl="https://example.com/cover.jpg"
        title="Don Quijote"
        onOpen={onOpen}
      />
    );

    const button = screen.getByRole("button", { name: /portada de don quijote/i });
    fireEvent.click(button);
    expect(onOpen).toHaveBeenCalledTimes(1);

    fireEvent.error(screen.getByAltText("Portada de Don Quijote"));
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});

describe("PaginationBar", () => {
  it("renders counts and triggers prev/next callbacks", () => {
    const onPrev = vi.fn();
    const onNext = vi.fn();
    render(
      <PaginationBar
        position="top"
        loading={false}
        loadingText="Cargando..."
        count={24}
        totalElements={50}
        itemLabel="títulos"
        page={1}
        totalPages={3}
        onPrev={onPrev}
        onNext={onNext}
      />
    );

    expect(screen.getByText(/página 2 de 3/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /anterior/i }));
    fireEvent.click(screen.getByRole("button", { name: /siguiente/i }));
    expect(onPrev).toHaveBeenCalledTimes(1);
    expect(onNext).toHaveBeenCalledTimes(1);
  });
});