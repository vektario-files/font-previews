/**
 * The guard for the live break: the library sort control must render identically
 * on the server and on the client's first pass, and must hydrate without a
 * mismatch warning. If this fails, the page hydrate-fails in a browser and every
 * input on it stops responding, which is exactly what happened on live.
 *
 * Plain react-dom only, no testing-library, so the test needs nothing extra.
 */
import { describe, it, expect, vi } from "vitest";
import { renderToString } from "react-dom/server";
import { createRoot, hydrateRoot } from "react-dom/client";
import { act } from "react";

import { LanguageProvider } from "@/lib/i18n";
import { SortSelect, DEFAULT_LIBRARY_SORT } from "./SortSelect";

function ui() {
  return (
    <LanguageProvider>
      <SortSelect value={DEFAULT_LIBRARY_SORT} onChange={() => {}} />
    </LanguageProvider>
  );
}

describe("library sort control", () => {
  it("defaults to best", () => {
    expect(DEFAULT_LIBRARY_SORT).toBe("best");
  });

  it("renders the same choice on the server and on the client's first pass", async () => {
    const server = renderToString(ui());
    // The selected option is the one the server marks, and nothing else may differ.
    expect(server).toContain('<option value="best" selected="">');
    expect(server).not.toContain('<option value="newest" selected="">');

    const host = document.createElement("div");
    document.body.appendChild(host);
    await act(async () => {
      createRoot(host).render(ui());
    });
    const select = host.querySelector("select");
    const client = host.innerHTML;
    const serverNormalized = server.replace(' selected=""', "");
    host.remove();

    expect(select?.value).toBe("best");
    expect(client).toBe(serverNormalized);
  });

  it("hydrates the server markup without a mismatch", async () => {
    const html = renderToString(ui());
    const host = document.createElement("div");
    host.innerHTML = html;
    document.body.appendChild(host);

    const errors: unknown[][] = [];
    const spy = vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
      errors.push(args);
    });
    await act(async () => {
      hydrateRoot(host, ui());
    });
    spy.mockRestore();
    host.remove();

    expect(errors).toEqual([]);
  });
});
