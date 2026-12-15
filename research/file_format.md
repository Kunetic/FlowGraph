# Flow-graph file format decisions

The format itself is described in `sourcecode/editor/file_format.md`.
The editor's file menu can copy it, to hand it to an LLM.

## Decision: one flat list of nodes (2026-12-14)

Nesting is done with `parent`.
The other option was to store a whole graph inside each node.

- Moving a node into another one means changing one field.
- Connectors between different levels need nothing special. This is common in code overviews.
- Downside: a sub-graph is not one block of text, so copying it out takes more work.
