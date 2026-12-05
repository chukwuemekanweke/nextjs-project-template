import {
  createApiProblem,
  createValidationProblem,
  problemFromError,
  type ApiProblem,
} from "@template/api-client";
import { NextResponse } from "next/server";

/*
 * BFF error responses follow the backend's RFC 9457 problem contract
 * (`application/problem+json` with `code`, `correlationId`, `flowId` and an
 * optional `traceId`), so browser code branches on `code` with a status
 * fallback and can show support ids. See the OKF `api-error-contract`
 * concept.
 */

export function problemResponse(problem: ApiProblem): NextResponse {
  return NextResponse.json(problem.body, {
    headers: problem.headers,
    status: problem.status,
  });
}

/** The browser-facing problem for a failed backend call. */
export function apiRouteError(error: unknown): NextResponse {
  return problemResponse(problemFromError(error));
}

/** A request rejected by the BFF's own validation (400 `validation_failed`). */
export function invalidRequestProblem(
  title = "Invalid request",
  errors?: Readonly<Record<string, ReadonlyArray<string>>>,
): NextResponse {
  return problemResponse(createValidationProblem(title, errors));
}

/** Any other problem the BFF produces itself, with an explicit code. */
export function bffProblem(
  status: number,
  title: string,
  code?: string,
  detail?: string,
): NextResponse {
  return problemResponse(createApiProblem(status, title, { code, detail }));
}

/** An unknown BFF sub-route or a malformed path id: 404 `not_found`. */
export function notFoundProblem(): NextResponse {
  return bffProblem(404, "Not found", "not_found");
}
