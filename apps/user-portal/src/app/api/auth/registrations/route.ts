import {
  signUp,
  type SignUpMutationRequest,
} from "@template/api-client/authentication";
import { NextResponse } from "next/server";
import { apiRouteError, invalidRequestProblem } from "@/lib/api-route-error";
import { createAppServerApiClient } from "@/lib/server-api";

export async function POST(request: Request) {
  const response = await register(request);
  response.headers.set("cache-control", "no-store");
  return response;
}

async function register(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch (error) {
    return error instanceof SyntaxError
      ? invalidRequestProblem("Invalid JSON")
      : apiRouteError(error);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return invalidRequestProblem("Expected a JSON object");
  }
  try {
    const client = await createAppServerApiClient({ authenticated: false });
    const result = await signUp(client, body as SignUpMutationRequest);
    return NextResponse.json(result, { status: 202 });
  } catch (error) {
    return apiRouteError(error);
  }
}
