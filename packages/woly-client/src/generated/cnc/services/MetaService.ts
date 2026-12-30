// Generated from the OpenAPI spec. Do not edit.
import type { paths } from '../schema';
import type { CancelablePromise } from '../core/CancelablePromise';
import { OpenAPI } from '../core/OpenAPI';
import { request } from '../core/request';

export class MetaService {
  /**
   * Get CNC capability flags and version metadata
   * Returns a machine-readable capability map so clients can negotiate feature behavior without endpoint probing.
   */
  public static getApiCapabilities(): CancelablePromise<paths["/api/capabilities"]["get"]["responses"][200]["content"]["application/json"]> {
    return request(OpenAPI, {
      method: "GET",
      url: "/api/capabilities",
      errors: { 401: "Missing or invalid authentication", 403: "Authenticated but not authorized for this operation", 500: "Internal server error" },
    });
  }
}
