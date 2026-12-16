// The styles of the widget, inside its shadow root, so the page's styles do not
// reach in. Each `--relevan-*` custom property inherits through the shadow
// root, so a page themes the widget from its own CSS.

/** The custom properties that theme the widget, with their defaults. */
export const THEME_VARIABLES = {
  "--relevan-font": "inherit",
  "--relevan-color": "#1f2328",
  "--relevan-background": "#ffffff",
  "--relevan-muted-color": "#656d76",
  "--relevan-accent": "#4f46e5",
  "--relevan-accent-color": "#ffffff",
  "--relevan-border-color": "#d0d7de",
  "--relevan-radius": "10px",
  "--relevan-button-background": "#f6f8fa",
  "--relevan-button-color": "inherit",
  "--relevan-mark-background": "#fff3b0",
  "--relevan-mark-color": "inherit",
  "--relevan-active-background": "#eef2ff",
  "--relevan-overlay": "rgb(15 23 42 / 45%)",
  "--relevan-shadow": "0 24px 48px rgb(15 23 42 / 22%)",
  "--relevan-modal-width": "640px",
  "--relevan-z-index": "2147483000",
} as const;

function variable(name: keyof typeof THEME_VARIABLES): string {
  return `var(${name}, ${THEME_VARIABLES[name]})`;
}

export const WIDGET_CSS = `
:host { display: inline-block; font: ${variable("--relevan-font")}; color: ${variable("--relevan-color")}; }
:host([floating]) { position: fixed; right: 20px; bottom: 20px; z-index: ${variable("--relevan-z-index")}; }
[hidden] { display: none !important; }
* { box-sizing: border-box; }
.trigger { display: inline-flex; align-items: center; gap: 8px; min-width: 180px; padding: 7px 10px; font: inherit; color: ${variable("--relevan-button-color")}; background: ${variable("--relevan-button-background")}; border: 1px solid ${variable("--relevan-border-color")}; border-radius: ${variable("--relevan-radius")}; cursor: pointer; }
.trigger:focus-visible, .hit:focus-visible { outline: 2px solid ${variable("--relevan-accent")}; outline-offset: 2px; }
.trigger .label { flex: 1; text-align: left; opacity: 0.75; }
kbd { font: 12px/1.4 ui-monospace, SFMono-Regular, Menlo, monospace; padding: 1px 5px; border: 1px solid ${variable("--relevan-border-color")}; border-radius: 5px; opacity: 0.8; }
svg { width: 16px; height: 16px; flex: none; }
dialog { width: min(${variable("--relevan-modal-width")}, calc(100vw - 32px)); max-height: min(560px, calc(100vh - 96px)); margin: 64px auto auto; padding: 0; display: flex; flex-direction: column; font: inherit; color: ${variable("--relevan-color")}; background: ${variable("--relevan-background")}; border: 1px solid ${variable("--relevan-border-color")}; border-radius: ${variable("--relevan-radius")}; box-shadow: ${variable("--relevan-shadow")}; overflow: hidden; }
dialog:not([open]) { display: none; }
dialog::backdrop { background: ${variable("--relevan-overlay")}; }
.bar { display: flex; align-items: center; gap: 10px; padding: 12px 16px; border-bottom: 1px solid ${variable("--relevan-border-color")}; }
.input { flex: 1; min-width: 0; padding: 4px 0; font: inherit; font-size: 1.05em; color: inherit; background: transparent; border: 0; outline: none; }
.input::-webkit-search-cancel-button { display: none; }
.bar:focus-within { box-shadow: inset 0 -2px 0 ${variable("--relevan-accent")}; }
.close { font: inherit; font-size: 12px; color: ${variable("--relevan-muted-color")}; background: transparent; border: 1px solid ${variable("--relevan-border-color")}; border-radius: 5px; padding: 2px 6px; cursor: pointer; }
.list { margin: 0; padding: 8px; list-style: none; overflow-y: auto; flex: 1; }
.hit { display: block; padding: 10px 12px; color: inherit; text-decoration: none; border-radius: calc(${variable("--relevan-radius")} - 4px); }
.hit[aria-selected="true"] { background: ${variable("--relevan-active-background")}; }
.title { display: block; font-weight: 600; }
.snippet { display: block; margin-top: 2px; font-size: 0.875em; line-height: 1.45; color: ${variable("--relevan-muted-color")}; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
mark { color: ${variable("--relevan-mark-color")}; background: ${variable("--relevan-mark-background")}; border-radius: 2px; }
.status { margin: 0; padding: 24px 16px; text-align: center; color: ${variable("--relevan-muted-color")}; }
.footer { display: flex; justify-content: space-between; gap: 12px; padding: 8px 16px; font-size: 12px; color: ${variable("--relevan-muted-color")}; border-top: 1px solid ${variable("--relevan-border-color")}; }
.footer a { color: inherit; }
`;
