// Works out where every node box goes and how big it is.
// A node with a saved position stays there.
// A node without one goes in a simple row below the others.

const LEAF_WIDTH = 120;
const LEAF_HEIGHT = 48;
const LETTER_WIDTH = 8;
const PADDING = 16;
const TITLE_HEIGHT = 32;
const GAP = 60;

/**
 * Give every node a box on the drawing.
 * Outer nodes come before the nodes inside them, which is also the order to draw them in.
 *
 * @param {object} graph A graph that passed the server's checks.
 * @returns {Map<string, {x: number, y: number, width: number, height: number,
 *     label: string, isContainer: boolean}>} A box per node ID, in pixels.
 */
export function placeNodes(graph) {
  const childrenByParent = groupByParent(graph.nodes);
  const layout = graph.layout ?? {};

  // Size and arrange everything from the inside out.
  const topNodes = childrenByParent.get(null) ?? [];
  const measured = topNodes.map((node) => measureNode(node, childrenByParent, layout));
  const arranged = arrangeSiblings(measured, layout, 0, 0);

  const boxes = new Map();
  addBoxes(arranged, 0, 0, boxes);

  return boxes;
}

/** Collect the nodes that share a parent. Top level nodes are listed under null. */
function groupByParent(nodes) {
  const groups = new Map();

  // Add each node to the list of its parent.
  for (const node of nodes) {
    const parentId = node.parent ?? null;
    if (!groups.has(parentId)) {
      groups.set(parentId, []);
    }
    groups.get(parentId).push(node);
  }

  return groups;
}

/** Find the size of a node, including everything inside it. */
function measureNode(node, childrenByParent, layout) {
  const label = node.label ?? node.id;
  const labelWidth = Math.max(LEAF_WIDTH, label.length * LETTER_WIDTH + 2 * PADDING);
  const children = childrenByParent.get(node.id) ?? [];

  if (children.length === 0) {
    return { node, label, left: 0, top: 0, width: labelWidth, height: LEAF_HEIGHT, children: [] };
  }

  // Arrange the contents first, then wrap a box around them.
  const measured = children.map((child) => measureNode(child, childrenByParent, layout));
  const arranged = arrangeSiblings(measured, layout, PADDING, TITLE_HEIGHT);
  const bounds = findBounds(arranged);

  // The box grows left or up if a child was placed before the parent's corner.
  const left = Math.min(0, bounds.left - PADDING);
  const top = Math.min(0, bounds.top - TITLE_HEIGHT);
  const width = Math.max(labelWidth, bounds.right + PADDING - left);
  const height = bounds.bottom + PADDING - top;

  return { node, label, left, top, width, height, children: arranged };
}

/** Choose a position for nodes that share a parent, relative to that parent. */
function arrangeSiblings(measured, layout, startX, startY) {
  const isSaved = (item) => Object.hasOwn(layout, item.node.id);

  // Nodes with a saved position go exactly there.
  const saved = measured.filter(isSaved)
    .map((item) => ({ ...item, x: layout[item.node.id].x, y: layout[item.node.id].y }));

  // The rest form a row underneath.
  const rowTop = saved.length > 0 ? findBounds(saved).bottom + GAP : startY;
  let nextLeft = startX;
  const row = measured.filter((item) => !isSaved(item)).map((item) => {
    const placed = { ...item, x: nextLeft - item.left, y: rowTop - item.top };
    nextLeft += item.width + GAP;
    return placed;
  });

  return [...saved, ...row];
}

/** Find the smallest rectangle around a set of arranged nodes. */
function findBounds(arranged) {
  return {
    left: Math.min(...arranged.map((item) => item.x + item.left)),
    top: Math.min(...arranged.map((item) => item.y + item.top)),
    right: Math.max(...arranged.map((item) => item.x + item.left + item.width)),
    bottom: Math.max(...arranged.map((item) => item.y + item.top + item.height)),
  };
}

/** Turn positions relative to a parent into positions on the whole drawing. */
function addBoxes(arranged, parentX, parentY, boxes) {
  for (const item of arranged) {
    const originX = parentX + item.x;
    const originY = parentY + item.y;

    // Record this box before its children, so it gets drawn underneath them.
    boxes.set(item.node.id, {
      x: originX + item.left,
      y: originY + item.top,
      width: item.width,
      height: item.height,
      label: item.label,
      isContainer: item.children.length > 0,
    });
    addBoxes(item.children, originX, originY, boxes);
  }
}
