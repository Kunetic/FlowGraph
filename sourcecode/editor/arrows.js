// Which ends of a connector have an arrow tip.
// The file stores this in "arrow": nothing means a head only, or "both", "tail" or "none".

/**
 * Check whether a connector has an arrow tip at one of its ends.
 *
 * @param {{arrow?: string}} connector
 * @param {"from"|"to"} end The head is at "to" and the tail at "from".
 * @returns {boolean}
 */
export function hasArrow({ arrow }, end) {
  if (arrow === "both") {
    return true;
  }

  return end === "to" ? arrow === undefined : arrow === "tail";
}

/**
 * Turn a tip on or off.
 *
 * @param {object} connector The line before the change.
 * @param {"from"|"to"} end Which end.
 * @param {boolean} isOn
 * @returns {object} A new connector.
 */
export function withArrow(connector, end, isOn) {
  const head = end === "to" ? isOn : hasArrow(connector, "to");
  const tail = end === "from" ? isOn : hasArrow(connector, "from");
  const { arrow, ...rest } = connector;

  // A head on its own is the standard, so it is not written down.
  if (head && !tail) {
    return rest;
  }
  if (head) {
    return { ...rest, arrow: "both" };
  }

  return { ...rest, arrow: tail ? "tail" : "none" };
}
