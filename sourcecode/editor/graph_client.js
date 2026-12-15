// Talks to the local server.

const GRAPH_ADDRESS = "/api/graph";
const NEW_ADDRESS = "/api/graph/new";
const OPEN_ADDRESS = "/api/graph/open";
const SAVE_AS_ADDRESS = "/api/graph/save-as";
const RENAME_ADDRESS = "/api/graph/rename";
const RECENT_ADDRESS = "/api/graph/recent";
const OPEN_RECENT_ADDRESS = "/api/graph/open-recent";
const ANSWERS_WITH_DETAILS = [200, 409, 422];

/**
 * Ask the server for the current graph.
 *
 * @returns {Promise<{graph: ?object, errors: string[], fingerprint: ?string, name: string}>}
 *     The graph, or what is wrong with it, and the file name.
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
  return sendRequest(GRAPH_ADDRESS, "PUT", { graph, fingerprint });
}

/**
 * Let the user pick a new file for the graph with the system's "Save as" dialog.
 *
 * @param {object} graph The graph to save.
 * @returns {Promise<{status: string, fingerprint: ?string, errors: string[], name: ?string}>}
 *     Status is "saved", "cancelled", "busy" or "invalid".
 */
export async function saveGraphAs(graph) {
  return sendRequest(SAVE_AS_ADDRESS, "POST", { graph });
}

/**
 * Switch to an empty graph in a temporary file.
 *
 * @returns {Promise<{status: string, errors: string[], name: ?string}>}
 *     Status is "opened", "busy" or "invalid".
 */
export async function newGraphFile() {
  return sendRequest(NEW_ADDRESS, "POST", {});
}

/**
 * Let the user pick another graph file with the system's "Open" dialog.
 *
 * @returns {Promise<{status: string, errors: string[], name: ?string}>}
 *     Status is "opened", "cancelled", "busy" or "invalid".
 */
export async function openGraphFile() {
  return sendRequest(OPEN_ADDRESS, "POST", {});
}

/**
 * Ask the server which graph files were opened recently.
 *
 * @returns {Promise<{path: string, name: string}[]>} The files, newest first,
 *     without the one that is open now.
 */
export async function fetchRecentFiles() {
  const response = await fetch(RECENT_ADDRESS);

  if (!response.ok) {
    throw new Error(`The server answered with status ${response.status}.`);
  }

  return (await response.json()).files;
}

/**
 * Switch to a file from the recent list.
 *
 * @param {string} path A path given by fetchRecentFiles.
 * @returns {Promise<{status: string, errors: string[], name: ?string}>}
 *     Status is "opened", "busy" or "invalid".
 */
export async function openRecentFile(path) {
  return sendRequest(OPEN_RECENT_ADDRESS, "POST", { path });
}

/**
 * Let the user give the file a new name.
 *
 * @returns {Promise<{status: string, errors: string[], name: ?string}>}
 *     Status is "renamed", "cancelled", "busy" or "invalid".
 */
export async function renameGraphFile() {
  return sendRequest(RENAME_ADDRESS, "POST", {});
}

/** Send JSON to the server and give back its answer. */
async function sendRequest(address, method, data) {
  const response = await fetch(address, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });

  if (!ANSWERS_WITH_DETAILS.includes(response.status)) {
    throw new Error(`The server answered with status ${response.status}.`);
  }

  return response.json();
}
