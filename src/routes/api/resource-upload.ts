import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";

import { handleResourceSubmit } from "./resource-submit";

/**
 * POST /api/resource-upload - the same door as /api/resource-submit, under the
 * name the deployed site has always used.
 *
 * The public form and the console's uploader on the live build post here, and
 * the edge worker in front of us exposes it. The rebuilt tree named the route
 * /api/resource-submit, so anything still posting to the old name would get a
 * 404. One handler, two names.
 */
export const Route = createFileRoute("/api/resource-upload")({
  server: {
    handlers: {
      POST: handleResourceSubmit,
    },
  },
});
