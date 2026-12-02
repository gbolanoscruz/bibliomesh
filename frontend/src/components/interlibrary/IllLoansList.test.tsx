import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { IllLoanRecord, IllStatus } from "@/lib/api";
import { IllLoansList } from "./IllLoansList";

function makeLoan(id: number, status: IllStatus): IllLoanRecord {
  return {
    id,
    requestCode: `ILL-2026-00${id}`,
    status,
    title: `Libro ${status}`,
    author: "Autor Demo",
    isbn: "9780000000001",
    copyInscriptionNumber: `B-00${id}`,
    lendingSchoolId: 1,
    lendingSchoolCode: "ESC-01",
    lendingSchoolName: "Escuela Central",
    requestingSchoolId: 2,
    requestingSchoolCode: "ESC-02",
    requestingSchoolName: "Escuela Sur",
    dueDate: "2026-12-20",
    requestNotes: "Nota solicitud",
    responseNotes: "Nota respuesta",
  } as unknown as IllLoanRecord;
}

describe("IllLoansList", () => {
  it("renders empty state, filters, and refresh button", () => {
    const onDirectionChange = vi.fn();
    const onRefresh = vi.fn();

    render(
      <IllLoansList
        loans={[]}
        direction="ALL"
        loading={false}
        isSuperAdmin={false}
        adminSchoolId={1}
        onDirectionChange={onDirectionChange}
        onRefresh={onRefresh}
        onSelectAction={vi.fn()}
      />
    );

    expect(
      screen.getByText(/no hay solicitudes interbibliotecarias registradas/i)
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /recibidas \(presto\)/i })
    );
    expect(onDirectionChange).toHaveBeenCalledWith("INCOMING");

    fireEvent.click(screen.getByRole("button", { name: /actualizar/i }));
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });

  it("triggers all status transition buttons for super admin", () => {
    const onSelectAction = vi.fn();
    const loans = [
      makeLoan(1, "REQUESTED"),
      makeLoan(2, "APPROVED"),
      makeLoan(3, "LOANED_INTERLIBRARY"),
      makeLoan(4, "RECEIVED"),
      makeLoan(5, "RETURNED_TO_ORIGIN"),
    ];

    render(
      <IllLoansList
        loans={loans}
        direction="ALL"
        loading={false}
        isSuperAdmin={true}
        adminSchoolId={null}
        onDirectionChange={vi.fn()}
        onRefresh={vi.fn()}
        onSelectAction={onSelectAction}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /^aprobar$/i }));
    fireEvent.click(screen.getAllByRole("button", { name: /^rechazar$/i })[0]);
    fireEvent.click(screen.getByRole("button", { name: /^despachar$/i }));
    fireEvent.click(screen.getAllByRole("button", { name: /^cancelar$/i })[0]);
    fireEvent.click(
      screen.getByRole("button", { name: /confirmar recepción/i })
    );
    fireEvent.click(
      screen.getByRole("button", { name: /devolver a origen/i })
    );
    fireEvent.click(
      screen.getByRole("button", { name: /completar y reingresar/i })
    );

    expect(onSelectAction).toHaveBeenCalledWith(loans[0], "approve");
    expect(onSelectAction).toHaveBeenCalledWith(loans[0], "reject");
    expect(onSelectAction).toHaveBeenCalledWith(loans[1], "dispatch");
    expect(onSelectAction).toHaveBeenCalledWith(loans[0], "cancel");
    expect(onSelectAction).toHaveBeenCalledWith(loans[2], "receive");
    expect(onSelectAction).toHaveBeenCalledWith(loans[3], "return");
    expect(onSelectAction).toHaveBeenCalledWith(loans[4], "complete");
  });

  it("restricts actions by school role for regular admin", () => {
    render(
      <IllLoansList
        loans={[makeLoan(1, "REQUESTED")]}
        direction="OUTGOING"
        loading={true}
        isSuperAdmin={false}
        adminSchoolId={2}
        onDirectionChange={vi.fn()}
        onRefresh={vi.fn()}
        onSelectAction={vi.fn()}
      />
    );

    expect(
      screen.queryByRole("button", { name: /^aprobar$/i })
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /^cancelar$/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /cargando/i })
    ).toBeDisabled();
  });
});