import { ACTIONS_CORS_HEADERS, type ActionsJson } from "@solana/actions";

/** Maps shareable app URLs to their Action API so links unfurl as Blinks. */
export function GET() {
  const payload: ActionsJson = {
    rules: [
      { pathPattern: "/pool/*", apiPath: "/api/actions/pool/*" },
      { pathPattern: "/api/actions/**", apiPath: "/api/actions/**" },
    ],
  };
  return Response.json(payload, { headers: ACTIONS_CORS_HEADERS });
}

export const OPTIONS = GET;
