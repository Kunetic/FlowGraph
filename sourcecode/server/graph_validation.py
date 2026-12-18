"""Check if a flow-graph follows the file format.

People and AIs both edit graph files by hand, so mistakes will happen.
This module finds those mistakes and describes them in plain English.
The format itself is written down in sourcecode/editor/file_format.md.
"""

import math

FORMAT_VERSION = 1
CLIP_MARK = "clip"
ARROW_VALUES = ("both", "tail", "none")
SIDE_VALUES = ("top", "right", "bottom", "left")

TOP_FIELDS = ("version", "nodes", "connectors", "layout", "outside")
NODE_FIELDS = ("id", "label", "meta", "parent", "nested", "attachments")
TEXT_BOX_FIELDS = ("type", "text")
CONNECTOR_FIELDS = ("id", "from", "to", "label", "meta", "arrow", "parent",
                    "fromSide", "toSide")
CONNECTOR_ENDS = ("from", "to")
POSITION_FIELDS = ("x", "y", "z")
NODE_LAYOUT_FIELDS = ("x", "y", "z", "width", "height")
# "link" keeps an outside node shown on a level, even without lines to it.
OUTSIDE_FIELDS = ("x", "y", "link")


def find_graph_errors(graph: object) -> list[str]:
    """List everything that is wrong with a graph.

    An empty list means the graph is fine.
    """

    # The checks further down only work if everything has the right shape.
    shape_errors = _find_top_errors(graph) or _find_content_errors(graph)
    if shape_errors:
        return shape_errors

    # Check how the parts of the graph refer to each other.
    errors = _find_duplicate_ids(graph)
    errors += _find_missing_references(graph)
    errors += _find_misplaced_parents(graph)
    errors += _find_parent_loops(graph)

    return errors


def _find_top_errors(graph: object) -> list[str]:
    """Check the outer layer of the file."""

    if not isinstance(graph, dict):
        return ["The file must contain a JSON object."]

    # The editor's copy command makes text that looks a lot like a graph file.
    if graph.get("flowgraph") == CLIP_MARK:
        return ["This is a copied selection, not a graph file. "
                "To use it, choose New and paste it into the empty graph."]

    errors = _find_unknown_fields("The file", graph, TOP_FIELDS)

    # The version tells us which format rules the file follows.
    version = graph.get("version")
    if type(version) is not int or version != FORMAT_VERSION:
        errors.append(f"The file needs \"version\": {FORMAT_VERSION}.")

    # Nodes and connectors must be there, even when they are empty.
    for field in ("nodes", "connectors"):
        if not isinstance(graph.get(field), list):
            errors.append(f"The file needs a \"{field}\" list.")

    if not isinstance(graph.get("layout", {}), dict):
        errors.append("\"layout\" must be an object.")

    outside = graph.get("outside", {})
    if not isinstance(outside, dict) or not all(map(_is_object, outside.values())):
        errors.append("\"outside\" must be an object of objects.")

    return errors


def _find_content_errors(graph: dict) -> list[str]:
    """Check the fields of every node, connector and position."""

    errors = []

    # Every node needs an ID.
    for number, node in enumerate(graph["nodes"], start=1):
        errors += _find_item_errors(f"Node {number}", node, NODE_FIELDS, ("id",))
        errors += _find_attachment_errors(f"Node {number}", node)

    # Every connector needs an ID. A missing "from" or "to" is a free end.
    for number, connector in enumerate(graph["connectors"], start=1):
        errors += _find_connector_errors(f"Connector {number}", connector)

    # A position belongs to a node, or to the free ends and control points of a connector.
    node_ids = [n.get("id") for n in graph["nodes"] if isinstance(n, dict)]
    connector_ids = [c.get("id") for c in graph["connectors"] if isinstance(c, dict)]
    for item_id, position in graph.get("layout", {}).items():
        name = f"The position of '{item_id}'"
        if item_id in connector_ids and item_id not in node_ids:
            errors += _find_free_end_errors(name, position)
        else:
            errors += _find_item_errors(name, position, NODE_LAYOUT_FIELDS, ("x", "y"))

    return errors + _find_outside_errors(graph)


