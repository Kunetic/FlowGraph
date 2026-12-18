// Shows Markdown as formatted text on the page.

import { parseMarkdown } from "./markdown.js";

const SPAN_TAGS = { code: "code", bold: "strong", italic: "em", link: "a" };
// The height of one line of text, as a share of the font size.
const LINE_HEIGHT = 1.3;

/**
 * Replace an element's contents with formatted text.
 *
 * @param {HTMLElement} element Where to show it.
 * @param {string} text Markdown.
 * @param {{keepBlankLines?: boolean}} [options] keepBlankLines leaves an empty line of space
 *     for each blank line, as in node labels. Otherwise the style sheet spaces the blocks.
 */
export function showMarkdown(element, text, { keepBlankLines = false } = {}) {
  const blocks = parseMarkdown(text);
  const elements = blocks.map(createBlock);

  if (keepBlankLines) {
    blocks.forEach(({ blankLinesBefore }, index) => {
      elements[index].style.marginTop = `${blankLinesBefore * LINE_HEIGHT}em`;
    });
  }

  element.replaceChildren(...elements);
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
