// Generated from the OpenAPI spec. Do not edit.
import type { paths } from '../schema';
import type { CancelablePromise } from '../core/CancelablePromise';
import { OpenAPI } from '../core/OpenAPI';
import { request } from '../core/request';

export class AuthenticationService {
  /**
   * Issue JWT token
   * Exchange an operator or admin Bearer token for a JWT token with specified role
   */
  public static postApiAuthToken(requestBody?: NonNullable<paths["/api/auth/token"]["post"]["requestBody"]>["content"]["application/json"]): CancelablePromise<paths["/api/auth/token"]["post"]["responses"][200]["content"]["application/json"]> {
    return request(OpenAPI, {
      method: "POST",
      url: "/api/auth/token",
      body: requestBody,
      mediaType: "application/json",
      errors: { 400: "Invalid request parameters", 401: "Missing or invalid authentication" },
    });
  }
}
