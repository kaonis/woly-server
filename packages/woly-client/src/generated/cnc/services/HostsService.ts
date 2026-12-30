// Generated from the OpenAPI spec. Do not edit.
import type { paths } from '../schema';
import type { CancelablePromise } from '../core/CancelablePromise';
import { OpenAPI } from '../core/OpenAPI';
import { request } from '../core/request';

export class HostsService {
  /**
   * Get all aggregated hosts
   * Retrieve all hosts from all nodes with optional filtering by node ID
   */
  public static getApiHosts(nodeId?: Required<NonNullable<paths["/api/hosts"]["get"]["parameters"]["query"]>>["nodeId"]): CancelablePromise<paths["/api/hosts"]["get"]["responses"][200]["content"]["application/json"]> {
    return request(OpenAPI, {
      method: "GET",
      url: "/api/hosts",
      query: { ["nodeId"]: nodeId },
      errors: { 304: "Not Modified (If-None-Match matched current ETag)", 401: "Missing or invalid authentication", 500: "Internal server error" },
    });
  }

  /**
   * Get host by fully qualified name
   * Retrieve detailed information about a specific host using its FQN (hostname@location)
   */
  public static getApiHosts1(fqn: Required<NonNullable<paths["/api/hosts/{fqn}"]["get"]["parameters"]["path"]>>["fqn"]): CancelablePromise<paths["/api/hosts/{fqn}"]["get"]["responses"][200]["content"]["application/json"]> {
    return request(OpenAPI, {
      method: "GET",
      url: "/api/hosts/{fqn}",
      path: { ["fqn"]: fqn },
      errors: { 401: "Missing or invalid authentication", 404: "Resource not found", 500: "Internal server error" },
    });
  }

  /**
   * Update host information
   * Update a host's properties via its managing node
   */
  public static putApiHosts(fqn: Required<NonNullable<paths["/api/hosts/{fqn}"]["put"]["parameters"]["path"]>>["fqn"], requestBody: NonNullable<paths["/api/hosts/{fqn}"]["put"]["requestBody"]>["content"]["application/json"], idempotencyKey?: Required<NonNullable<paths["/api/hosts/{fqn}"]["put"]["parameters"]["header"]>>["Idempotency-Key"]): CancelablePromise<paths["/api/hosts/{fqn}"]["put"]["responses"][200]["content"]["application/json"]> {
    return request(OpenAPI, {
      method: "PUT",
      url: "/api/hosts/{fqn}",
      path: { ["fqn"]: fqn },
      headers: { ["Idempotency-Key"]: idempotencyKey },
      body: requestBody,
      mediaType: "application/json",
      errors: { 401: "Missing or invalid authentication", 404: "Resource not found", 500: "Internal server error", 503: "Service unavailable (e.g., node offline)", 504: "Command timeout" },
    });
  }

  /**
   * Delete a host
   * Remove a host from its managing node
   */
  public static deleteApiHosts(fqn: Required<NonNullable<paths["/api/hosts/{fqn}"]["delete"]["parameters"]["path"]>>["fqn"], idempotencyKey?: Required<NonNullable<paths["/api/hosts/{fqn}"]["delete"]["parameters"]["header"]>>["Idempotency-Key"]): CancelablePromise<paths["/api/hosts/{fqn}"]["delete"]["responses"][200]["content"]["application/json"]> {
    return request(OpenAPI, {
      method: "DELETE",
      url: "/api/hosts/{fqn}",
      path: { ["fqn"]: fqn },
      headers: { ["Idempotency-Key"]: idempotencyKey },
      errors: { 401: "Missing or invalid authentication", 404: "Resource not found", 500: "Internal server error", 503: "Service unavailable (e.g., node offline)", 504: "Command timeout" },
    });
  }

