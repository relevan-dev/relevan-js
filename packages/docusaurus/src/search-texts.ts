import { translate } from "@docusaurus/Translate";
import { useMemo } from "react";

// The ids are the ids of the Algolia theme of Docusaurus, so each locale that
// Docusaurus translates for it gets its texts. See getDefaultCodeTranslationMessages.

/** The texts of the button and the modal, in the language of the page. */
export function useTexts(placeholder: string | undefined) {
  return useMemo(
    () => ({
      button: {
        buttonText: translate({ id: "theme.SearchBar.label", message: "Search" }),
        buttonAriaLabel: translate({ id: "theme.SearchBar.label", message: "Search" }),
      },
      placeholder:
        placeholder ?? translate({ id: "theme.SearchModal.placeholder", message: "Search docs" }),
      unavailable: {
        titleText: translate({
          id: "theme.SearchModal.errorScreen.titleText",
          message: "Search is unavailable",
        }),
        helpText: translate({
          id: "theme.SearchModal.errorScreen.helpText",
          message: "Try again in a moment.",
        }),
      },
      modal: {
        noResultsScreen: {
          noResultsText: translate({
            id: "theme.SearchModal.noResultsScreen.noResultsText",
            message: "No results found for",
          }),
          suggestedQueryText: translate({
            id: "theme.SearchModal.noResultsScreen.suggestedQueryText",
            message: "Try searching for",
          }),
        },
        footer: {
          selectText: translate({
            id: "theme.SearchModal.footer.selectText",
            message: "Select",
          }),
          navigateText: translate({
            id: "theme.SearchModal.footer.navigateText",
            message: "Navigate",
          }),
          closeText: translate({ id: "theme.SearchModal.footer.closeText", message: "Close" }),
        },
      },
    }),
    [placeholder],
  );
}
