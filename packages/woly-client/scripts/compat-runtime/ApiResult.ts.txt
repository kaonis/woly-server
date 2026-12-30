/* Compatibility runtime retained from the original client (see THIRD_PARTY_NOTICES.md). */
export type ApiResult = {
    readonly url: string;
    readonly ok: boolean;
    readonly status: number;
    readonly statusText: string;
    readonly body: any;
};
