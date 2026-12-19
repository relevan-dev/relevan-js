import type { CSSProperties } from "react";

/**
 * The look of the Relevan components. Each value is any CSS value and sets one
 * `--relevan-*` custom property. A value that is not set inherits from the host
 * page: the font and the color come from the parent, and borders use
 * `currentColor`.
 */
export interface RelevanTheme {
  /** `--relevan-font`: the CSS `font` shorthand. Defaults to `inherit`. */
  font?: string;
  /** `--relevan-color`: the text color. Defaults to `inherit`. */
  color?: string;
  /** `--relevan-button-background`. Defaults to `transparent`. */
  buttonBackground?: string;
  /** `--relevan-button-color`. Defaults to `inherit`. */
  buttonColor?: string;
  /** `--relevan-button-padding`. Defaults to `0.375em 0.75em`. */
  buttonPadding?: string;
  /** `--relevan-border-color`. Defaults to `currentColor`. */
  borderColor?: string;
  /** `--relevan-border-width`. Defaults to `1px`. */
  borderWidth?: string;
  /** `--relevan-radius`. Defaults to `0.375em`. */
  radius?: string;
  /** `--relevan-menu-background`. Defaults to the `Canvas` system color of the host color scheme. */
  menuBackground?: string;
  /** `--relevan-menu-color`. Defaults to the `CanvasText` system color of the host color scheme. */
  menuColor?: string;
  /** `--relevan-menu-shadow`. Defaults to `none`. */
  menuShadow?: string;
  /** `--relevan-menu-z-index`. Defaults to `10`. */
  menuZIndex?: string;
  /** `--relevan-panel-background`: the background of `<AskAi>`. Defaults to `transparent`. */
  panelBackground?: string;
  /** `--relevan-panel-padding`: the padding of `<AskAi>`. Defaults to `0`. */
  panelPadding?: string;
  /** `--relevan-link-color`: the links of `<AskAi>`. Defaults to the link color of the host page. */
  linkColor?: string;
  /** `--relevan-muted-color`: the notes of `<AskAi>`. Defaults to `inherit` at 70% opacity. */
  mutedColor?: string;
}

/** The custom property of each theme value. */
export const THEME_VARIABLES: Readonly<Record<keyof RelevanTheme, `--relevan-${string}`>> = {
  font: "--relevan-font",
  color: "--relevan-color",
  buttonBackground: "--relevan-button-background",
  buttonColor: "--relevan-button-color",
  buttonPadding: "--relevan-button-padding",
  borderColor: "--relevan-border-color",
  borderWidth: "--relevan-border-width",
  radius: "--relevan-radius",
  menuBackground: "--relevan-menu-background",
  menuColor: "--relevan-menu-color",
  menuShadow: "--relevan-menu-shadow",
  menuZIndex: "--relevan-menu-z-index",
  panelBackground: "--relevan-panel-background",
  panelPadding: "--relevan-panel-padding",
  linkColor: "--relevan-link-color",
  mutedColor: "--relevan-muted-color",
};

/** The stable class names of the Relevan components. A host can style them. */
export const RELEVAN_CLASS_NAMES = {
  askAgent: "relevan-ask-agent",
  askAgentButton: "relevan-ask-agent__button",
  askAgentMenu: "relevan-ask-agent__menu",
  askAgentItem: "relevan-ask-agent__item",
  askAgentLink: "relevan-ask-agent__link",
  askAgentMcp: "relevan-ask-agent__mcp",
  poweredBy: "relevan-powered-by",
  ask: "relevan-ask",
  askLog: "relevan-ask__log",
  askTurn: "relevan-ask__turn",
  askQuestion: "relevan-ask__question",
  askAnswer: "relevan-ask__answer",
  askCitation: "relevan-ask__citation",
  askNote: "relevan-ask__note",
  askSources: "relevan-ask__sources",
  askResults: "relevan-ask__results",
  askListHeading: "relevan-ask__list-heading",
  askRating: "relevan-ask__rating",
  askRatingButton: "relevan-ask__rating-button",
  askForm: "relevan-ask__form",
  askInput: "relevan-ask__input",
  askButton: "relevan-ask__button",
  askReset: "relevan-ask__reset",
  askVisuallyHidden: "relevan-ask__visually-hidden",
} as const;

/** The inline style that sets the custom property of each theme value. */
export function themeStyle(theme: RelevanTheme | undefined): CSSProperties {
  const style: Record<string, string> = {};
  for (const [key, value] of Object.entries(theme ?? {})) {
    if (isThemeKey(key) && typeof value === "string") {
      style[THEME_VARIABLES[key]] = value;
    }
  }
  return style;
}

function isThemeKey(key: string): key is keyof RelevanTheme {
  return Object.hasOwn(THEME_VARIABLES, key);
}

const names = RELEVAN_CLASS_NAMES;

/**
 * The base styles of `<AskYourAgent>`. Most use `:where()`, so they have no
 * specificity, and any host rule on the class names wins. The links of the menu
 * inherit the menu color and font with the specificity of one class. They set no
 * color and no font of their own.
 */
