// Talks to the local server.

const GRAPH_ADDRESS = "/api/graph";
const ANSWERS_WITH_DETAILS = [200, 409, 422];

/**
 * Ask the server for the current graph.
 *
 * @returns {Promise<{graph: ?object, errors: string[], fingerprint: ?string}>}
 *     The graph, or what is wrong with it.
 */
export async function fetchGraph() {
  const response = await fetch(GRAPH_ADDRESS);

  if (!response.ok) {
    throw new Error(`The server answered with status ${response.status}.`);
  }

  return response.json();
}

/**
 * Send an edited graph to be written to the file.
 *
 * @param {object} graph The graph to save.
 * @param {string} fingerprint The file version the edits started from.
 * @returns {Promise<{status: string, fingerprint: ?string, errors: string[]}>}
 *     Status is "saved", "conflict" or "invalid".
 */
export async function saveGraph(graph, fingerprint) {
  const response = await fetch(GRAPH_ADDRESS, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ graph, fingerprint }),
  });

  if (!ANSWERS_WITH_DETAILS.includes(response.status)) {
    throw new Error(`The server answered with status ${response.status}.`);
  }

  return response.json();
}
