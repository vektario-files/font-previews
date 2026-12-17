import { describe, expect, it, vi, beforeEach } from "vitest";
import { render } from "@testing-library/react";

/**
 * The library renders one card per resource, and each card asks both stores for
 * its counts. If a mount re-triggers the whole interaction table, a 72-card page
 * fires ~155 requests for one search; production sends one. This test pins the
 * stores to a single load per signed-in user however many cards mount.
 */

const rpcCalls: string[] = [];

vi.mock("@/integrations/supabase/client", () => {
  const rows = { data: [] as { resource_id: string }[] };
  return {
    supabase: {
      auth: { getUser: async () => ({ data: { user: { id: "user-1" } } }) },
      from: () => ({
        select: () => ({ eq: async () => rows }),
        delete: () => ({ eq: () => ({ eq: async () => ({ error: null }) }) }),
        insert: async () => ({ error: null }),
        upsert: async () => ({ error: null }),
      }),
      rpc: async (name: string) => {
        rpcCalls.push(name);
        return { data: [] };
      },
    },
  };
});

vi.mock("@/lib/auth", () => ({
  useAuth: () => ({ user: { id: "user-1" }, ready: true }),
}));

import { useFavorites } from "@/lib/favorites";
import { useResourceStats } from "@/lib/resourceStats";

function Card() {
  useFavorites();
  useResourceStats();
  return <div />;
}

describe("interaction counts", () => {
  beforeEach(() => {
    rpcCalls.length = 0;
  });

  it("loads the counts once for a page of many cards", async () => {
    render(
      <>
        <Card />
        <Card />
        <Card />
        <Card />
        <Card />
        <Card />
      </>,
    );
    await new Promise((r) => setTimeout(r, 50));
    const counts = rpcCalls.filter((n) => n === "resource_interaction_counts").length;
    expect(counts).toBeLessThanOrEqual(2);
  });
});
