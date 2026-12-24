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
export class NativeCrashBridge {
  constructor(module: unknown);
  install(): Promise<boolean>;
  uninstall(): Promise<boolean>;
}
export function installGlobalHandlers(
  client: Client,
  host?: any,
  bridge?: NativeCrashBridge,
): () => void;
export function installExpo(
  options: Options,
  host?: any,
  bridge?: NativeCrashBridge,
): { client: Client; uninstall: () => void };
