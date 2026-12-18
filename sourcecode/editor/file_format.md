# Flow-graph file format, version 1

A flow-graph is one JSON file.
It holds nodes, and connectors (lines) between them.
Nodes can contain other nodes, so a graph can have several levels.
Only `version`, `nodes` and `connectors` are needed.
Positions are optional, the editor places nodes by itself.

## Top level

| Field        | Required | Contents                  |
|--------------|----------|---------------------------|
| `version`    | yes      | The number `1`            |
| `nodes`      | yes      | List of nodes, can be empty |
| `connectors` | yes      | List of connectors, can be empty |
| `layout`     | no       | Node positions, by node ID |
| `outside`    | no       | Positions of outside nodes, see below |

## Node

| Field    | Required | Contents                                |
|----------|----------|-----------------------------------------|
| `id`     | yes      | Text                                    |
| `label`  | no       | Text, the title. Markdown like a text attachment, with line breaks (`\n`). At most 500 characters are shown. |
| `attachments` | no  | List of things attached to the node, see below |
| `meta`   | no       | Object, put anything you like in it     |
| `parent` | no       | ID of the node that contains this one   |
| `nested` | no       | `true` if it holds a graph, even an empty one. A node with children is nested anyway. |

## Attachments

Each attachment is an object with a `type`.

| Type   | Other fields |
|--------|--------------|
| `text` | `text`, optional. Written in Markdown: headings, lists, code, bold, italic and links. |

The editor keeps types it does not know, whatever fields they have.

## Connector

| Field   | Required | Contents                                          |
|---------|----------|---------------------------------------------------|
| `id`    | yes      | Text                                              |
| `from`  | no       | Node ID. Leave out for a free end.                |
| `to`    | no       | Node ID. Leave out for a free end.                |
| `label` | no       | Plain text, with line breaks (`\n`). At most 150 characters are shown. |
| `meta`  | no       | Object                                            |
| `arrow` | no       | `"both"`, `"tail"` (points to `from` only) or `"none"`. Without it, points to `to`. |
| `parent`| no       | Only for lines with a free end, see below.        |
| `fromSide`, `toSide` | no | `"top"`, `"right"`, `"bottom"` or `"left"`: the side of the node the end attaches to. Without it, automatic. |

### Free ends

A line with a free end is shown on one level only.
`parent` names that level: a node ID, or `null` for the top level.
Without `parent`, it is the level of the attached node, or the top level if both ends are free.

## Layout

Each node entry is `"node_id": { "x": 0, "y": 0 }`.
A connector entry holds its free ends: `"connector_id": { "to": { "x": 0, "y": 0 } }`.
A free end without a position is placed next to the other end.
A connector entry may also hold control points, which the line passes through in order:
`"connector_id": { "via": [{ "x": 0, "y": 0 }, { "x": 40, "y": 20 }] }`.
They are in the coordinates of the level the line is shown on.
`z` is optional and meant for 3D.
`width` and `height` are optional and hold the size of a resized node.

- `x` and `y` mark the top left corner of a node's box. `x` goes right and `y` goes down.
- A position is measured from the parent node. Moving a parent moves its contents.
- Nodes without a position are placed automatically by the editor.

## Outside nodes

Inside a node, lines can lead to nodes elsewhere.
Each such node is shown once, as a dotted box.
The editor places it until you move it.
`outside` then keeps the spot: `"outside": { "level_node_id": { "outside_node_id": { "x": 0, "y": 0 } } }`.
With `"link": true` in that entry, the outside node is shown there even without lines to it.
Such a link cannot be on the top level, nor point to a node that is inside the level.

## Rules

- IDs are not empty and are unique across nodes and connectors.
- `parent`, `from` and `to` must name an existing node.
- Layout entries must name an existing node or connector.
- Both IDs of an `outside` entry must name a node.
- A node cannot end up inside itself.
- Unknown field names are errors, except in unknown attachment types. Extra information goes in `meta`.
- `NaN` and `Infinity` are not allowed, because browsers cannot read them.

## Example

```json
{
  "version": 1,
  "nodes": [
    { "id": "server", "label": "Server", "meta": { "folder": "src/server" } },
    { "id": "routes", "label": "Routes", "parent": "server" },
    { "id": "database", "label": "Database access", "parent": "server" },
    { "id": "client", "label": "Web client", "attachments": [
      { "type": "text", "text": "Single page app.\n\n- Talks to the server over HTTP" }
    ] }
  ],
  "connectors": [
    { "id": "c1", "from": "client", "to": "routes", "label": "HTTP" },
    { "id": "c2", "from": "routes", "to": "database", "label": "queries" }
  ]
}
```
