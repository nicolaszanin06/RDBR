/** Escapa texto que vem dos dados antes de entrar em innerHTML. */
export const esc = (s: unknown) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

export const celular = globalThis.matchMedia?.("(max-width: 800px)");
