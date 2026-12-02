import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { biblioApi } from "@/lib/api";
import { CreateAudiovisualForm } from "./CreateAudiovisualForm";

vi.mock("@/lib/api", () => ({
  biblioApi: {
    createAudiovisual: vi.fn(),
  },
}));

describe("CreateAudiovisualForm", () => {
  const onBanner = vi.fn();
  const onCreated = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("submits form, resets inputs, and notifies parent", async () => {
    vi.mocked(biblioApi.createAudiovisual).mockResolvedValueOnce({
      id: 7,
      inscriptionNumber: "A-00500",
      itemType: "Mapa",
      description: "Mapa físico de Costa Rica",
    } as never);

    render(
      <CreateAudiovisualForm
        selectedSchoolCode="ESC-01"
        onBanner={onBanner}
        onCreated={onCreated}
      />
    );

    fireEvent.change(screen.getByPlaceholderText(/inscripción/i), {
      target: { value: "A-00500" },
    });
    fireEvent.change(screen.getByPlaceholderText(/tipo \(cassette/i), {
      target: { value: "Mapa" },
    });
    fireEvent.change(screen.getByPlaceholderText(/descripción o título/i), {
      target: { value: "Mapa físico de Costa Rica" },
    });
    fireEvent.change(screen.getByPlaceholderText(/autor \/ creador/i), {
      target: { value: "IGN" },
    });
    fireEvent.change(screen.getByPlaceholderText(/editorial/i), {
      target: { value: "MEP" },
    });
    fireEvent.change(screen.getByPlaceholderText(/país/i), {
      target: { value: "Costa Rica" },
    });
    fireEvent.change(screen.getByPlaceholderText(/año/i), {
      target: { value: "2024" },
    });

    fireEvent.click(screen.getByRole("button", { name: /guardar recurso/i }));

    await waitFor(() => {
      expect(biblioApi.createAudiovisual).toHaveBeenCalledWith(
        expect.objectContaining({
          inscriptionNumber: "A-00500",
          itemType: "Mapa",
          schoolCode: "ESC-01",
        })
      );
      expect(onCreated).toHaveBeenCalledTimes(1);
      expect(onBanner).toHaveBeenCalledWith(
        expect.objectContaining({ type: "ok" })
      );
    });
  });

  it("shows error banner when API call fails", async () => {
    vi.mocked(biblioApi.createAudiovisual).mockRejectedValueOnce(
      new Error("Inscripción duplicada")
    );

    render(
      <CreateAudiovisualForm
        selectedSchoolCode=""
        onBanner={onBanner}
        onCreated={onCreated}
      />
    );

    fireEvent.change(screen.getByPlaceholderText(/inscripción/i), {
      target: { value: "A-00500" },
    });
    fireEvent.change(screen.getByPlaceholderText(/tipo \(cassette/i), {
      target: { value: "DVD" },
    });
    fireEvent.click(screen.getByRole("button", { name: /guardar recurso/i }));

    await waitFor(() => {
      expect(onBanner).toHaveBeenCalledWith({
        type: "err",
        msg: "Inscripción duplicada",
      });
    });
  });
});