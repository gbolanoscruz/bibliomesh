import { beforeEach, describe, expect, it } from "vitest";
import {
  clearSchoolCodeCookie,
  getSavedSchoolCode,
  saveSchoolCodeCookie,
} from "./school-cookie";

describe("school cookie helpers", () => {
  beforeEach(() => {
    document.cookie =
      "bibliomesh_school_code=; path=/; max-age=0";
  });

  it("normalizes and reads the school code", () => {
    saveSchoolCodeCookie(" esc-22 ");
    expect(getSavedSchoolCode()).toBe("ESC-22");
  });

  it("returns null for an empty cookie", () => {
    expect(getSavedSchoolCode()).toBeNull();
  });

  it("clears the school code", () => {
    saveSchoolCodeCookie("ESC-01");
    clearSchoolCodeCookie();
    expect(getSavedSchoolCode()).toBeNull();
  });
});
