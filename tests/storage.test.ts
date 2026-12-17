import { describe, expect, it } from "vitest";
import {
  deriveThreadTitle,
  isValidMode,
  sanitizeSavedRoasts,
  sanitizeThreads,
} from "../src/utils/storage";

describe("storage utilities", () => {
  it("validates personality modes", () => {
    expect(isValidMode("savage")).toBe(true);
    expect(isValidMode("friendly")).toBe(true);
    expect(isValidMode("ruthless_mentor")).toBe(true);
    expect(isValidMode("unknown")).toBe(false);
  });

  it("derives concise thread titles", () => {
    expect(deriveThreadTitle("   ")).toBe("New roast session");
    expect(deriveThreadTitle("Skipped gym today")).toBe("Skipped gym today");
    expect(deriveThreadTitle("A".repeat(60)).length).toBeLessThanOrEqual(45);
  });

  it("sanitizes corrupted thread payloads and resets isStreaming", () => {
    const threads = sanitizeThreads(
      [
        { invalid: true },
        {
          id: "t1",
          title: "Test",
          mode: "invalid_mode",
          createdAt: 1,
          updatedAt: 2,
          messages: [
            {
              id: "m1",
              role: "assistant",
              content: "Get to work.",
              mode: "savage",
              createdAt: 2,
              isStreaming: true,
            },
            { bad: "message" },
          ],
        },
      ],
      "friendly"
    );

    expect(threads).toHaveLength(1);
    expect(threads[0].mode).toBe("friendly");
    expect(threads[0].messages).toHaveLength(1);
    expect(threads[0].messages[0].isStreaming).toBe(false);
  });

  it("filters invalid saved roasts", () => {
    const roasts = sanitizeSavedRoasts([
      {
        id: "r1",
        messageId: "m1",
        threadId: "t1",
        excusePrompt: "Too tired",
        roastContent: "Do 5 minutes.",
        mode: "ruthless_mentor",
        savedAt: 123,
      },
      { id: "broken", mode: "nope" },
    ]);

    expect(roasts).toHaveLength(1);
    expect(roasts[0].id).toBe("r1");
  });
});