export const ASK_AGENT_CSS = [
  `:where(.${names.askAgent}){position:relative;display:inline-block;font:var(--relevan-font,inherit);color:var(--relevan-color,inherit)}`,
  `:where(.${names.askAgentButton}){font:inherit;color:var(--relevan-button-color,inherit);background:var(--relevan-button-background,transparent);border:var(--relevan-border-width,1px) solid var(--relevan-border-color,currentColor);border-radius:var(--relevan-radius,0.375em);padding:var(--relevan-button-padding,0.375em 0.75em);cursor:pointer}`,
  `:where(.${names.askAgentButton}:disabled){opacity:0.5;cursor:not-allowed}`,
  `:where(.${names.askAgentMenu}){position:absolute;z-index:var(--relevan-menu-z-index,10);inset-block-start:calc(100% + 0.25em);inset-inline-end:0;min-inline-size:100%;box-sizing:border-box;margin:0;padding:0.25em;list-style:none;font:inherit;background:var(--relevan-menu-background,Canvas);color:var(--relevan-menu-color,CanvasText);border:var(--relevan-border-width,1px) solid var(--relevan-border-color,currentColor);border-radius:var(--relevan-radius,0.375em);box-shadow:var(--relevan-menu-shadow,none)}`,
  `:where(.${names.askAgentLink}){display:block;padding:0.375em 0.75em;text-decoration:none;white-space:nowrap;border-radius:var(--relevan-radius,0.375em)}`,
  // One class of specificity, so a host rule on all links (`a { color }`) does not reach into the menu.
  `.${names.askAgentMenu} :where(a,button,input){color:inherit;font:inherit}`,
  // One class of specificity, so a host reset on all buttons (`button { padding: 0 }`) does not reach into the menu.
  `.${names.askAgentMenu} :where(button.${names.askAgentLink}){inline-size:100%;text-align:start;background:transparent;border:0;padding:0.375em 0.75em;cursor:pointer}`,
  `:where(.${names.askAgentMcp}){display:grid;gap:0.375em;padding:0.375em 0.75em;inline-size:18em;max-inline-size:80vw;box-sizing:border-box;white-space:normal}`,
  `:where(.${names.askAgentMcp} input){inline-size:100%;box-sizing:border-box;background:transparent;border:var(--relevan-border-width,1px) solid var(--relevan-border-color,currentColor);border-radius:var(--relevan-radius,0.375em);padding:0.25em 0.5em}`,
  `:where(.${names.askAgentMcp} button){justify-self:start;background:var(--relevan-button-background,transparent);color:var(--relevan-button-color,inherit);border:var(--relevan-border-width,1px) solid var(--relevan-border-color,currentColor);border-radius:var(--relevan-radius,0.375em);padding:0.25em 0.75em;cursor:pointer}`,
  `:where(.${names.askAgentLink}:hover,.${names.askAgentLink}:focus-visible){text-decoration:underline}`,
  `:where(.${names.poweredBy}){color:inherit;font:inherit;font-size:0.75em;opacity:0.7;text-decoration:none}`,
  `:where(li > .${names.poweredBy}){display:block;padding:0.375em 0.75em}`,
].join("\n");

const border = "var(--relevan-border-width,1px) solid var(--relevan-border-color,currentColor)";
const button = `font:inherit;color:var(--relevan-button-color,inherit);background:var(--relevan-button-background,transparent);border:${border};border-radius:var(--relevan-radius,0.375em);padding:var(--relevan-button-padding,0.375em 0.75em);cursor:pointer`;

/**
 * The base styles of `<AskAi>`. They use `:where()`, so they have no
 * specificity, and any host rule on the class names or on links wins.
 */
export const ASK_AI_CSS = [
  `:where(.${names.ask}){display:grid;gap:0.75em;font:var(--relevan-font,inherit);color:var(--relevan-color,inherit);background:var(--relevan-panel-background,transparent);padding:var(--relevan-panel-padding,0);box-sizing:border-box}`,
  `:where(.${names.ask} a){color:var(--relevan-link-color)}`,
  `:where(.${names.askLog}){display:grid;gap:1.25em;margin:0;padding:0;list-style:none}`,
  `:where(.${names.askTurn}){display:grid;gap:0.5em}`,
  `:where(.${names.askQuestion}){margin:0;font-weight:600}`,
  `:where(.${names.askAnswer}){overflow-wrap:anywhere}`,
  `:where(.${names.askAnswer} > :first-child){margin-block-start:0}`,
  `:where(.${names.askAnswer} > :last-child){margin-block-end:0}`,
  `:where(.${names.askAnswer} pre){overflow-x:auto;padding:0.5em;border:${border};border-radius:var(--relevan-radius,0.375em)}`,
  `:where(.${names.askCitation}){font-size:0.75em;line-height:0}`,
  `:where(.${names.askCitation} a){text-decoration:none}`,
  `:where(.${names.askNote}){margin:0;color:var(--relevan-muted-color,inherit);opacity:0.8}`,
  `:where(.${names.askSources},.${names.askResults}){font-size:0.875em}`,
  `:where(.${names.askSources} ol,.${names.askResults} ol){margin:0.25em 0 0;padding-inline-start:1.5em}`,
  `:where(.${names.askListHeading}){margin:0;font-weight:600}`,
  `:where(.${names.askRating}){display:flex;align-items:center;gap:0.375em}`,
  `:where(.${names.askRatingButton}){${button};display:inline-flex;align-items:center;padding:0.25em 0.5em;opacity:0.7}`,
  `:where(.${names.askRatingButton}[aria-pressed="true"]){opacity:1;background:color-mix(in srgb,currentColor 15%,transparent)}`,
  `:where(.${names.askForm}){display:flex;gap:0.5em}`,
  `:where(.${names.askInput}){flex:1;min-inline-size:0;font:inherit;color:inherit;background:transparent;border:${border};border-radius:var(--relevan-radius,0.375em);padding:var(--relevan-button-padding,0.375em 0.75em)}`,
  `:where(.${names.askButton},.${names.askReset}){${button}}`,
  `:where(.${names.askButton}:disabled){opacity:0.5;cursor:not-allowed}`,
  `:where(.${names.askReset}){justify-self:start;font-size:0.875em}`,
  `:where(.${names.askVisuallyHidden}){position:absolute;inline-size:1px;block-size:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}`,
].join("\n");
