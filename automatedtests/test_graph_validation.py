"""Tests for finding mistakes in a graph."""

import unittest
from pathlib import Path

from sourcecode.server.graph_file import load_graph
from sourcecode.server.graph_validation import find_graph_errors

EXAMPLE_PATH = Path(__file__).parent.parent / "data" / "example_graph.json"


class GraphValidationTest(unittest.TestCase):
    """Break the example graph in one way at a time and check we notice."""

    def setUp(self) -> None:
        """Start every test with a fresh, correct graph."""

        self.graph = load_graph(EXAMPLE_PATH)

    def assert_error(self, text: str) -> None:
        """Expect exactly one error that mentions the given text."""

        errors = find_graph_errors(self.graph)

        self.assertEqual(len(errors), 1, errors)
        self.assertIn(text, errors[0])

    def test_example_is_valid(self) -> None:
        """The example graph has no mistakes."""

        self.assertEqual(find_graph_errors(self.graph), [])

    def test_file_is_not_an_object(self) -> None:
        """A list instead of an object is reported."""

        self.graph = []
        self.assert_error("JSON object")

    def test_wrong_version(self) -> None:
        """A version we do not know is reported."""

        self.graph["version"] = 2
        self.assert_error("version")

    def test_copied_selection(self) -> None:
        """Text copied in the editor and saved as a file is recognized."""

        self.graph = {"flowgraph": "clip", "source": "graph.json", "nodes": [], "connectors": []}
        self.assert_error("copied selection")

    def test_missing_list(self) -> None:
        """A file without connectors is reported."""

        del self.graph["connectors"]
        self.assert_error("connectors")

    def test_unknown_field(self) -> None:
        """A typing mistake in a field name is reported."""

        self.graph["nodes"][0]["parnet"] = "server"
        self.assert_error("parnet")

    def test_missing_field(self) -> None:
        """A connector without an ID is reported."""

        del self.graph["connectors"][0]["id"]
        self.assert_error("missing \"id\"")

    def test_free_ends_are_allowed(self) -> None:
        """A line may have loose ends, with or without saved positions."""

        del self.graph["connectors"][0]["to"]
        self.graph["connectors"][0]["parent"] = None
        del self.graph["connectors"][1]["from"]
        self.graph["connectors"][1]["parent"] = "server"
        self.graph["layout"]["c2"] = {"from": {"x": 1, "y": 2}}

        self.assertEqual(find_graph_errors(self.graph), [])

    def test_bad_free_end_position(self) -> None:
        """A loose end needs a proper point."""

        self.graph["layout"]["c1"] = {"to": {"x": 1}}
        self.assert_error("missing \"y\"")

    def test_control_points_are_allowed(self) -> None:
        """A line may pass through control points."""

        self.graph["layout"]["c1"] = {"via": [{"x": 1, "y": 2}, {"x": 3, "y": 4}]}
        self.assertEqual(find_graph_errors(self.graph), [])

    def test_bad_control_points(self) -> None:
        """Control points are a list of proper points."""

        self.graph["layout"]["c1"] = {"via": {"x": 1, "y": 2}}
        self.assert_error("must be a list of points")
        self.graph["layout"]["c1"] = {"via": [{"x": 1}]}
        self.assert_error("control point 1, is missing \"y\"")

    def test_parent_on_attached_connector(self) -> None:
        """A line with both ends attached has no level of its own."""

        self.graph["connectors"][0]["parent"] = "server"
        self.assert_error("parent")

    def test_missing_connector_parent(self) -> None:
        """A level that does not exist is reported."""

        del self.graph["connectors"][0]["to"]
        self.graph["connectors"][0]["parent"] = "ghost"
        self.assert_error("ghost")

    def test_wrong_value_type(self) -> None:
        """A number used as an ID is reported instead of crashing."""

        self.graph["nodes"][0]["id"] = ["editor"]
        self.assert_error("\"id\" must be")

    def test_tail_arrow(self) -> None:
        """An arrow at the "from" end only is allowed."""

        self.graph["connectors"][0]["arrow"] = "tail"

        self.assertEqual(find_graph_errors(self.graph), [])

    def test_unknown_arrow(self) -> None:
        """An arrow style we do not know is reported."""

        self.graph["connectors"][0]["arrow"] = "left"
        self.assert_error("arrow")

    def test_bad_position(self) -> None:
        """A coordinate that is not a number is reported."""

        self.graph["layout"]["editor"]["x"] = True
        self.assert_error("\"x\" must be")

    def test_node_size(self) -> None:
        """A node can have a size, but not an impossible one."""

        self.graph["layout"]["editor"].update(width=200, height=80)
        self.assertEqual(find_graph_errors(self.graph), [])

        self.graph["layout"]["editor"]["width"] = 0
        self.assert_error("width")

    def test_nested_flag(self) -> None:
        """A node can be marked as nested, with true or false only."""

        self.graph["nodes"][0]["nested"] = True
        self.assertEqual(find_graph_errors(self.graph), [])

        self.graph["nodes"][0]["nested"] = "yes"
        self.assert_error("nested")

    def test_duplicate_id(self) -> None:
        """A node and a connector cannot share an ID."""

        self.graph["connectors"][0]["id"] = "editor"
        self.assert_error("more than once")

    def test_missing_connector_end(self) -> None:
        """A connector to a node that does not exist is reported."""

        self.graph["connectors"][0]["to"] = "ghost"
        self.assert_error("ghost")

    def test_missing_parent(self) -> None:
        """A parent that does not exist is reported."""

        self.graph["nodes"][2]["parent"] = "ghost"
        self.assert_error("ghost")

    def test_missing_layout_node(self) -> None:
        """A position for a node that does not exist is reported."""

        self.graph["layout"]["ghost"] = {"x": 0, "y": 0}
        self.assert_error("ghost")

    def test_attachments(self) -> None:
        """Text boxes and unknown kinds of attachment are accepted."""

        self.graph["nodes"][0]["attachments"] = [
            {"type": "text", "text": "Long"},
            {"type": "from the future", "anything": 1},
        ]

        self.assertEqual(find_graph_errors(self.graph), [])

    def test_bad_attachment(self) -> None:
        """An attachment without a type is reported."""

        self.graph["nodes"][0]["attachments"] = [{"text": "Short"}]
        self.assert_error("type")

    def test_bad_text_box(self) -> None:
        """A text box only takes text."""

        self.graph["nodes"][0]["attachments"] = [{"type": "text", "text": 5}]
        self.assert_error("text")

    def test_sides(self) -> None:
        """Line ends can name a side of their node."""

        self.graph["connectors"][0].update(fromSide="left", toSide="top")

        self.assertEqual(find_graph_errors(self.graph), [])

    def test_bad_side(self) -> None:
        """An unknown side is reported."""

        self.graph["connectors"][0]["toSide"] = "middle"
        self.assert_error("toSide")

    def test_connector_attachments(self) -> None:
        """A connector cannot have attachments yet."""

        self.graph["connectors"][0]["attachments"] = []
        self.assert_error("attachments")

    def test_outside_positions(self) -> None:
        """Saved positions of outside nodes are accepted."""

        self.graph["outside"] = {"server": {"editor": {"x": 1, "y": 2}}}

        self.assertEqual(find_graph_errors(self.graph), [])

    def test_outside_link(self) -> None:
        """An outside node can be linked to a level, with true or false only."""

        self.graph["outside"] = {"server": {"editor": {"x": 1, "y": 2, "link": True}}}
        self.assertEqual(find_graph_errors(self.graph), [])
        self.graph["outside"]["server"]["editor"]["link"] = "yes"
        self.assert_error("link")

    def test_missing_outside_node(self) -> None:
        """An outside position for a node that does not exist is reported."""

        self.graph["outside"] = {"server": {"ghost": {"x": 1, "y": 2}}}
        self.assert_error("ghost")

    def test_bad_outside_shape(self) -> None:
        """The outside section must be an object of objects."""

        self.graph["outside"] = {"server": []}
        self.assert_error("outside")

    def test_parent_loop(self) -> None:
        """Two nodes that contain each other are both reported."""

        self.graph["nodes"][1]["parent"] = "loader"

        errors = find_graph_errors(self.graph)

        self.assertEqual(len(errors), 2, errors)


if __name__ == "__main__":
    unittest.main()
