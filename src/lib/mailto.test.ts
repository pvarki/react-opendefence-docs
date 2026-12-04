import { describe, expect, it } from "vitest";
import { mailtoUrl } from "./mailto";

describe("mailtoUrl", () => {
  it("encodes the subject and body", () => {
    expect(mailtoUrl("a@b.fi", "Hi & bye?", "x=1 #2")).toBe(
      "mailto:a@b.fi?subject=Hi%20%26%20bye%3F&body=x%3D1%20%232",
    );
  });

  it("sends line breaks as CRLF", () => {
    expect(mailtoUrl("a@b.fi", "s", "one\ntwo\r\nthree")).toBe(
      "mailto:a@b.fi?subject=s&body=one%0D%0Atwo%0D%0Athree",
    );
  });

  it("keeps non-ASCII text", () => {
    expect(mailtoUrl("a@b.fi", "Hyvää päivää", "")).toBe(
      "mailto:a@b.fi?subject=Hyv%C3%A4%C3%A4%20p%C3%A4iv%C3%A4%C3%A4&body=",
    );
  });
});
