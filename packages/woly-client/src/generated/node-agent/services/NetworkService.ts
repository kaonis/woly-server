// Generated from the OpenAPI spec. Do not edit.
import type { paths } from '../schema';
import type { CancelablePromise } from '../core/CancelablePromise';
import { OpenAPI } from '../core/OpenAPI';
import { request } from '../core/request';

export class NetworkService {
  /**
   * Trigger immediate network scan
   * Force an immediate network discovery scan using ARP, ICMP ping, and DNS/NetBIOS lookups. Rate limited to 5 requests per minute.
   */
  public static postHostsScan(): CancelablePromise<paths["/hosts/scan"]["post"]["responses"][200]["content"]["application/json"]> {
    return request(OpenAPI, {
      method: "POST",
      url: "/hosts/scan",
      errors: { 401: "Unauthorized - API key required (when NODE_API_KEY is configured)", 429: "Rate limit exceeded", 500: "Internal server error" },
    });
  }
}
