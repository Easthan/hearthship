// Just enough Node typings for the headless runner (src/game/headless.ts), so the mockups don't
// need @types/node. Node 26 runs the .ts files directly (type stripping).

declare module "node:fs" {
  export function writeFileSync(path: string | URL, data: string): void;
  export function mkdirSync(path: string | URL, opts?: { recursive?: boolean }): void;
}
declare module "node:os" {
  export function availableParallelism(): number;
}
declare module "node:worker_threads" {
  export const isMainThread: boolean;
  export const workerData: unknown;
  export const parentPort: { postMessage(v: unknown): void } | null;
  export class Worker {
    constructor(url: URL, opts?: { workerData?: unknown });
    on(ev: "message", f: (v: unknown) => void): this;
    on(ev: "error", f: (e: Error) => void): this;
    on(ev: "exit", f: (code: number) => void): this;
  }
}
declare const process: {
  argv: string[];
  exit(code?: number): never;
  stdout: { write(s: string): boolean };
};
