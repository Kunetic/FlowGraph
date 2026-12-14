// Talks to the local server.

/**
 * Ask the server for the current graph.
 *
 * @returns {Promise<{graph: ?object, errors: string[]}>} The graph, or what is wrong with it.
 */
export async function fetchGraph() {
  const response = await fetch("/api/graph");

  if (!response.ok) {
    throw new Error(`The server answered with status ${response.status}.`);
  }

  return response.json();
}
