"use client";

import {
  type AnswerBlock,
  type AnswerInline,
  type AskResult,
  type AskTurn,
  parseAnswerMarkdown,
} from "@relevan-dev/client/ask";
import { type ReactElement, useMemo } from "react";

import { DEFAULT_ASK_AI_LABELS } from "./ask-labels.js";
import {
  type AnswerLinks,
  answerLinks,
  httpUrl,
  keepUrl,
  type MapAskUrl,
  pageKey,
  resultLinkHandlers,
} from "./ask-links.js";
import { RELEVAN_CLASS_NAMES } from "./theme.js";

// The answer Markdown as React elements. The answer is untrusted text: each
// node becomes an element or a text child, never HTML. A link of the answer
// becomes a link only when ask-links.ts allows its URL. A citation marker [n]
// links to the page of its result. A click on a result's page sends click
// feedback.

type AnswerNode = ReactElement | string | null;

interface RenderContext extends AnswerLinks {
  onResultClick: (result: AskResult) => void;
  mapUrl: MapAskUrl;
  citationLabel: (ref: number, title: string) => string;
}

function renderLink(
  node: Extract<AnswerInline, { type: "link" }>,
  key: number,
  context: RenderContext,
): AnswerNode {
  const children = renderInlines(node.children, context);
  const url = httpUrl(node.url);
  if (url === undefined || !context.origins.has(url.origin)) {
    return <span key={key}>{children}</span>;
  }
  const result = context.byPage.get(pageKey(url));
  return (
    <a
      key={key}
      href={context.mapUrl(url.href)}
      {...(result === undefined ? {} : resultLinkHandlers(result, context.onResultClick))}
    >
      {children}
    </a>
  );
}

function renderCitation(ref: number, key: number, context: RenderContext): AnswerNode {
  const result = context.byRef.get(ref);
  const marker = `[${String(ref)}]`;
  const url = result?.url === null || result?.url === undefined ? undefined : httpUrl(result.url);
  if (result === undefined || url === undefined) {
    return (
      <sup key={key} className={RELEVAN_CLASS_NAMES.askCitation}>
        {marker}
      </sup>
    );
  }
  return (
    <sup key={key} className={RELEVAN_CLASS_NAMES.askCitation}>
      <a
        href={context.mapUrl(url.href)}
        aria-label={context.citationLabel(ref, result.title)}
        title={result.title}
        {...resultLinkHandlers(result, context.onResultClick)}
      >
        {marker}
      </a>
    </sup>
  );
}

function renderInline(node: AnswerInline, key: number, context: RenderContext): AnswerNode {
  switch (node.type) {
    case "text":
      return node.text;
    case "strong":
      return <strong key={key}>{renderInlines(node.children, context)}</strong>;
    case "emphasis":
      return <em key={key}>{renderInlines(node.children, context)}</em>;
    case "code":
      return <code key={key}>{node.text}</code>;
    case "link":
      return renderLink(node, key, context);
    case "citation":
      return renderCitation(node.ref, key, context);
    case "break":
      return <br key={key} />;
    default:
      return null;
  }
}

function renderInlines(nodes: AnswerInline[], context: RenderContext): AnswerNode[] {
  return nodes.map((node, index) => renderInline(node, index, context));
}

const HEADINGS = ["h3", "h4", "h5", "h6"] as const;

/** The blocks of a list item. An item of one paragraph shows its text with no paragraph margins. */
function renderItem(item: AnswerBlock[], context: RenderContext): AnswerNode[] {
  const [only] = item;
  return item.length === 1 && only?.type === "paragraph"
    ? renderInlines(only.children, context)
    : renderBlocks(item, context);
}

function renderList(
  block: Extract<AnswerBlock, { type: "list" }>,
  key: number,
  context: RenderContext,
): AnswerNode {
  const items = block.items.map((item, index) => (
    // oxlint-disable-next-line react/no-array-index-key -- the parsed answer has no ids: the place of an item is its identity as the answer streams
    <li key={index}>{renderItem(item, context)}</li>
  ));
  return block.ordered ? (
    <ol key={key} start={block.start}>
      {items}
    </ol>
  ) : (
    <ul key={key}>{items}</ul>
  );
}

function renderBlock(block: AnswerBlock, key: number, context: RenderContext): AnswerNode {
  switch (block.type) {
    case "paragraph":
      return <p key={key}>{renderInlines(block.children, context)}</p>;
    case "heading": {
      // The panel sits inside the page, so the headings of an answer start at h3.
      const Heading = HEADINGS[Math.min(block.level, HEADINGS.length) - 1] ?? "h6";
      return <Heading key={key}>{renderInlines(block.children, context)}</Heading>;
    }
    case "list":
      return renderList(block, key, context);
    case "code":
      return (
        <pre key={key}>
          <code>{block.text}</code>
        </pre>
      );
    case "quote":
      return <blockquote key={key}>{renderBlocks(block.children, context)}</blockquote>;
    case "rule":
      return <hr key={key} />;
    default:
      return null;
  }
}

function renderBlocks(blocks: AnswerBlock[], context: RenderContext): AnswerNode[] {
  return blocks.map((block, index) => renderBlock(block, index, context));
}

/** The props of `<AskAnswer>`. */
export interface AskAnswerProps {
  turn: AskTurn;
  /** Called on a click on a link to a result. Pass `trackClick` of `useRelevanAsk` to send click feedback. */
  onResultClick?: (result: AskResult) => void;
  /** The accessible name of a citation marker. Defaults to the `citation` label of `DEFAULT_ASK_AI_LABELS`. */
  citationLabel?: (ref: number, title: string) => string;
  /**
   * Gives the `href` of a link to a page, from the absolute URL of the page.
   * Pass it when the index stores the URLs of another host, such as the
   * production URLs on a dev or preview site. Defaults to the URL as it is.
   */
  mapUrl?: MapAskUrl;
}

function ignoreClick() {
  // No click handler: the link still opens its page.
}

/** The Markdown of an answer as elements, with no raw HTML. */
export function AskAnswer({
  turn,
  onResultClick = ignoreClick,
  citationLabel = DEFAULT_ASK_AI_LABELS.citation,
  mapUrl = keepUrl,
}: AskAnswerProps) {
  const blocks = useMemo(() => parseAnswerMarkdown(turn.text), [turn.text]);
  const context: RenderContext = { ...answerLinks(turn), onResultClick, citationLabel, mapUrl };
  return <div className={RELEVAN_CLASS_NAMES.askAnswer}>{renderBlocks(blocks, context)}</div>;
}