  /**
   * Get host status transition history
   * Returns host awake/asleep transition events for a given time window.
   */
  public static getApiHostsHistory(fqn: Required<NonNullable<paths["/api/hosts/{fqn}/history"]["get"]["parameters"]["path"]>>["fqn"], from?: Required<NonNullable<paths["/api/hosts/{fqn}/history"]["get"]["parameters"]["query"]>>["from"], to?: Required<NonNullable<paths["/api/hosts/{fqn}/history"]["get"]["parameters"]["query"]>>["to"], limit?: Required<NonNullable<paths["/api/hosts/{fqn}/history"]["get"]["parameters"]["query"]>>["limit"]): CancelablePromise<paths["/api/hosts/{fqn}/history"]["get"]["responses"][200]["content"]["application/json"]> {
    return request(OpenAPI, {
      method: "GET",
      url: "/api/hosts/{fqn}/history",
      path: { ["fqn"]: fqn },
      query: { ["from"]: from, ["to"]: to, ["limit"]: limit },
      errors: { 400: "Invalid request parameters", 404: "Resource not found", 500: "Internal server error" },
    });
  }

  /**
   * Get host uptime summary
   * Returns uptime analytics over a relative period (for example 7d).
   */
  public static getApiHostsUptime(fqn: Required<NonNullable<paths["/api/hosts/{fqn}/uptime"]["get"]["parameters"]["path"]>>["fqn"], period?: Required<NonNullable<paths["/api/hosts/{fqn}/uptime"]["get"]["parameters"]["query"]>>["period"]): CancelablePromise<paths["/api/hosts/{fqn}/uptime"]["get"]["responses"][200]["content"]["application/json"]> {
    return request(OpenAPI, {
      method: "GET",
      url: "/api/hosts/{fqn}/uptime",
      path: { ["fqn"]: fqn },
      query: { ["period"]: period },
      errors: { 400: "Invalid request parameters", 404: "Resource not found", 500: "Internal server error" },
    });
  }

  /**
   * Wake up a host using Wake-on-LAN
   * Send a Wake-on-LAN magic packet to the specified host via its managing node
   */
  public static postApiHostsWakeup(fqn: Required<NonNullable<paths["/api/hosts/wakeup/{fqn}"]["post"]["parameters"]["path"]>>["fqn"], idempotencyKey?: Required<NonNullable<paths["/api/hosts/wakeup/{fqn}"]["post"]["parameters"]["header"]>>["Idempotency-Key"], requestBody?: NonNullable<paths["/api/hosts/wakeup/{fqn}"]["post"]["requestBody"]>["content"]["application/json"]): CancelablePromise<paths["/api/hosts/wakeup/{fqn}"]["post"]["responses"][200]["content"]["application/json"]> {
    return request(OpenAPI, {
      method: "POST",
      url: "/api/hosts/wakeup/{fqn}",
      path: { ["fqn"]: fqn },
      headers: { ["Idempotency-Key"]: idempotencyKey },
      body: requestBody,
      mediaType: "application/json",
      errors: { 401: "Missing or invalid authentication", 404: "Resource not found", 503: "Service unavailable (e.g., node offline)", 504: "Command timeout" },
    });
  }

  /**
   * Put a host to sleep via its managing node
   * Dispatches a remote sleep (suspend) command through the host's managing node.
   */
  public static postApiHostsSleep(fqn: Required<NonNullable<paths["/api/hosts/{fqn}/sleep"]["post"]["parameters"]["path"]>>["fqn"], requestBody: NonNullable<paths["/api/hosts/{fqn}/sleep"]["post"]["requestBody"]>["content"]["application/json"], idempotencyKey?: Required<NonNullable<paths["/api/hosts/{fqn}/sleep"]["post"]["parameters"]["header"]>>["Idempotency-Key"]): CancelablePromise<paths["/api/hosts/{fqn}/sleep"]["post"]["responses"][200]["content"]["application/json"]> {
    return request(OpenAPI, {
      method: "POST",
      url: "/api/hosts/{fqn}/sleep",
      path: { ["fqn"]: fqn },
      headers: { ["Idempotency-Key"]: idempotencyKey },
      body: requestBody,
      mediaType: "application/json",
      errors: { 400: "Invalid request parameters", 401: "Missing or invalid authentication", 404: "Resource not found", 503: "Service unavailable (e.g., node offline)", 504: "Command timeout" },
    });
  }

