// Reads a small part of Markdown: headings, lists, code, bold, italic and links.
// The result is plain data, so no text is ever treated as HTML.

const HEADING = /^(#{1,3}) +(.*)$/;
const BULLET = /^(\s*)[-*] +(.*)$/;
const NUMBERED = /^(\s*)\d+\. +(.*)$/;
const FENCE = /^```/;
const INLINE = /`([^`]+)`|\*\*(.+?)\*\*|\*([^\s*](?:[^*]*[^\s*])?)\*|\[([^\]]+)\]\(([^)\s]+)\)/;
const SAFE_ADDRESS = /^(https?:|mailto:)/i;

/**
 * Split a text into blocks.
 *
 * @param {string} text Markdown.
 * @returns {object[]} Blocks with a type: "heading", "list", "code" or "paragraph",
 *     and blankLinesBefore: how many blank lines came right before it.
 */
export function parseMarkdown(text) {
  const lines = text.split(/\r?\n/);
  const blocks = [];

  while (lines.length > 0) {
    const line = lines.shift();
    if (line.trim() === "") {
      blocks.push(null);
    } else if (FENCE.test(line)) {
      blocks.push(readCode(lines));
    } else if (HEADING.test(line)) {
      const [, marks, title] = line.match(HEADING);
      blocks.push({ type: "heading", level: marks.length, spans: parseInline(title) });
    } else if (BULLET.test(line) || NUMBERED.test(line)) {
      addListItem(blocks, line);
    } else {
      addParagraphLine(blocks, line);
    }
  }

  return countBlankLines(blocks);
}

/** Replace the marks for blank lines by a count on the block after them. */
function countBlankLines(blocks) {
  const counted = [];
  let blankLines = 0;

  // Blank lines at the very start or end are not counted.
  for (const block of blocks) {
    if (block === null) {
      blankLines += 1;
    } else {
      counted.push({ ...block, blankLinesBefore: counted.length > 0 ? blankLines : 0 });
      blankLines = 0;
    }
  }

  return counted;
}

/** Take the lines up to the closing fence. */
function readCode(lines) {
  const end = lines.findIndex((line) => FENCE.test(line));
  const inside = lines.splice(0, end === -1 ? lines.length : end + 1);

  return { type: "code", text: (end === -1 ? inside : inside.slice(0, -1)).join("\n") };
}

/** Read one list line and put it where its indent says. */
function addListItem(blocks, line) {
  const ordered = NUMBERED.test(line);
  const [, space, content] = line.match(ordered ? NUMBERED : BULLET);
  const item = { spans: parseInline(content), lists: [] };

  placeItem(blocks, { ordered, indent: space.replaceAll("\t", "  ").length }, item);
}

/** Add an item to the last list, to a list inside its last item, or to a new list. */
function placeItem(blocks, { ordered, indent }, item) {
  const last = blocks.at(-1);

  if (last?.type === "list" && indent > last.indent) {
    placeItem(last.items.at(-1).lists, { ordered, indent }, item);
  } else if (last?.type === "list" && last.ordered === ordered) {
    last.items.push(item);
  } else {
    blocks.push({ type: "list", ordered, indent, items: [item] });
  }
}

/** Add an ordinary line. Lines that follow each other stay together, as separate lines. */
function addParagraphLine(blocks, line) {
  const last = blocks.at(-1);

  if (last?.type === "paragraph") {
    last.spans.push({ type: "text", text: "\n" }, ...parseInline(line));
  } else {
    blocks.push({ type: "paragraph", spans: parseInline(line) });
  }
}

/** Split a line into plain, code, bold, italic and link pieces. */
function parseInline(text) {
  const match = text.match(INLINE);
  if (match === null) {
    return text === "" ? [] : [{ type: "text", text }];
  }
  const before = text.slice(0, match.index);
  const after = text.slice(match.index + match[0].length);

  return [...parseInline(before), makeSpan(match), ...parseInline(after)];
}

/** Turn one match into a piece. A link to an unusual address stays as it was written. */
function makeSpan([whole, code, bold, italic, label, address]) {
  if (code !== undefined) {
    return { type: "code", text: code };
  }
  if (bold !== undefined) {
    return { type: "bold", spans: parseInline(bold) };
  }
  if (italic !== undefined) {
    return { type: "italic", spans: parseInline(italic) };
  }

  return SAFE_ADDRESS.test(address)
    ? { type: "link", text: label, address }
    : { type: "text", text: whole };
}

/**
 * Give the first line of a text as it reads, without Markdown signs.
 *
 * @param {string} text Markdown.
 * @returns {string} The words of the first block's first line.
 */
export function toPlainText(text) {
  const [first] = parseMarkdown(text);
  if (first === undefined) {
    return "";
  }

  // A list gives its first item, and code is plain already.
  const whole = first.type === "code"
    ? first.text
    : joinSpans(first.type === "list" ? first.items[0].spans : first.spans);

  return whole.split("\n")[0];
}

/** Put the text of some pieces back together, leaving out how they are formatted. */
function joinSpans(spans) {
  return spans.map((span) => (span.spans === undefined ? span.text : joinSpans(span.spans)))
    .join("");
}
