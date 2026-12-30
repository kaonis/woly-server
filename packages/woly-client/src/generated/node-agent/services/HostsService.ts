// Generated from the OpenAPI spec. Do not edit.
import type { paths } from '../schema';
import type { CancelablePromise } from '../core/CancelablePromise';
import { OpenAPI } from '../core/OpenAPI';
import { request } from '../core/request';

export class HostsService {
  /**
   * Get all hosts
   * Retrieve a list of all network hosts (both discovered and manually added)
   */
  public static getHosts(): CancelablePromise<paths["/hosts"]["get"]["responses"][200]["content"]["application/json"]> {
    return request(OpenAPI, {
      method: "GET",
      url: "/hosts",
      errors: { 401: "Unauthorized - API key required (when NODE_API_KEY is configured)", 500: "Internal server error" },
    });
  }

  /**
   * Add a new host manually
   * Manually add a host to the database (not discovered automatically)
   */
  public static postHosts(requestBody: NonNullable<paths["/hosts"]["post"]["requestBody"]>["content"]["application/json"]): CancelablePromise<paths["/hosts"]["post"]["responses"][201]["content"]["application/json"]> {
    return request(OpenAPI, {
      method: "POST",
      url: "/hosts",
      body: requestBody,
      mediaType: "application/json",
      errors: { 400: "Invalid request parameters", 401: "Unauthorized - API key required (when NODE_API_KEY is configured)", 429: "Rate limit exceeded", 500: "Internal server error" },
    });
  }

  /**
   * Get a specific host by name
   * Retrieve detailed information about a single host
   */
  public static getHosts1(name: Required<NonNullable<paths["/hosts/{name}"]["get"]["parameters"]["path"]>>["name"]): CancelablePromise<paths["/hosts/{name}"]["get"]["responses"][200]["content"]["application/json"]> {
    return request(OpenAPI, {
      method: "GET",
      url: "/hosts/{name}",
      path: { ["name"]: name },
      errors: { 401: "Unauthorized - API key required (when NODE_API_KEY is configured)", 404: "Host not found", 500: "Internal server error" },
    });
  }

  /**
   * Update host properties
   * Update host name, MAC address, or IP address
   */
  public static putHosts(name: Required<NonNullable<paths["/hosts/{name}"]["put"]["parameters"]["path"]>>["name"], requestBody: NonNullable<paths["/hosts/{name}"]["put"]["requestBody"]>["content"]["application/json"]): CancelablePromise<paths["/hosts/{name}"]["put"]["responses"][200]["content"]["application/json"]> {
    return request(OpenAPI, {
      method: "PUT",
      url: "/hosts/{name}",
      path: { ["name"]: name },
      body: requestBody,
      mediaType: "application/json",
      errors: { 404: "Host not found", 409: "Conflict (duplicate name/mac/ip)" },
    });
  }

  /**
   * Delete a host
   * Remove host from local database
   */
  public static deleteHosts(name: Required<NonNullable<paths["/hosts/{name}"]["delete"]["parameters"]["path"]>>["name"]): CancelablePromise<any> {
    return request(OpenAPI, {
      method: "DELETE",
      url: "/hosts/{name}",
      path: { ["name"]: name },
      errors: { 404: "Host not found" },
    });
  }

  /**
   * List potential duplicate-host merge candidates
   */
  public static getHostsMergeCandidates(): CancelablePromise<any> {
    return request(OpenAPI, {
      method: "GET",
      url: "/hosts/merge-candidates",
    });
  }

  /**
   * Associate an additional MAC address with a host
   */
  public static putHostsMergeMac(name: Required<NonNullable<paths["/hosts/{name}/merge-mac"]["put"]["parameters"]["path"]>>["name"], requestBody: NonNullable<paths["/hosts/{name}/merge-mac"]["put"]["requestBody"]>["content"]["application/json"]): CancelablePromise<paths["/hosts/{name}/merge-mac"]["put"]["responses"][200]["content"]["application/json"]> {
    return request(OpenAPI, {
      method: "PUT",
      url: "/hosts/{name}/merge-mac",
      path: { ["name"]: name },
      body: requestBody,
      mediaType: "application/json",
      errors: { 400: "Invalid request parameters", 404: "Host not found", 409: "Conflict (duplicate name/mac/ip)" },
    });
  }

  /**
   * Remove a merged MAC association from a host (undo)
   */
  public static deleteHostsMergeMac(name: Required<NonNullable<paths["/hosts/{name}/merge-mac/{mac}"]["delete"]["parameters"]["path"]>>["name"], mac: Required<NonNullable<paths["/hosts/{name}/merge-mac/{mac}"]["delete"]["parameters"]["path"]>>["mac"]): CancelablePromise<paths["/hosts/{name}/merge-mac/{mac}"]["delete"]["responses"][200]["content"]["application/json"]> {
    return request(OpenAPI, {
      method: "DELETE",
      url: "/hosts/{name}/merge-mac/{mac}",
      path: { ["name"]: name, ["mac"]: mac },
      errors: { 400: "Invalid request parameters", 404: "Host not found" },
    });
  }

  /**
   * Get MAC address vendor information
   * Look up the manufacturer/vendor of a network device by MAC address. Results are cached for 24 hours.
   */
  public static getHostsMacVendor(mac: Required<NonNullable<paths["/hosts/mac-vendor/{mac}"]["get"]["parameters"]["path"]>>["mac"]): CancelablePromise<paths["/hosts/mac-vendor/{mac}"]["get"]["responses"][200]["content"]["application/json"]> {
    return request(OpenAPI, {
      method: "GET",
      url: "/hosts/mac-vendor/{mac}",
      path: { ["mac"]: mac },
      errors: { 400: "Invalid request parameters", 401: "Unauthorized - API key required (when NODE_API_KEY is configured)", 429: "Rate limit exceeded (external API or internal throttling)", 500: "Internal server error" },
    });
  }
}