def _find_attachment_errors(name: str, node: object) -> list[str]:
    """Check the things attached to one node."""

    if not isinstance(node, dict) or not isinstance(node.get("attachments"), list):
        return []

    errors = []
    for number, item in enumerate(node["attachments"], start=1):
        item_name = f"{name}, attachment {number}"
        if not isinstance(item, dict) or not _is_name(item.get("type")):
            errors.append(f"{item_name} must be an object with a \"type\".")
        # Kinds we do not know may hold anything, so newer files still open.
        elif item["type"] == "text":
            errors += _find_item_errors(item_name, item, TEXT_BOX_FIELDS, ("type",))

    return errors


def _find_outside_errors(graph: dict) -> list[str]:
    """Check the saved positions of nodes outside a level."""

    errors = []
    for level_id, positions in graph.get("outside", {}).items():
        for node_id, position in positions.items():
            name = f"The position of '{node_id}' outside '{level_id}'"
            errors += _find_item_errors(name, position, OUTSIDE_FIELDS, ("x", "y"))

    return errors


def _find_connector_errors(name: str, connector: object) -> list[str]:
    """Check the fields of one connector."""

    # A "parent" of null is allowed here, it means the top level.
    if isinstance(connector, dict) and connector.get("parent", "") is None:
        connector = {key: value for key, value in connector.items() if key != "parent"}

    return _find_item_errors(name, connector, CONNECTOR_FIELDS, ("id",))


def _find_free_end_errors(name: str, entry: object) -> list[str]:
    """Check the saved positions of a connector's free ends and control points."""

    if not isinstance(entry, dict):
        return [f"{name} must be an object."]

    errors = _find_unknown_fields(name, entry, (*CONNECTOR_ENDS, "via"))

    # Each saved end is a point.
    for end in CONNECTOR_ENDS:
        if end in entry:
            point_name = f"{name}, \"{end}\","
            errors += _find_item_errors(point_name, entry[end], POSITION_FIELDS, ("x", "y"))

    # The control points the line passes through are a list of points.
    if "via" not in entry:
        return errors
    if not isinstance(entry["via"], list):
        return errors + [f"{name}, \"via\", must be a list of points."]
    for number, point in enumerate(entry["via"], start=1):
        point_name = f"{name}, control point {number},"
        errors += _find_item_errors(point_name, point, POSITION_FIELDS, ("x", "y"))

    return errors


def _find_item_errors(name: str, item: object, allowed: tuple, required: tuple) -> list[str]:
    """Check the fields of one node, connector or position."""

    if not isinstance(item, dict):
        return [f"{name} must be an object."]

    errors = _find_unknown_fields(name, item, allowed)
    errors += [f"{name} is missing \"{field}\"." for field in required if field not in item]

    # Check that each known field holds the right kind of value.
    for field in allowed:
        is_valid, expected = FIELD_RULES[field]
        if field in item and not is_valid(item[field]):
            errors.append(f"{name}: \"{field}\" must be {expected}.")

    return errors


def _find_unknown_fields(name: str, item: dict, allowed: tuple) -> list[str]:
    """Report field names we do not know, which are often typing mistakes."""

    return [f"{name} has an unknown field \"{field}\"." for field in item if field not in allowed]


def _find_duplicate_ids(graph: dict) -> list[str]:
    """Report IDs that are used more than once by nodes or connectors."""

    errors = []
    seen_ids = set()

    # Nodes and connectors share one set of IDs.
    for item in graph["nodes"] + graph["connectors"]:
        if item["id"] in seen_ids:
            errors.append(f"The ID '{item['id']}' is used more than once.")
        seen_ids.add(item["id"])

    return errors


