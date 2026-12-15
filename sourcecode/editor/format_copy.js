// Copies the description of the graph file format, so it can be handed to a person or an LLM.
// The description is the file_format.md file next to the editor's own files.

const FORMAT_ADDRESS = "file_format.md";

/**
 * Put the file format description on the clipboard, and say how that went.
 *
 * @param {import("./top_bar.js").TopBar} topBar Shows the result.
 */
export async function copyFileFormat(topBar) {
  try {
    const response = await fetch(FORMAT_ADDRESS);
    if (!response.ok) {
      throw new Error(`The server answered with status ${response.status}.`);
    }

    await navigator.clipboard.writeText(await response.text());
    topBar.setStatus("Graph file format copied.");
  } catch (error) {
    topBar.setStatus(`Could not copy the graph file format: ${error.message}`);
  }
}
