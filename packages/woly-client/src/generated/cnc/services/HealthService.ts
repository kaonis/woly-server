// Generated from the OpenAPI spec. Do not edit.
import type { paths } from '../schema';
import type { CancelablePromise } from '../core/CancelablePromise';
import { OpenAPI } from '../core/OpenAPI';
import { request } from '../core/request';

export class HealthService {
  /**
   * Health check endpoint
   * Returns the current health status of the C&C service
   */
  public static getHealth(): CancelablePromise<paths["/health"]["get"]["responses"][200]["content"]["application/json"]> {
    return request(OpenAPI, {
      method: "GET",
      url: "/health",
    });
  }

  /**
   * Root endpoint
   * Returns basic information about the C&C service
   */
  public static get(): CancelablePromise<paths["/"]["get"]["responses"][200]["content"]["application/json"]> {
    return request(OpenAPI, {
      method: "GET",
      url: "/",
    });
  }
}
