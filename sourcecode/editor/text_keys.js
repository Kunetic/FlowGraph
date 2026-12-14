// Keys that help with Markdown in the text editor:
// Tab and Shift+Tab indent, Ctrl+B makes bold, Ctrl+I makes italic (Cmd on a Mac).

const INDENT = "  ";
const MARKERS = { b: "**", i: "*" };

/**
 * Work out how to indent the lines that the selection touches, or move them back.
 *
 * @param {string} text The whole text.
 * @param {number} start Where the selection starts.
 * @param {number} end Where it ends.
 * @param {boolean} isOutdent True to move the lines back.
 * @returns {{from: number, to: number, insert: string, start: number, end: number}} The part
 *     to replace, what with, and what to select afterwards.
 */
export function indentLines(text, start, end, isOutdent) {
  const from = text.slice(0, start).lastIndexOf("\n") + 1;
  const after = text.indexOf("\n", end);
  const to = after === -1 ? text.length : after;
  const lines = text.slice(from, to).split("\n");
  const changed = lines.map((line) => (isOutdent ? line.replace(/^( {1,2}|\t)/, "") : INDENT + line));
  const insert = changed.join("\n");

  // The selection stays on the same letters.
  const newStart = Math.max(from, start + changed[0].length - lines[0].length);
  const newEnd = Math.max(newStart, end + insert.length - (to - from));

  return { from, to, insert, start: newStart, end: newEnd };
}

/**
 * Work out how to put a marker on both sides of the selection, or take it off.
 *
 * @param {string} text The whole text.
 * @param {number} start Where the selection starts.
 * @param {number} end Where it ends.
 * @param {string} marker Such as "**".
 * @returns {{from: number, to: number, insert: string, start: number, end: number}}
 */
export function toggleMarker(text, start, end, marker) {
  const size = marker.length;
  const inside = text.slice(start, end);
  const isMarked = text.slice(start - size, start) === marker
    && text.slice(end, end + size) === marker;

  if (isMarked) {
    return { from: start - size, to: end + size, insert: inside, start: start - size,
      end: end - size };
  }

  return { from: start, to: end, insert: `${marker}${inside}${marker}`, start: start + size,
    end: end + size };
}

/**
 * Listen for the helping keys in a text field. Escape leaves the field.
 *
 * @param {HTMLTextAreaElement} editor The field.
 */
export function watchTextKeys(editor) {
  editor.addEventListener("keydown", (event) => {
    const { value, selectionStart: start, selectionEnd: end } = editor;
    const marker = (event.ctrlKey || event.metaKey) ? MARKERS[event.key.toLowerCase()] : undefined;

    if (event.key === "Escape") {
      editor.blur();
    } else if (event.key === "Tab") {
      event.preventDefault();
      replace(editor, indentLines(value, start, end, event.shiftKey));
    } else if (marker !== undefined) {
      // Also stops the browser's own use of these keys.
      event.preventDefault();
      replace(editor, toggleMarker(value, start, end, marker));
    }
  });
}

/** Change part of the text in a way that the browser's undo understands. */
function replace(editor, { from, to, insert, start, end }) {
  editor.setSelectionRange(from, to);
  if (!document.execCommand("insertText", false, insert)) {
    editor.setRangeText(insert);
  }
  editor.setSelectionRange(start, end);
}
