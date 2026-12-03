import { describe, expect, it } from "vitest";
import { toCsv } from "./csv";

describe("toCsv", () => {
  it("quotes fields, escapes quotes, and prevents spreadsheet formulas", () => {
    expect(toCsv(["Name", "Notes"], [['=1+1', 'Said "hello", today']]))
      .toBe('"Name","Notes"\r\n"\'=1+1","Said ""hello"", today"');
  });

  it("rejects rows with a different number of columns", () => {
    expect(() => toCsv(["Name", "Email"], [["Only a name"]]))
      .toThrow("Every CSV row must match the header column count.");
  });
});
