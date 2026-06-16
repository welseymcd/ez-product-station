export const TRPC_IPC_CHANNEL = "shipping-dashboard:trpc";
export const OPEN_PRINTER_SETTINGS_CHANNEL =
  "shipping-dashboard:open-printer-settings";

export interface TrpcIpcRequest {
  id: string;
  operation: {
    path: string | string[];
    type: "query" | "mutation" | "subscription";
    input: unknown;
  };
}

export interface TrpcIpcOkResponse {
  ok: true;
  result: unknown;
}

export interface TrpcIpcErrorResponse {
  ok: false;
  error: {
    message: string;
    code?: string;
  };
}

export type TrpcIpcResponse = TrpcIpcOkResponse | TrpcIpcErrorResponse;
