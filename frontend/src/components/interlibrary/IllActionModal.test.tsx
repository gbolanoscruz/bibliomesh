import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { biblioApi, IllLoanRecord } from "@/lib/api";
import { IllActionModal } from "./IllActionModal";
import type { TransitionAction } from "./interlibraryMeta";

vi.mock("@/lib/api", () => ({
  biblioApi: {
    approveInterlibraryLoan: vi.fn(),
    dispatchInterlibraryLoan: vi.fn(),
    receiveInterlibraryLoan: vi.fn(),
    returnInterlibraryLoan: vi.fn(),
    completeInterlibraryLoan: vi.fn(),
    rejectInterlibraryLoan: vi.fn(),
    cancelInterlibraryLoan: vi.fn(),
  },
}));

const sampleLoan: IllLoanRecord = {
  id: 42,
  requestCode: "ILL-2026-042",
  status: "REQUESTED",
  title: "Cien años de soledad",
  author: "Gabriel García Márquez",
  isbn: "9780307474728",
  lendingSchoolId: 1,
  lendingSchoolCode: "ESC-01",
  lendingSchoolName: "Escuela Central",
  requestingSchoolId: 2,
  requestingSchoolCode: "ESC-02",
  requestingSchoolName: "Escuela Sur",
  dueDate: "2026-12-20",
} as IllLoanRecord;

describe("IllActionModal", () => {
  const onClose = vi.fn();
  const onCompleted = vi.fn().mockResolvedValue(undefined);
  const onBanner = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders nothing when pendingAction is null", () => {
    const { container } = render(
      <IllActionModal
        pendingAction={null}
        onClose={onClose}
        onCompleted={onCompleted}
        onBanner={onBanner}
      />
    );
    expect(container.firstChild).toBeNull();
  });

  const actionCases: Array<{
    action: TransitionAction;
    method: keyof typeof biblioApi;
    status: IllLoanRecord["status"];
  }> = [
    { action: "approve", method: "approveInterlibraryLoan", status: "APPROVED" },
    { action: "dispatch", method: "dispatchInterlibraryLoan", status: "LOANED_INTERLIBRARY" },
    { action: "receive", method: "receiveInterlibraryLoan", status: "RECEIVED" },
    { action: "return", method: "returnInterlibraryLoan", status: "RETURNED_TO_ORIGIN" },
    { action: "complete", method: "completeInterlibraryLoan", status: "COMPLETED" },
    { action: "reject", method: "rejectInterlibraryLoan", status: "REJECTED" },
    { action: "cancel", method: "cancelInterlibraryLoan", status: "CANCELLED" },
  ];

  it.each(actionCases)(
    "executes $action transition cleanly",
    async ({ action, method, status }) => {
      vi.mocked(biblioApi[method] as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
        requestCode: sampleLoan.requestCode,
        status,
      });

      render(
        <IllActionModal
          pendingAction={{ loan: sampleLoan, action }}
          onClose={onClose}
          onCompleted={onCompleted}
          onBanner={onBanner}
        />
      );

      fireEvent.click(screen.getByRole("button", { name: /confirmar/i }));

      await waitFor(() => {
        expect(biblioApi[method]).toHaveBeenCalledTimes(1);
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(onCompleted).toHaveBeenCalledTimes(1);
      });
    }
  );

  it("shows error banner when transition fails and closes on Escape", async () => {
    vi.mocked(biblioApi.dispatchInterlibraryLoan).mockRejectedValueOnce(
      new Error("Transición inválida")
    );

    render(
      <IllActionModal
        pendingAction={{ loan: sampleLoan, action: "dispatch" }}
        onClose={onClose}
        onCompleted={onCompleted}
        onBanner={onBanner}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /confirmar/i }));
    await waitFor(() => {
      expect(onBanner).toHaveBeenCalledWith({
        type: "err",
        msg: "Transición inválida",
      });
    });

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});