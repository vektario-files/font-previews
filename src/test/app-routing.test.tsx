import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { routeTree } from "@/routeTree.gen";

/** Poll until the assertion passes; the router resolves matches a tick after mount. */
async function waitFor(assert: () => void, timeoutMs = 2000): Promise<void> {
  const started = Date.now();
  for (;;) {
    try {
      assert();
      return;
    } catch (error) {
      if (Date.now() - started > timeoutMs) throw error;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
  }
}

function mountAt(path: string) {
  const queryClient = new QueryClient();
  const router = createRouter({
    routeTree,
    context: { queryClient },
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  const utils = render(<RouterProvider router={router} />);
  return { router, ...utils };
}

const isNotFound = (router: { state: { matches: Array<unknown> } }) =>
  router.state.matches.some((match) => (match as { _notFound?: boolean })._notFound === true);

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

// Assert only that the router resolves a path, never page content:
// routes are rewritten as the app is built and this must keep passing.
describe("App routing", () => {
  it("resolves the index route", async () => {
    const { router } = mountAt("/");

    await waitFor(() => expect(router.state.matches.length).toBeGreaterThan(0));
    expect(isNotFound(router)).toBe(false);
  });

  it("resolves the not-found route", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    const { router } = mountAt("/this-route-does-not-exist");

    await waitFor(() => expect(router.state.matches.length).toBeGreaterThan(0));
    expect(isNotFound(router)).toBe(true);
  });
});
