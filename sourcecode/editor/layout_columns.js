// Places nodes in columns along their lines, so that every line points to the right.
// This is the starting point that the automatic layout then improves.

const COLUMN_GAP = 240;
const ROW_GAP = 100;
// How many times the order within the columns is improved.
const SWEEPS = 4;

/**
 * Place connected nodes in columns.
 *
 * @param {{id: string, width: number, height: number}[]} boxes The nodes.
 * @param {string[][]} links Pairs [from, to] in the direction of the flow.
 * @returns {Map<string, {x: number, y: number}>} Center points by node ID.
 */
export function placeInColumns(boxes, links) {
  const next = new Map(boxes.map((box) => [box.id, []]));
  for (const [from, to] of links) {
    next.get(from).push(to);
  }
  const forward = removeCircles(next);
  const columns = orderColumns(groupByColumn(boxes, forward), forward);

  return placeColumns(columns);
}

/** Walk along the lines and drop each one that leads back to where the walk has been. */
function removeCircles(next) {
  const links = [];
  const state = new Map();
  const visit = (id) => {
    state.set(id, "open");
    for (const to of next.get(id)) {
      if (state.get(to) !== "open") {
        links.push([id, to]);
      }
      if (!state.has(to)) {
        visit(to);
      }
    }
    state.set(id, "done");
  };

  // Start where nothing leads in, so those nodes end up on the left.
  const targets = new Set([...next.values()].flat());
  const starts = [...next.keys()].sort((a, b) => targets.has(a) - targets.has(b));
  for (const id of starts) {
    if (!state.has(id)) {
      visit(id);
    }
  }

  return links;
}

/** Give each node a column to the right of everything that leads to it. */
function groupByColumn(boxes, links) {
  const column = new Map(boxes.map((box) => [box.id, 0]));
  let hasMoved = true;
  while (hasMoved) {
    hasMoved = false;
    for (const [left, right] of links) {
      if (column.get(right) <= column.get(left)) {
        column.set(right, column.get(left) + 1);
        hasMoved = true;
      }
    }
  }
  pullStartsRight(column, links);

  const columns = [];
  for (const box of boxes) {
    (columns[column.get(box.id)] ??= []).push(box);
  }

  // Pulling can leave a column empty.
  return columns.filter((list) => list !== undefined);
}

/** A node that nothing leads to moves next to the first node it leads to. */
function pullStartsRight(column, links) {
  const targets = new Set(links.map(([, right]) => right));

  for (const id of [...column.keys()].filter((name) => !targets.has(name))) {
    const reached = links.filter(([left]) => left === id).map(([, right]) => column.get(right));
    if (reached.length > 0) {
      column.set(id, Math.min(...reached) - 1);
    }
  }
}

/** Order each column by where its neighbours are, so fewer lines cross. */
function orderColumns(columns, links) {
  // Rows are measured from the middle, so columns of different length can be compared.
  const rows = new Map();
  const number = (list) => list.forEach((box, index) => {
    rows.set(box.id, index - (list.length - 1) / 2);
  });
  columns.forEach(number);

  for (let sweep = 0; sweep < SWEEPS; sweep += 1) {
    // Odd sweeps go from right to left and look at the neighbours on the right.
    const isBack = sweep % 2 === 1;
    for (const list of isBack ? columns.toReversed() : columns) {
      const wanted = new Map(list.map((box) => [box.id, findWantedRow(box.id, links, rows, isBack)]));
      list.sort((a, b) => wanted.get(a.id) - wanted.get(b.id));
      number(list);
    }
  }

  return columns;
}

/** The average row of a node's neighbours on one side. Without any, its own row. */
function findWantedRow(id, links, rows, isBack) {
  const [own, other] = isBack ? [0, 1] : [1, 0];
  const found = links.filter((link) => link[own] === id).map((link) => rows.get(link[other]));

  return found.length === 0 ? rows.get(id) : found.reduce((sum, row) => sum + row, 0) / found.length;
}

/** Turn columns into positions. Every column is centered on the same height. */
function placeColumns(columns) {
  const positions = new Map();
  const heightOf = (list) => list.reduce((sum, box) => sum + box.height + ROW_GAP, -ROW_GAP);
  const tallest = Math.max(0, ...columns.map(heightOf));
  let x = 0;

  for (const list of columns) {
    const width = Math.max(...list.map((box) => box.width));
    let y = (tallest - heightOf(list)) / 2;
    for (const box of list) {
      positions.set(box.id, { x: x + width / 2, y: y + box.height / 2 });
      y += box.height + ROW_GAP;
    }
    x += width + COLUMN_GAP;
  }

  return positions;
}