  /**
   * Shut down a host via its managing node
   * Dispatches a remote shutdown command through the host's managing node.
   */
  public static postApiHostsShutdown(fqn: Required<NonNullable<paths["/api/hosts/{fqn}/shutdown"]["post"]["parameters"]["path"]>>["fqn"], requestBody: NonNullable<paths["/api/hosts/{fqn}/shutdown"]["post"]["requestBody"]>["content"]["application/json"], idempotencyKey?: Required<NonNullable<paths["/api/hosts/{fqn}/shutdown"]["post"]["parameters"]["header"]>>["Idempotency-Key"]): CancelablePromise<paths["/api/hosts/{fqn}/shutdown"]["post"]["responses"][200]["content"]["application/json"]> {
    return request(OpenAPI, {
      method: "POST",
      url: "/api/hosts/{fqn}/shutdown",
      path: { ["fqn"]: fqn },
      headers: { ["Idempotency-Key"]: idempotencyKey },
      body: requestBody,
      mediaType: "application/json",
      errors: { 400: "Invalid request parameters", 401: "Missing or invalid authentication", 404: "Resource not found", 503: "Service unavailable (e.g., node offline)", 504: "Command timeout" },
    });
  }

  /**
   * Ping a host via its managing node agent
   * Executes ICMP reachability from the node agent (not from the mobile app) and returns a normalized ping result.
   */
  public static getApiHostsPing(fqn: Required<NonNullable<paths["/api/hosts/ping/{fqn}"]["get"]["parameters"]["path"]>>["fqn"]): CancelablePromise<paths["/api/hosts/ping/{fqn}"]["get"]["responses"][200]["content"]["application/json"]> {
    return request(OpenAPI, {
      method: "GET",
      url: "/api/hosts/ping/{fqn}",
      path: { ["fqn"]: fqn },
      errors: { 401: "Missing or invalid authentication", 404: "Resource not found", 500: "Internal server error", 503: "Service unavailable (e.g., node offline)", 504: "Command timeout" },
    });
  }

  /**
   * Trigger immediate host discovery scan across connected nodes
   * Dispatches scan commands to connected nodes and returns a normalized command lifecycle payload.
   */
  public static postApiHostsScan(): CancelablePromise<paths["/api/hosts/scan"]["post"]["responses"][200]["content"]["application/json"]> {
    return request(OpenAPI, {
      method: "POST",
      url: "/api/hosts/scan",
      errors: { 401: "Missing or invalid authentication", 409: "One or more node scans are already in progress", 500: "Internal server error", 503: "Service unavailable (e.g., node offline)", 504: "Command timeout" },
    });
  }

  /**
   * Get latest host port-scan payload
   * Returns a mobile-compatible host port-scan payload shape for CNC mode.
   * If a fresh scan is not available, a node-side probe is executed.
   *
   */
  public static getApiHostsPorts(fqn: Required<NonNullable<paths["/api/hosts/ports/{fqn}"]["get"]["parameters"]["path"]>>["fqn"]): CancelablePromise<paths["/api/hosts/ports/{fqn}"]["get"]["responses"][200]["content"]["application/json"]> {
    return request(OpenAPI, {
      method: "GET",
      url: "/api/hosts/ports/{fqn}",
      path: { ["fqn"]: fqn },
      errors: { 401: "Missing or invalid authentication", 404: "Resource not found", 500: "Internal server error" },
    });
  }

  /**
   * Trigger host-side scan operation and return compatible port payload
   * Dispatches a node-side TCP scan for the host's managing node and returns
   * a mobile-compatible port payload shape including discovered open TCP ports.
   *
   */
  public static getApiHostsScanPorts(fqn: Required<NonNullable<paths["/api/hosts/scan-ports/{fqn}"]["get"]["parameters"]["path"]>>["fqn"]): CancelablePromise<paths["/api/hosts/scan-ports/{fqn}"]["get"]["responses"][200]["content"]["application/json"]> {
    return request(OpenAPI, {
      method: "GET",
      url: "/api/hosts/scan-ports/{fqn}",
      path: { ["fqn"]: fqn },
      errors: { 401: "Missing or invalid authentication", 404: "Resource not found", 409: "Scan already in progress on target node", 500: "Internal server error", 503: "Service unavailable (e.g., node offline)", 504: "Command timeout" },
    });
  }

