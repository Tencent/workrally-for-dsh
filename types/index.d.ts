// Public type definitions for `dsh-workrally`.
//
// The runtime module ships as JavaScript (`lib/index.js`, `lib/client.js`).
// These ambient declarations describe the plugin's host-side and client-side
// public entry points, plus a few helpers re-exported from `lib/index.js`.

declare module 'dsh-workrally' {
  /**
   * Cordis plugin context handed to `apply()` by DSH. The plugin touches
   * `webServer`, `connection`, and `connection.authentication` directly;
   * other services are looked up via `ctx.get(name)` and may be absent.
   */
  export interface DshContext {
    get?<T = unknown>(name: string): T | undefined;
    webServer?: unknown;
    connection?: unknown;
    [key: string]: unknown;
  }

  export interface PluginConfig {
    /** Overrides the MCP connection names used by task tracking. */
    serverNames?: string[];
    /**
     * Custom OAuth callback base URL (or full `/workrally/callback` URL) for
     * remote/server DSH deployments, e.g. `https://dsh.example.com`.
     */
    oauthCallbackBaseUrl?: string;
    /** Optional fixed loopback port when using local `127.0.0.1` OAuth callbacks. */
    oauthCallbackPort?: number;
    /** Controls where the OAuth authorize page opens (`auto` | `client` | `server`). */
    oauthOpenMode?: 'auto' | 'client' | 'server';
  }

  /** Plugin identifier declared to DSH / Cordis. */
  export const name: 'dsh-workrally';

  /** Services this plugin injects into the host context. */
  export const inject: readonly ['webServer', 'connection', 'connection.authentication'];

  /** Cordis `apply` entry point; registers routes, MCP and task observers. */
  export function apply(ctx: DshContext, config?: PluginConfig): void | (() => void);

  /** Returns true when the URL is allowed as a gallery media source. */
  export function isAllowedGalleryMediaUrl(url: string): boolean;

  // Re-exports (see `src/index.js`).
  export {
    listGallery,
    rememberGeneration,
    resetGallery,
  } from 'dsh-workrally/gallery';
  export {
    getStudio,
    observeToolResult,
    refreshTasks,
    resetDesk,
  } from 'dsh-workrally/desk';

  const plugin: { name: typeof name; inject: typeof inject; apply: typeof apply };
  export default plugin;
}

declare module 'dsh-workrally/client' {
  /** DSH client-side plugin identifier. */
  export const name: 'dsh-workrally';

  /** Slots / conversation services this client-side plugin relies on. */
  export const inject: readonly ['slots', 'conversation'];

  export const WORKRALLY_PANEL_ID: 'dsh-workrally';
  export const WORKRALLY_TAB_ID: 'dsh-workrally/studio';
  export const WORKRALLY_TAB_KIND: 'dsh-workrally-studio';

  /** Client-side `apply` entry point; mounts the workbench slots. */
  export function apply(ctx: unknown): void;

  const clientPlugin: {
    name: typeof name;
    inject: typeof inject;
    apply: typeof apply;
  };
  export default clientPlugin;
}

declare module 'dsh-workrally/gallery' {
  export function listGallery(sessionId: string): Promise<unknown>;
  export function rememberGeneration(entry: unknown): Promise<void>;
  export function resetGallery(): Promise<void>;
}

declare module 'dsh-workrally/desk' {
  export function getStudio(sessionId: string): Promise<unknown>;
  export function observeToolResult(result: unknown): Promise<void>;
  export function refreshTasks(sessionId: string): Promise<unknown>;
  export function resetDesk(): Promise<void>;
}
