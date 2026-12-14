// Works out where every box of a view goes and how big it is.
// A node with a saved position stays there.
// A node without one goes in a simple row below the others.
// Stubs for outside nodes stand to the left and right of everything else.

const BOX_WIDTH = 120;
const BOX_HEIGHT = 48;
const LETTER_WIDTH = 8;
const PADDING = 16;
const GAP = 60;
const STUB_GAP = 100;

/**
 * Give every node and stub in a view a box on the drawing.
 *
 * @param {{nodes: object[], stubs: object[]}} view The result of buildView().
 * @param {object} layout Saved positions by node ID.
 * @returns {Map<string, {id: string, x: number, y: number, width: number, height: number,
 *     label: string, isContainer?: boolean, side?: string}>} A box per ID, in pixels.
 */
export function placeNodes(view, layout) {
  const nodeBoxes = placeViewNodes(view.nodes, layout);
  const stubBoxes = placeStubs(view.stubs, nodeBoxes);

  return new Map([...nodeBoxes, ...stubBoxes].map((box) => [box.id, box]));
}

/** Put saved nodes where they belong, and the others in a row underneath. */
function placeViewNodes(nodes, layout) {
  const isSaved = (node) => Object.hasOwn(layout, node.id);

  const saved = nodes.filter(isSaved)
    .map((node) => sizeBox(node, layout[node.id].x, layout[node.id].y));

  // Start the row below the lowest saved box.
  const rowTop = saved.length > 0
    ? Math.max(...saved.map((box) => box.y + box.height)) + GAP
    : 0;
  let nextLeft = 0;
  const row = nodes.filter((node) => !isSaved(node)).map((node) => {
    const box = sizeBox(node, nextLeft, rowTop);
    nextLeft += box.width + GAP;
    return box;
  });

  return [...saved, ...row];
}

/** Stack the stubs in a column on their own side of the nodes. */
function placeStubs(stubs, nodeBoxes) {
  const left = Math.min(...nodeBoxes.map((box) => box.x));
  const right = Math.max(...nodeBoxes.map((box) => box.x + box.width));
  const top = Math.min(...nodeBoxes.map((box) => box.y));

  // Each side fills up from the top.
  const nextTop = { left: top, right: top };

  return stubs.map((stub) => {
    const box = sizeBox(stub, right + STUB_GAP, nextTop[stub.side]);
    if (stub.side === "left") {
      box.x = left - STUB_GAP - box.width;
    }
    nextTop[stub.side] += box.height + PADDING;
    return box;
  });
}

/** Make a box wide enough for its label. */
function sizeBox(item, x, y) {
  // A container also needs room for its open button.
  const letters = item.label.length + (item.isContainer ? 2 : 0);
  const width = Math.max(BOX_WIDTH, letters * LETTER_WIDTH + 2 * PADDING);

  return { ...item, x, y, width, height: BOX_HEIGHT };
}
