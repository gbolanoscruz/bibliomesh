import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LabelsTab } from "./LabelsTab";

describe("LabelsTab", () => {
  it("prints and clears the label queue", () => {
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});
    const onClear = vi.fn();

    render(
      <LabelsTab
        labelQueue={[
          {
            inscription: "B-001",
            title: "Cocorí",
            dewey: "863",
            cutter: "G984c",
          },
        ]}
        onClear={onClear}
      />
    );

    expect(screen.getByText("863")).toBeInTheDocument();
    expect(screen.getByText("G984c")).toBeInTheDocument();
    expect(screen.getByText("B-001")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Imprimir" }));
    fireEvent.click(screen.getByRole("button", { name: "Vaciar" }));

    expect(printSpy).toHaveBeenCalledOnce();
    expect(onClear).toHaveBeenCalledOnce();
  });
});
