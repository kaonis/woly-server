// Generated from the OpenAPI spec. Do not edit.
import type { paths } from '../schema';
import type { CancelablePromise } from '../core/CancelablePromise';
import { OpenAPI } from '../core/OpenAPI';
import { request } from '../core/request';

export class WebhooksService {
  /**
   * Register a webhook endpoint
   * Registers a webhook URL and subscribed event types for host/node lifecycle notifications.
   */
  public static postApiWebhooks(requestBody: NonNullable<paths["/api/webhooks"]["post"]["requestBody"]>["content"]["application/json"]): CancelablePromise<paths["/api/webhooks"]["post"]["responses"][201]["content"]["application/json"]> {
    return request(OpenAPI, {
      method: "POST",
      url: "/api/webhooks",
      body: requestBody,
      mediaType: "application/json",
      errors: { 400: "Invalid request parameters", 401: "Missing or invalid authentication", 500: "Internal server error" },
    });
  }

  /**
   * List configured webhooks
   */
  public static getApiWebhooks(): CancelablePromise<paths["/api/webhooks"]["get"]["responses"][200]["content"]["application/json"]> {
    return request(OpenAPI, {
      method: "GET",
      url: "/api/webhooks",
      errors: { 401: "Missing or invalid authentication", 500: "Internal server error" },
    });
  }

  /**
   * Delete a webhook registration
   */
  public static deleteApiWebhooks(id: Required<NonNullable<paths["/api/webhooks/{id}"]["delete"]["parameters"]["path"]>>["id"]): CancelablePromise<paths["/api/webhooks/{id}"]["delete"]["responses"][200]["content"]["application/json"]> {
    return request(OpenAPI, {
      method: "DELETE",
      url: "/api/webhooks/{id}",
      path: { ["id"]: id },
      errors: { 401: "Missing or invalid authentication", 404: "Resource not found", 500: "Internal server error" },
    });
  }

  /**
   * List webhook delivery attempts for debugging
   */
  public static getApiWebhooksDeliveries(id: Required<NonNullable<paths["/api/webhooks/{id}/deliveries"]["get"]["parameters"]["path"]>>["id"], limit?: Required<NonNullable<paths["/api/webhooks/{id}/deliveries"]["get"]["parameters"]["query"]>>["limit"]): CancelablePromise<paths["/api/webhooks/{id}/deliveries"]["get"]["responses"][200]["content"]["application/json"]> {
    return request(OpenAPI, {
      method: "GET",
      url: "/api/webhooks/{id}/deliveries",
      path: { ["id"]: id },
      query: { ["limit"]: limit },
      errors: { 400: "Invalid request parameters", 401: "Missing or invalid authentication", 404: "Resource not found", 500: "Internal server error" },
    });
  }
}