def _find_missing_references(graph: dict) -> list[str]:
    """Report parents, connector ends and positions that point to nothing."""

    # Collect every place where the graph points to a node.
    references = [(f"The parent of '{item['id']}'", item["parent"])
                  for item in graph["nodes"] + graph["connectors"]
                  if item.get("parent") is not None]
    references += [(f"\"{end}\" of '{connector['id']}'", connector[end])
                   for connector in graph["connectors"]
                   for end in CONNECTOR_ENDS if end in connector]

    node_ids = {node["id"] for node in graph["nodes"]}
    errors = [f"{source} points to '{target}', which is not a node."
              for source, target in references if target not in node_ids]

    # Both the level and the node of an outside position must be nodes.
    named = {node_id for level_id, positions in graph.get("outside", {}).items()
             for node_id in (level_id, *positions)}
    errors += [f"\"outside\" points to '{node_id}', which is not a node."
               for node_id in sorted(named - node_ids)]

    # The layout may also name connectors.
    known_ids = node_ids | {connector["id"] for connector in graph["connectors"]}
    errors += [f"The layout points to '{item_id}', which is not a node or connector."
               for item_id in graph.get("layout", {}) if item_id not in known_ids]

    return errors


def _find_misplaced_parents(graph: dict) -> list[str]:
    """Report connectors that name a level although both ends are attached."""

    return [f"Connector '{connector['id']}' can only have a \"parent\" if an end is free."
            for connector in graph["connectors"]
            if "parent" in connector and all(end in connector for end in CONNECTOR_ENDS)]


def _find_parent_loops(graph: dict) -> list[str]:
    """Report nodes that end up inside themselves."""

    parents = {node["id"]: node["parent"] for node in graph["nodes"] if "parent" in node}

    return [f"Node '{node_id}' ends up inside itself."
            for node_id in parents if _is_inside_itself(node_id, parents)]


def _is_inside_itself(node_id: str, parents: dict) -> bool:
    """Follow the parents of a node to see if they lead back to it."""

    visited = set()
    current = parents.get(node_id)

    # Walk outward until we run out of parents or see one for the second time.
    while current is not None and current not in visited:
        visited.add(current)
        current = parents.get(current)

    return node_id in visited


def _is_text(value: object) -> bool:
    """Check for a piece of text."""

    return isinstance(value, str)


def _is_name(value: object) -> bool:
    """Check for text that can be used as an ID."""

    return isinstance(value, str) and value != ""


def _is_object(value: object) -> bool:
    """Check for a JSON object."""

    return isinstance(value, dict)


def _is_list(value: object) -> bool:
    """Check for a JSON list."""

    return isinstance(value, list)


def _is_arrow(value: object) -> bool:
    """Check for a known arrow style."""

    return value in ARROW_VALUES


def _is_side(value: object) -> bool:
    """Check for a side of a node."""

    return value in SIDE_VALUES


def _is_number(value: object) -> bool:
    """Check for a normal number that can be used as a coordinate."""

    # Python sees True and False as numbers, so rule those out.
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return False

    return isinstance(value, int) or math.isfinite(value)


def _is_size(value: object) -> bool:
    """Check for a number that can be used as a width or height."""

    return _is_number(value) and value > 0


def _is_flag(value: object) -> bool:
    """Check for true or false."""

    return isinstance(value, bool)


# Each field name, how to check its value, and what to tell the user.
FIELD_RULES = {
    "id": (_is_name, "non-empty text"),
    "from": (_is_name, "non-empty text"),
    "to": (_is_name, "non-empty text"),
    "parent": (_is_name, "non-empty text"),
    "nested": (_is_flag, "true or false"),
    "link": (_is_flag, "true or false"),
    "label": (_is_text, "text"),
    "text": (_is_text, "text"),
    "type": (_is_name, "non-empty text"),
    "attachments": (_is_list, "a list"),
    "meta": (_is_object, "an object"),
    "arrow": (_is_arrow, "\"both\", \"tail\" or \"none\""),
    "fromSide": (_is_side, "\"top\", \"right\", \"bottom\" or \"left\""),
    "toSide": (_is_side, "\"top\", \"right\", \"bottom\" or \"left\""),
    "x": (_is_number, "a number"),
    "y": (_is_number, "a number"),
    "z": (_is_number, "a number"),
    "width": (_is_size, "a number above 0"),
    "height": (_is_size, "a number above 0"),
}