  /**
   * List potential duplicate-host merge candidates
   */
  public static getApiHostsMergeCandidates(): CancelablePromise<any> {
    return request(OpenAPI, {
      method: "GET",
      url: "/api/hosts/merge-candidates",
    });
  }

  /**
   * Associate an additional MAC address with a host
   */
  public static putApiHostsMergeMac(fqn: Required<NonNullable<paths["/api/hosts/{fqn}/merge-mac"]["put"]["parameters"]["path"]>>["fqn"], requestBody: NonNullable<paths["/api/hosts/{fqn}/merge-mac"]["put"]["requestBody"]>["content"]["application/json"], idempotencyKey?: Required<NonNullable<paths["/api/hosts/{fqn}/merge-mac"]["put"]["parameters"]["header"]>>["Idempotency-Key"]): CancelablePromise<paths["/api/hosts/{fqn}/merge-mac"]["put"]["responses"][200]["content"]["application/json"]> {
    return request(OpenAPI, {
      method: "PUT",
      url: "/api/hosts/{fqn}/merge-mac",
      path: { ["fqn"]: fqn },
      headers: { ["Idempotency-Key"]: idempotencyKey },
      body: requestBody,
      mediaType: "application/json",
      errors: { 400: "Invalid request parameters", 401: "Missing or invalid authentication", 404: "Resource not found", 500: "Internal server error" },
    });
  }

  /**
   * Remove a merged MAC association from a host (undo)
   */
  public static deleteApiHostsMergeMac(fqn: Required<NonNullable<paths["/api/hosts/{fqn}/merge-mac/{mac}"]["delete"]["parameters"]["path"]>>["fqn"], mac: Required<NonNullable<paths["/api/hosts/{fqn}/merge-mac/{mac}"]["delete"]["parameters"]["path"]>>["mac"], idempotencyKey?: Required<NonNullable<paths["/api/hosts/{fqn}/merge-mac/{mac}"]["delete"]["parameters"]["header"]>>["Idempotency-Key"]): CancelablePromise<paths["/api/hosts/{fqn}/merge-mac/{mac}"]["delete"]["responses"][200]["content"]["application/json"]> {
    return request(OpenAPI, {
      method: "DELETE",
      url: "/api/hosts/{fqn}/merge-mac/{mac}",
      path: { ["fqn"]: fqn, ["mac"]: mac },
      headers: { ["Idempotency-Key"]: idempotencyKey },
      errors: { 400: "Invalid request parameters", 401: "Missing or invalid authentication", 404: "Resource not found", 500: "Internal server error" },
    });
  }

  /**
   * Get MAC address vendor information
   * Look up the manufacturer/vendor of a network device by MAC address.
   * Results are cached for 24 hours to minimize external API calls.
   * The external macvendors.com API is rate-limited to one request per second.
   *
   */
  public static getApiHostsMacVendor(mac: Required<NonNullable<paths["/api/hosts/mac-vendor/{mac}"]["get"]["parameters"]["path"]>>["mac"]): CancelablePromise<paths["/api/hosts/mac-vendor/{mac}"]["get"]["responses"][200]["content"]["application/json"]> {
    return request(OpenAPI, {
      method: "GET",
      url: "/api/hosts/mac-vendor/{mac}",
      path: { ["mac"]: mac },
      errors: { 400: "Bad request - MAC address missing or invalid format", 401: "Missing or invalid authentication", 429: "Rate limit exceeded - wait before retrying", 500: "Internal server error" },
    });
  }

