import { describe, expect, it } from "vitest";

import {
  createVectorPartParser,
  formatDeveloperNamesForDisplay,
  promptContentForDisplay,
  type VectorStreamEvent,
} from "./structured-response";

function parseChunks(chunks: string[]) {
  const events: VectorStreamEvent[] = [];
  const parser = createVectorPartParser((event) => events.push(event));
  chunks.forEach((chunk) => parser.push(chunk));
  parser.finish();
  return events;
}

describe("Vektario structured response parser", () => {
  it("streams text and multiple prompts without exposing protocol tags", () => {
    const events = parseChunks([
      '<vector-part type="text">Here is the idea.</vector-',
      'part><vector-part type="prompt" title="Image Prompt">A red fox, ``` untouched</vector-part>',
      '<vector-part type="prompt" title="Video Prompt">Slow camera move</vector-part>',
    ]);
    expect(events.filter((event) => event.type === "part-start")).toEqual([
      { type: "part-start", part: "text" },
      { type: "part-start", part: "prompt", title: "Image Prompt" },
      { type: "part-start", part: "prompt", title: "Video Prompt" },
    ]);
    expect(
      events
        .filter((event) => event.type === "part-delta")
        .map((event) => event.delta)
        .join(""),
    ).toBe("Here is the idea.A red fox, ``` untouchedSlow camera move");
    expect(events.at(-1)).toEqual({ type: "done" });
  });

  it("falls back to ordinary streamed text when the model omits structure", () => {
    const events = parseChunks(["Ordinary answer with `code`."]);
    expect(
      events
        .filter((event) => event.type === "part-delta")
        .map((event) => event.delta)
        .join(""),
    ).toBe("Ordinary answer with `code`.");
    expect(events.at(-2)).toEqual({ type: "part-end" });
    expect(events.at(-1)).toEqual({ type: "done" });
  });

  it("removes only an outer prompt code fence", () => {
    expect(promptContentForDisplay("```prompt\nKeep **all** punctuation!\n```")).toBe(
      "Keep **all** punctuation!",
    );
    expect(promptContentForDisplay("Use ``` inside the prompt")).toBe("Use ``` inside the prompt");
  });
});

describe("formatDeveloperNamesForDisplay", () => {
  it("keeps already-correct formatting untouched", () => {
    const text = "Designer / Mohamed Elgraihy\n\nDesigner / Mahmoud Elgraihy";
    expect(formatDeveloperNamesForDisplay(text)).toBe(text);
    const ar = "المصمم/ محمد الجرايحي\n\nالمصمم/ محمود الجرايحي";
    expect(formatDeveloperNamesForDisplay(ar)).toBe(ar);
  });

  it("splits names joined side by side on one line", () => {
    expect(formatDeveloperNamesForDisplay("Designer / Mohamed Elgraihy و Designer / Mahmoud Elgraihy")).toBe(
      "Designer / Mohamed Elgraihy\n\nDesigner / Mahmoud Elgraihy",
    );
    expect(
      formatDeveloperNamesForDisplay("Designer/ Mohamed Elgraihy & Designer/ Mahmoud Elgraihy"),
    ).toBe("Designer / Mohamed Elgraihy\n\nDesigner / Mahmoud Elgraihy");
  });

  it("adds a blank line when names are only separated by a single newline or bullet", () => {
    expect(formatDeveloperNamesForDisplay("Designer / Mohamed Elgraihy\nDesigner / Mahmoud Elgraihy")).toBe(
      "Designer / Mohamed Elgraihy\n\nDesigner / Mahmoud Elgraihy",
    );
    expect(
      formatDeveloperNamesForDisplay("- المصمم/ محمد الجرايحي\n- المصمم/ محمود الجرايحي"),
    ).toBe("المصمم/ محمد الجرايحي\n\nالمصمم/ محمود الجرايحي");
  });

  it("leaves surrounding sentence text untouched", () => {
    expect(
      formatDeveloperNamesForDisplay(
        "اللي صمموني وطوروني هما:\n\nDesigner / Mohamed Elgraihy\n\nDesigner / Mahmoud Elgraihy\n\nأسأل عن أي حاجة في التصميم.",
      ),
    ).toBe(
      "اللي صمموني وطوروني هما:\n\nDesigner / Mohamed Elgraihy\n\nDesigner / Mahmoud Elgraihy\n\nأسأل عن أي حاجة في التصميم.",
    );
  });
});
