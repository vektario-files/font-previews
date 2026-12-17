import { createFileRoute, redirect } from "@tanstack/react-router";

/** `/admin-console` is the address live uses; keep the short form working. */
export const Route = createFileRoute("/admin")({
  beforeLoad: () => {
    throw redirect({ to: "/admin-console" });
  },
  component: () => null,
});
