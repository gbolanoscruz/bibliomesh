import { beforeEach, describe, expect, it } from "vitest";
import {
  getSavedSchoolCode,
  getSavedTheme,
  loadAdminSession,
  saveAdminSession,
  saveSchoolCodeCookie,
  saveThemeCookie,
} from "./session";

describe("session helpers", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    document.cookie =
      "bibliomesh_school_code=; path=/; max-age=0";
    document.cookie =
      "bibliomesh_theme=; path=/; max-age=0";
  });

  it("saves and loads an admin session", () => {
    const session = {
      token: "token-123",
      email: "admin@example.test",
      fullName: "Administrador",
      role: "SUPER_ADMIN" as const,
      schoolId: null,
      schoolCode: null,
    };

    saveAdminSession(session);
    expect(loadAdminSession()).toEqual(session);

    saveAdminSession(null);
    expect(loadAdminSession()).toBeNull();
  });

  it("handles invalid stored session JSON", () => {
    window.sessionStorage.setItem(
      "bibliomesh_admin_session",
      "{invalid-json"
    );
    expect(loadAdminSession()).toBeNull();
  });

  it("saves and reads normalized school and theme cookies", () => {
    saveSchoolCodeCookie(" esc-01 ");
    expect(getSavedSchoolCode()).toBe("ESC-01");

    saveThemeCookie("blue");
    expect(getSavedTheme()).toBe("blue");

    saveThemeCookie("pink");
    expect(getSavedTheme()).toBe("pink");
  });

  it("returns safe defaults for unknown cookies", () => {
    document.cookie =
      "bibliomesh_theme=unknown; path=/";
    expect(getSavedTheme()).toBe("dark");
    expect(getSavedSchoolCode()).toBeNull();
  });
});
