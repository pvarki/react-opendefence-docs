import { describe, expect, it } from "vitest";
import { estimateLeft, formatBytes, formatDuration } from "./offlineFormat";

describe("offline formatting", () => {
  it("sizes in MB, GB past a thousand", () => {
    expect(formatBytes(96_300_000, "en")).toBe("96 MB");
    expect(formatBytes(4_250_000, "en")).toBe("4.3 MB");
    expect(formatBytes(4_250_000, "fi")).toBe("4,3 Mt");
    expect(formatBytes(12_400_000_000, "en")).toBe("12 GB");
  });

  it("estimates time left from the speed so far", () => {
    expect(estimateLeft(0, 100, 5000)).toBeUndefined();
    expect(estimateLeft(50, 100, 1000)).toBeUndefined();
    expect(estimateLeft(25, 100, 10_000)).toBe(30_000);
  });

  it("says seconds, then whole minutes", () => {
    expect(formatDuration(30_000, "en")).toBe("30 seconds");
    expect(formatDuration(150_000, "en")).toBe("3 minutes");
  });
});