  /**
   * List wake schedules across all hosts
   */
  public static getApiSchedules(enabled?: Required<NonNullable<paths["/api/schedules"]["get"]["parameters"]["query"]>>["enabled"], nodeId?: Required<NonNullable<paths["/api/schedules"]["get"]["parameters"]["query"]>>["nodeId"]): CancelablePromise<paths["/api/schedules"]["get"]["responses"][200]["content"]["application/json"]> {
    return request(OpenAPI, {
      method: "GET",
      url: "/api/schedules",
      query: { ["enabled"]: enabled, ["nodeId"]: nodeId },
      errors: { 304: "Not Modified (If-None-Match matched current ETag)", 400: "Invalid request parameters", 401: "Missing or invalid authentication" },
    });
  }

  /**
   * Get wake schedule by id
   */
  public static getApiSchedules1(id: Required<NonNullable<paths["/api/schedules/{id}"]["get"]["parameters"]["path"]>>["id"]): CancelablePromise<paths["/api/schedules/{id}"]["get"]["responses"][200]["content"]["application/json"]> {
    return request(OpenAPI, {
      method: "GET",
      url: "/api/schedules/{id}",
      path: { ["id"]: id },
      errors: { 401: "Missing or invalid authentication", 404: "Resource not found" },
    });
  }

  /**
   * List wake schedules for a host
   */
  public static getApiHostsSchedules(fqn: Required<NonNullable<paths["/api/hosts/{fqn}/schedules"]["get"]["parameters"]["path"]>>["fqn"]): CancelablePromise<paths["/api/hosts/{fqn}/schedules"]["get"]["responses"][200]["content"]["application/json"]> {
    return request(OpenAPI, {
      method: "GET",
      url: "/api/hosts/{fqn}/schedules",
      path: { ["fqn"]: fqn },
      errors: { 401: "Missing or invalid authentication", 404: "Resource not found" },
    });
  }

  /**
   * Create a wake schedule for a host
   */
  public static postApiHostsSchedules(fqn: Required<NonNullable<paths["/api/hosts/{fqn}/schedules"]["post"]["parameters"]["path"]>>["fqn"], requestBody: NonNullable<paths["/api/hosts/{fqn}/schedules"]["post"]["requestBody"]>["content"]["application/json"]): CancelablePromise<paths["/api/hosts/{fqn}/schedules"]["post"]["responses"][201]["content"]["application/json"]> {
    return request(OpenAPI, {
      method: "POST",
      url: "/api/hosts/{fqn}/schedules",
      path: { ["fqn"]: fqn },
      body: requestBody,
      mediaType: "application/json",
      errors: { 400: "Invalid request parameters", 401: "Missing or invalid authentication", 404: "Resource not found" },
    });
  }

  /**
   * Update wake schedule by id
   */
  public static putApiHostsSchedules(id: Required<NonNullable<paths["/api/hosts/schedules/{id}"]["put"]["parameters"]["path"]>>["id"], requestBody: NonNullable<paths["/api/hosts/schedules/{id}"]["put"]["requestBody"]>["content"]["application/json"]): CancelablePromise<paths["/api/hosts/schedules/{id}"]["put"]["responses"][200]["content"]["application/json"]> {
    return request(OpenAPI, {
      method: "PUT",
      url: "/api/hosts/schedules/{id}",
      path: { ["id"]: id },
      body: requestBody,
      mediaType: "application/json",
      errors: { 400: "Invalid request parameters", 401: "Missing or invalid authentication", 404: "Resource not found" },
    });
  }

  /**
   * Delete wake schedule by id
   */
  public static deleteApiHostsSchedules(id: Required<NonNullable<paths["/api/hosts/schedules/{id}"]["delete"]["parameters"]["path"]>>["id"]): CancelablePromise<paths["/api/hosts/schedules/{id}"]["delete"]["responses"][200]["content"]["application/json"]> {
    return request(OpenAPI, {
      method: "DELETE",
      url: "/api/hosts/schedules/{id}",
      path: { ["id"]: id },
      errors: { 401: "Missing or invalid authentication", 404: "Resource not found" },
    });
  }
}
