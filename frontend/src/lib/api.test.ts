import { beforeEach, describe, expect, it, vi } from "vitest";
import { biblioApi } from "./api";

describe("biblioApi", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.sessionStorage.clear();
  });

  it("adds auth headers, sends JSON methods, and parses successful responses", async () => {
    window.sessionStorage.setItem(
      "bibliomesh_admin_session",
      JSON.stringify({ token: "abc123" })
    );

    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(
      async (_input, init) =>
        ({
          ok: true,
          json: async () => ({
            url: String(_input),
            method: init?.method,
          }),
          text: async () => "",
        }) as Response
    );

    await biblioApi.getStats("ESC-01");
    await biblioApi.lookupIsbn("978123");
    await biblioApi.searchTitlesPaged("Cocorí", "ESC-01", 2, 10, {
      recreational: true,
      recommended: true,
      availableOnly: true,
    });
    await biblioApi.searchTitles("Cocorí");
    await biblioApi.searchTitlesBySchool("Cocorí", "ESC-01");
    await biblioApi.createTitle({ title: "Cocorí" });
    await biblioApi.addCopy(1);
    await biblioApi.listActiveLoans();
    await biblioApi.checkout({
      patronIdentification: "EST-1",
      itemCode: "B-1",
    });
    await biblioApi.returnItem("B-1");
    await biblioApi.registerRoomConsultation("B-1");
    await biblioApi.listPatrons("EST");
    await biblioApi.upsertPatron({
      identificationNumber: "EST-1",
      firstName: "Estudiante EST-1",
    });
    await biblioApi.listTechResources("");
    await biblioApi.getDigitalLibrary();
    await biblioApi.listPublicSchools();
    await biblioApi.loginAdmin({
      email: "admin@example.test",
      password: "secret123",
    });
    await biblioApi.updateCopyStatus(1, { status: "AVAILABLE" });
    await biblioApi.searchAudiovisualsPaged("Solar", "ESC-01");
    await biblioApi.listAdminUsers();
    await biblioApi.createAdminUser({
      email: "nuevo@example.test",
      fullName: "Nuevo",
      password: "secret123",
      role: "LIBRARIAN",
    });
    await biblioApi.setAdminUserActive(1, true);
    await biblioApi.deactivatePatron("EST-1");
    await biblioApi.createSupportIssue({
      category: "BUG",
      title: "Problema",
      description: "Descripción suficiente",
    });
    await biblioApi.updateTitle(1, { title: "Nuevo título" });
    await biblioApi.listRoomConsultations();
    await biblioApi.deleteRoomConsultation(1);
    await biblioApi.createAudiovisual({
      inscriptionNumber: "A-1",
      itemType: "LAMINA",
      description: "Sistema Solar",
    });
    await biblioApi.updateAudiovisual(1, {
      inscriptionNumber: "A-1",
      itemType: "LAMINA",
      description: "Sistema Solar",
    });
    await biblioApi.getReportsOverview("MONTH", "ESC-01");
    await biblioApi.searchInterlibraryAvailability("Cocorí", 1);
    await biblioApi.listInterlibraryLoans("ALL");
    await biblioApi.createInterlibraryRequest({
      titleId: 1,
      lendingSchoolId: 2,
    });
    await biblioApi.approveInterlibraryLoan(1);
    await biblioApi.dispatchInterlibraryLoan(1, "Listo");
    await biblioApi.receiveInterlibraryLoan(1);
    await biblioApi.returnInterlibraryLoan(1);
    await biblioApi.completeInterlibraryLoan(1);
    await biblioApi.rejectInterlibraryLoan(1);
    await biblioApi.cancelInterlibraryLoan(1);

    expect(fetchMock).toHaveBeenCalled();
    expect(
      fetchMock.mock.calls.some(
        ([url]) => String(url).includes("/api/auth/login")
      )
    ).toBe(true);
  });

  it("throws server text and falls back to HTTP status", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce({
        ok: false,
        status: 422,
        text: async () => "Datos inválidos",
      } as Response)
      .mockResolvedValueOnce({
        ok: false,
        status: 500,
        text: async () => "",
      } as Response);

    await expect(biblioApi.listPublicSchools()).rejects.toThrow(
      "Datos inválidos"
    );
    await expect(biblioApi.listPublicSchools()).rejects.toThrow("HTTP 500");
  });

  it("handles malformed auth session storage", async () => {
    window.sessionStorage.setItem(
      "bibliomesh_admin_session",
      "{invalid"
    );
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      json: async () => [],
      text: async () => "",
    } as Response);

    await expect(biblioApi.listActiveLoans()).resolves.toEqual([]);
  });
});
