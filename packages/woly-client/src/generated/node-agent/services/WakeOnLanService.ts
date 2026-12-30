// Generated from the OpenAPI spec. Do not edit.
import type { paths } from '../schema';
import type { CancelablePromise } from '../core/CancelablePromise';
import { OpenAPI } from '../core/OpenAPI';
import { request } from '../core/request';

export class WakeOnLanService {
  /**
   * Wake up a host using Wake-on-LAN
   * Send a Wake-on-LAN magic packet to the specified host
   */
  public static postHostsWakeup(name: Required<NonNullable<paths["/hosts/wakeup/{name}"]["post"]["parameters"]["path"]>>["name"], verify?: Required<NonNullable<paths["/hosts/wakeup/{name}"]["post"]["parameters"]["query"]>>["verify"], verifyTimeoutMs?: Required<NonNullable<paths["/hosts/wakeup/{name}"]["post"]["parameters"]["query"]>>["verifyTimeoutMs"], verifyPollIntervalMs?: Required<NonNullable<paths["/hosts/wakeup/{name}"]["post"]["parameters"]["query"]>>["verifyPollIntervalMs"], requestBody?: NonNullable<paths["/hosts/wakeup/{name}"]["post"]["requestBody"]>["content"]["application/json"]): CancelablePromise<paths["/hosts/wakeup/{name}"]["post"]["responses"][200]["content"]["application/json"]> {
    return request(OpenAPI, {
      method: "POST",
      url: "/hosts/wakeup/{name}",
      path: { ["name"]: name },
      query: { ["verify"]: verify, ["verifyTimeoutMs"]: verifyTimeoutMs, ["verifyPollIntervalMs"]: verifyPollIntervalMs },
      body: requestBody,
      mediaType: "application/json",
      errors: { 401: "Unauthorized - API key required (when NODE_API_KEY is configured)", 404: "Host not found", 429: "Rate limit exceeded", 500: "Internal server error" },
    });
  }
}
