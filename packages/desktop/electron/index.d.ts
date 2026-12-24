export type Options = {
  endpoint: string;
  intakeToken: string;
  timeoutMs?: number;
  fetch?: (url: string, init: any) => Promise<{ ok: boolean }>;
};
export type Feedback = {
  kind: "bug" | "feature";
  title: string;
  description: string;
  context?: unknown;
  includeScreenshot?: boolean;
};
export interface Client {
  captureError(error: unknown, context?: unknown): Promise<boolean>;
  submitBug(
    title: string,
    description: string,
    context?: unknown,
    png?: string,
  ): Promise<boolean>;
  submitFeatureRequest(
    title: string,
    description: string,
    context?: unknown,
    png?: string,
  ): Promise<boolean>;
}
export function createClient(options: Options): Client;
export function redactValue(value: unknown): unknown;
export function redactHeaders(value: unknown): unknown;
export function redactString(value: string): string;
export function submitFeedbackWithScreenshot(
  client: Client,
  feedback: Feedback,
  capture?: () => Promise<string>,
): Promise<boolean>;
export function installMain(
  client: Client,
  options: {
    app: any;
    ipcMain?: any;
    process?: any;
    allowSender?: (event: any) => boolean;
  },
): () => void;
export function exposeBridge(contextBridge: any, ipcRenderer: any): void;
export function installRenderer(win?: any): () => void;
export function submitWindowFeedback(
  client: Client,
  feedback: Feedback,
  window: any,
): Promise<boolean>;
