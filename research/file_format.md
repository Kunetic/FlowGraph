# Flow-graph file format, version 1

A flow-graph is one JSON file.
`data/example_graph.json` is a working example.

## Top level

| Field        | Required | Contents                  |
|--------------|----------|---------------------------|
| `version`    | yes      | The number `1`            |
| `nodes`      | yes      | List of nodes, can be empty |
| `connectors` | yes      | List of connectors, can be empty |
| `layout`     | no       | Node positions, by node ID |

## Node

| Field    | Required | Contents                                |
|----------|----------|-----------------------------------------|
| `id`     | yes      | Text                                    |
| `label`  | no       | Text                                    |
| `meta`   | no       | Object, put anything you like in it     |
| `parent` | no       | ID of the node that contains this one   |

## Connector

| Field   | Required | Contents                                          |
|---------|----------|---------------------------------------------------|
| `id`    | yes      | Text                                              |
| `from`  | yes      | Node ID                                           |
| `to`    | yes      | Node ID                                           |
| `label` | no       | Text                                              |
| `meta`  | no       | Object                                            |
| `arrow` | no       | `"both"` or `"none"`. Without it, points to `to`. |

## Layout

Each entry is `"node_id": { "x": 0, "y": 0 }`.
`z` is optional and meant for 3D.

- `x` and `y` mark the top left corner of a node's box. `x` goes right and `y` goes down.
- A position is measured from the parent node. Moving a parent moves its contents.
- Nodes without a position are placed automatically by the editor.

## Rules

- IDs are not empty and are unique across nodes and connectors.
- `parent`, `from`, `to` and layout entries must name an existing node.
- A node cannot end up inside itself.
- Unknown field names are errors. Extra information goes in `meta`.
- `NaN` and `Infinity` are not allowed, because browsers cannot read them.

`sourcecode/server/graph_validation.py` checks these rules.

## Decision: one flat list of nodes (2026-12-14)

Nesting is done with `parent`.
The other option was to store a whole graph inside each node.

- Moving a node into another one means changing one field.
- Connectors between different levels need nothing special. This is common in code overviews.
- Downside: a sub-graph is not one block of text, so copying it out takes more work.
