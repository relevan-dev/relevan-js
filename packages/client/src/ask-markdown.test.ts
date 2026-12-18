import { describe, expect, it } from "vitest";

import { parseAnswerMarkdown } from "./ask-markdown.js";

describe(parseAnswerMarkdown, () => {
  it("shows a citation followed by an escaped colon as [n]:", () => {
    expect(parseAnswerMarkdown("Install the gem [1]\\: it adds the agent.")).toEqual([
      {
        type: "paragraph",
        children: [
          { type: "text", text: "Install the gem " },
          { type: "citation", ref: 1 },
          { type: "text", text: ": it adds the agent." },
        ],
      },
    ]);
  });

  it("reads citation groups and adjacent markers", () => {
    expect(parseAnswerMarkdown("Both [1, 2] and [3][4].")[0]).toEqual({
      type: "paragraph",
      children: [
        { type: "text", text: "Both " },
        { type: "citation", ref: 1 },
        { type: "citation", ref: 2 },
        { type: "text", text: " and " },
        { type: "citation", ref: 3 },
        { type: "citation", ref: 4 },
        { type: "text", text: "." },
      ],
    });
  });

  it("keeps escaped brackets as text, not citations", () => {
    expect(parseAnswerMarkdown("Not a link \\[1\\](x) or \\[2\\]")[0]).toEqual({
      type: "paragraph",
      children: [{ type: "text", text: "Not a link [1](x) or [2]" }],
    });
  });

  it("keeps raw HTML as text", () => {
    const html = '<img src=x onerror="alert(1)"><script>alert(2)</script>';
    expect(parseAnswerMarkdown(html)).toEqual([
      { type: "paragraph", children: [{ type: "text", text: html }] },
    ]);
  });

  it("reads emphasis, code, and links", () => {
    expect(
      parseAnswerMarkdown("Run **`bundle add`** then *see* [the docs](https://acme.test/docs).")[0],
    ).toEqual({
      type: "paragraph",
      children: [
        { type: "text", text: "Run " },
        { type: "strong", children: [{ type: "code", text: "bundle add" }] },
        { type: "text", text: " then " },
        { type: "emphasis", children: [{ type: "text", text: "see" }] },
        { type: "text", text: " " },
        {
          type: "link",
          url: "https://acme.test/docs",
          children: [{ type: "text", text: "the docs" }],
        },
        { type: "text", text: "." },
      ],
    });
  });

  it("does not read emphasis inside a word with underscores", () => {
    expect(parseAnswerMarkdown("Set snake_case_name here")[0]).toEqual({
      type: "paragraph",
      children: [{ type: "text", text: "Set snake_case_name here" }],
    });
  });

  it("links a bare URL without its closing punctuation", () => {
    expect(parseAnswerMarkdown("See https://acme.test/a.")[0]).toEqual({
      type: "paragraph",
      children: [
        { type: "text", text: "See " },
        {
          type: "link",
          url: "https://acme.test/a",
          children: [{ type: "text", text: "https://acme.test/a" }],
        },
        { type: "text", text: "." },
      ],
    });
  });

  it("reads headings, lists, quotes, rules, and code blocks", () => {
    const blocks = parseAnswerMarkdown(
      [
        "## Steps",
        "",
        "1. Install [1]",
        "2. Configure",
        "   - nested",
        "",
        "> quoted",
        "",
        "---",
        "",
        "```ruby",
        "puts '<b>'",
        "```",
      ].join("\n"),
    );
    expect(blocks.map((block) => block.type)).toEqual(["heading", "list", "quote", "rule", "code"]);
    expect(blocks[1]).toEqual({
      type: "list",
      ordered: true,
      start: 1,
      items: [
        [
          {
            type: "paragraph",
            children: [
              { type: "text", text: "Install " },
              { type: "citation", ref: 1 },
            ],
          },
        ],
        [
          { type: "paragraph", children: [{ type: "text", text: "Configure" }] },
          {
            type: "list",
            ordered: false,
            start: 1,
            items: [[{ type: "paragraph", children: [{ type: "text", text: "nested" }] }]],
          },
        ],
      ],
    });
    expect(blocks[4]).toEqual({ type: "code", text: "puts '<b>'" });
  });

  it("parses a partial answer as it streams", () => {
    expect(parseAnswerMarkdown("Use **bold and [1")).toEqual([
      { type: "paragraph", children: [{ type: "text", text: "Use **bold and [1" }] },
    ]);
    expect(parseAnswerMarkdown("```js\nlet a")).toEqual([{ type: "code", text: "let a" }]);
  });

  it("joins the lines of a paragraph with a space", () => {
    expect(parseAnswerMarkdown("one\ntwo")).toEqual([
      { type: "paragraph", children: [{ type: "text", text: "one two" }] },
    ]);
  });
});
