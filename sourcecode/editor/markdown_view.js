// Shows Markdown as formatted text on the page.

import { parseMarkdown } from "./markdown.js";

const SPAN_TAGS = { code: "code", bold: "strong", italic: "em", link: "a" };

/**
 * Replace an element's contents with formatted text.
 *
 * @param {HTMLElement} element Where to show it.
 * @param {string} text Markdown.
 */
export function showMarkdown(element, text) {
  element.replaceChildren(...parseMarkdown(text).map(createBlock));
}

/** Make the element for one block. */
function createBlock(block) {
  if (block.type === "heading") {
    return create(`h${block.level + 2}`, block.spans.map(createSpan));
  }
  if (block.type === "list") {
    const items = block.items.map(({ spans, lists }) => (
      create("li", [...spans.map(createSpan), ...lists.map(createBlock)])
    ));
    return create(block.ordered ? "ol" : "ul", items);
  }
  if (block.type === "code") {
    return create("pre", [block.text]);
  }

  return create("p", block.spans.map(createSpan));
}

/** Make the element or text for one piece of a line. */
function createSpan(span) {
  if (span.type === "text") {
    return span.text;
  }
  const element = create(SPAN_TAGS[span.type], span.spans?.map(createSpan) ?? [span.text]);

  if (span.type === "link") {
    element.href = span.address;
    element.target = "_blank";
    element.rel = "noopener noreferrer";
  }

  return element;
}

/** Make an element. Text children are added as text, never as HTML. */
function create(tag, children) {
  const element = document.createElement(tag);
  element.append(...children);

  return element;
}
