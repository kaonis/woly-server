// Generated from the OpenAPI spec. Do not edit.
import type { paths } from '../schema';
import type { CancelablePromise } from '../core/CancelablePromise';
import { OpenAPI } from '../core/OpenAPI';
import { request } from '../core/request';

export class NodesService {
  /**
   * List all nodes
   * Retrieve a list of all registered nodes with connection status
   */
  public static getApiNodes(): CancelablePromise<paths["/api/nodes"]["get"]["responses"][200]["content"]["application/json"]> {
    return request(OpenAPI, {
      method: "GET",
      url: "/api/nodes",
      errors: { 401: "Missing or invalid authentication", 403: "Authenticated but not authorized for this operation", 500: "Internal server error" },
    });
  }

  /**
   * Get node by ID
   * Retrieve detailed information about a specific node
   */
  public static getApiNodes1(id: Required<NonNullable<paths["/api/nodes/{id}"]["get"]["parameters"]["path"]>>["id"]): CancelablePromise<paths["/api/nodes/{id}"]["get"]["responses"][200]["content"]["application/json"]> {
    return request(OpenAPI, {
      method: "GET",
      url: "/api/nodes/{id}",
      path: { ["id"]: id },
      errors: { 401: "Missing or invalid authentication", 403: "Authenticated but not authorized for this operation", 404: "Resource not found", 500: "Internal server error" },
    });
  }

  /**
   * Check node health
   * Get detailed health status of a specific node
   */
  public static getApiNodesHealth(id: Required<NonNullable<paths["/api/nodes/{id}/health"]["get"]["parameters"]["path"]>>["id"]): CancelablePromise<paths["/api/nodes/{id}/health"]["get"]["responses"][200]["content"]["application/json"]> {
    return request(OpenAPI, {
      method: "GET",
      url: "/api/nodes/{id}/health",
      path: { ["id"]: id },
      errors: { 401: "Missing or invalid authentication", 403: "Authenticated but not authorized for this operation", 404: "Resource not found", 500: "Internal server error" },
    });
  }
}
