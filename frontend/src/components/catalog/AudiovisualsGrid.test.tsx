import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { AudiovisualResource } from "@/lib/api";
import { AudiovisualsGrid } from "./AudiovisualsGrid";

const sampleAv = [
  {
    id: 5,
    inscriptionNumber: "A-0010",
    itemType: "Lámina",
    description: "Sistema Solar",
    author: "Editorial Santillana",
    publisher: "Santillana",
    country: "Costa Rica",
    publicationYear: "2022",
  },
] as unknown as AudiovisualResource[];

describe("AudiovisualsGrid", () => {
  it("renders audiovisual items, edit button for admin, and pagination", () => {
    const onPageChange = vi.fn();
    const onEditAudiovisual = vi.fn();

    render(
      <AudiovisualsGrid
        audiovisuals={sampleAv}
        searchQuery="Solar"
        isAdmin={true}
        loading={false}
        page={1}
        totalPages={2}
        totalElements={30}
        onPageChange={onPageChange}
        onEditAudiovisual={onEditAudiovisual}
      />
    );

    expect(screen.getByText("Lámina")).toBeInTheDocument();
    expect(screen.getByText("A-0010")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /editar/i }));
    expect(onEditAudiovisual).toHaveBeenCalledWith(sampleAv[0]);

    fireEvent.click(screen.getAllByRole("button", { name: /anterior/i })[0]);
    expect(onPageChange).toHaveBeenCalledWith(0);
  });
});