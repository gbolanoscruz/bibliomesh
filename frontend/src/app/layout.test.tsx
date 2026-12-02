import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import RootLayout, { metadata } from "./layout";

describe("RootLayout", () => {
  it("renders the application shell and metadata", () => {
    render(
      <RootLayout>
        <main>Contenido de prueba</main>
      </RootLayout>
    );

    expect(screen.getByText("Contenido de prueba")).toBeInTheDocument();
    expect(document.documentElement.lang).toBe("es");
    expect(String(metadata.title)).toContain("BiblioMesh");
  });
});
