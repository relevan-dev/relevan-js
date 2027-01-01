import "@docsearch/css/dist/style.css";
import "./styles.css";
import type { DocSearchModal as DocSearchModalComponent } from "@docsearch/react/modal";

import { DocSearchButton } from "@docsearch/react/button";
import { useDocSearchKeyboardEvents } from "@docsearch/react/useDocSearchKeyboardEvents";
import { useActivePluginAndVersion, useAllDocsData } from "@docusaurus/plugin-content-docs/client";
import { useHistory } from "@docusaurus/router";
import useDocusaurusContext from "@docusaurus/useDocusaurusContext";
import {
  type DocSearchHitComponentProps,
  type RelevanDocSearchProps,
  relevanDocSearchProps,
} from "@relevan-dev/react";
import { type MouseEvent, type ReactNode, useCallback, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { contextualFilters } from "../../contextual-filters.js";
import { mapDocusaurusHit, siteHosts } from "../../hit.js";
import { useSearchClient } from "../../search-client.js";
import { useTexts } from "../../search-texts.js";
import { parseThemeConfig } from "../../theme-config.js";
import { UNAVAILABLE_CLASS, UnavailableNotice } from "../../unavailable-notice.js";

type Modal = typeof DocSearchModalComponent;

let modalImport: Promise<{ DocSearchModal: Modal }> | undefined;

/** Loads the modal once, on the first open or when the pointer or the focus reaches the button. */
async function importModal(): Promise<Modal> {
  modalImport ??= import("@docsearch/react/modal");
  const { DocSearchModal } = await modalImport;
  return DocSearchModal;
}

function isPlainClick(event: MouseEvent): boolean {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

/** A path on this site opens through the router, with no page load. Any other URL loads. */
function useOpen() {
  const history = useHistory();
  return useCallback(
    (url: string) => {
      if (url.startsWith("/") && !url.startsWith("//")) {
        history.push(url);
      } else {
        window.location.assign(url);
      }
    },
    [history],
  );
}

function useFilters(enabled: boolean) {
  const { i18n } = useDocusaurusContext();
  const docs = useAllDocsData();
  const active = useActivePluginAndVersion();
  const pluginId = active?.activePlugin.pluginId;
  const versionName = active?.activeVersion?.name;
  return useMemo(() => {
    if (!enabled) {
      return [];
    }
    return contextualFilters({
      locale: i18n.currentLocale,
      locales: i18n.locales,
      docs,
      active:
        pluginId === undefined || versionName === undefined ? undefined : { pluginId, versionName },
    });
  }, [enabled, i18n.currentLocale, i18n.locales, docs, pluginId, versionName]);
}

/**
 * The result link of the modal. The adapter's link sends the click. A plain
 * click on a path of this site then opens through the router and closes the modal.
 */
function useHitComponent(
  HitLink: RelevanDocSearchProps["hitComponent"],
  leave: (url: string) => void,
) {
  return useCallback(
    ({ hit, children }: DocSearchHitComponentProps) => (
      <span
        style={{ display: "contents" }}
        onClick={(event) => {
          if (event.defaultPrevented || !isPlainClick(event) || !hit.url.startsWith("/")) {
            return;
          }
          event.preventDefault();
          leave(hit.url);
        }}
      >
        <HitLink hit={hit}>{children}</HitLink>
      </span>
    ),
    [HitLink, leave],
  );
}

/**
 * The search button of the navbar, and the DocSearch modal that searches the
 * Relevan index of the site. A picked result sends a click to Relevan.
 */
export default function SearchBar(): ReactNode {
  const { siteConfig } = useDocusaurusContext();
  const config = useMemo(
    () => parseThemeConfig(siteConfig.themeConfig["relevan"]),
    [siteConfig.themeConfig],
  );
  const { client, unavailable } = useSearchClient(config);
  const texts = useTexts(config.placeholder);
  const filters = useFilters(config.contextualSearch);
  const open = useOpen();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [modal, setModal] = useState<Modal | undefined>(undefined);
  const [modalRoot, setModalRoot] = useState<HTMLDivElement | null>(null);

  const preload = useCallback(() => {
    async function load() {
      const loaded = await importModal();
      setModal(() => loaded);
    }
    void load();
  }, []);

  const show = useCallback(() => {
    preload();
    setIsOpen(true);
  }, [preload]);

  // Escape or a click outside the modal: focus goes back to the search button.
  const close = useCallback(() => {
    setIsOpen(false);
    buttonRef.current?.focus();
  }, []);

  // A picked result: the modal closes and the page of the result opens.
  const leave = useCallback(
    (url: string) => {
      setIsOpen(false);
      open(url);
    },
    [open],
  );

  const docSearchProps = useMemo(
    () =>
      relevanDocSearchProps({
        client,
        mapHit: (hit) => mapDocusaurusHit(hit, siteHosts(siteConfig.url, window.location.host)),
        navigate: leave,
        poweredBy: true,
        ...(filters.length === 0 ? {} : { request: { filters } }),
      }),
    [client, filters, siteConfig.url, leave],
  );
  const hitComponent = useHitComponent(docSearchProps.hitComponent, leave);

  useDocSearchKeyboardEvents({
    isOpen,
    onOpen: show,
    onClose: close,
    isAskAiActive: false,
    onAskAiToggle: () => {
      // Ask AI is not in this version of the theme.
    },
  });

  const DocSearchModal = modal;
  return (
    <>
      <DocSearchButton
        ref={buttonRef}
        onClick={show}
        onPointerEnter={preload}
        onFocus={preload}
        translations={texts.button}
      />
      {isOpen && DocSearchModal !== undefined
        ? createPortal(
            <div ref={setModalRoot} className={unavailable ? UNAVAILABLE_CLASS : undefined}>
              <DocSearchModal
                {...docSearchProps}
                hitComponent={hitComponent}
                initialScrollY={window.scrollY}
                onClose={close}
                placeholder={texts.placeholder}
                translations={texts.modal}
              />
            </div>,
            document.body,
          )
        : null}
      <UnavailableNotice root={modalRoot} active={unavailable} {...texts.unavailable} />
    </>
  );
}
