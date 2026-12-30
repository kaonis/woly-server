// Generated from the OpenAPI spec. Do not edit.
import type { paths } from '../schema';
import type { CancelablePromise } from '../core/CancelablePromise';
import { OpenAPI } from '../core/OpenAPI';
import { request } from '../core/request';

export class AdminService {
  /**
   * Deregister a node
   * Remove a node from the system (admin only)
   */
  public static deleteApiAdminNodes(id: Required<NonNullable<paths["/api/admin/nodes/{id}"]["delete"]["parameters"]["path"]>>["id"]): CancelablePromise<paths["/api/admin/nodes/{id}"]["delete"]["responses"][200]["content"]["application/json"]> {
    return request(OpenAPI, {
      method: "DELETE",
      url: "/api/admin/nodes/{id}",
      path: { ["id"]: id },
      errors: { 401: "Missing or invalid authentication", 404: "Resource not found", 500: "Internal server error" },
    });
  }

  /**
   * Get system statistics
   * Retrieve comprehensive system statistics including nodes, hosts, and WebSocket connections (admin only)
   */
  public static getApiAdminStats(): CancelablePromise<paths["/api/admin/stats"]["get"]["responses"][200]["content"]["application/json"]> {
    return request(OpenAPI, {
      method: "GET",
      url: "/api/admin/stats",
      errors: { 401: "Missing or invalid authentication", 500: "Internal server error" },
    });
  }

  /**
   * List recent command outcomes
   * Retrieve recent command history with optional filtering (admin only)
   */
  public static getApiAdminCommands(limit: Required<NonNullable<paths["/api/admin/commands"]["get"]["parameters"]["query"]>>["limit"] = 50, nodeId?: Required<NonNullable<paths["/api/admin/commands"]["get"]["parameters"]["query"]>>["nodeId"]): CancelablePromise<paths["/api/admin/commands"]["get"]["responses"][200]["content"]["application/json"]> {
    return request(OpenAPI, {
      method: "GET",
      url: "/api/admin/commands",
      query: { ["limit"]: limit, ["nodeId"]: nodeId },
      errors: { 401: "Missing or invalid authentication", 500: "Internal server error" },
    });
  }
}
