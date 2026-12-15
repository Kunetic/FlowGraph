# Making a flow-graph of a code project (guide for AI agents)

You are asked to read a code project and write a flow-graph of it.
The result is one JSON file that people open in the FlowGraph editor.
Read the file format first: `sourcecode/editor/file_format.md` in the FlowGraph repository.
It has the fields, the rules and an example.
This page adds what is special about drawing a code project.

## Where to save it

Save the file in the analyzed project, for example `.flowgraph/architecture.json`.
It then lives in version control next to the code it describes.

## What to draw

- One node per module or component that matters. Skip tiny helpers.
- Folders and packages become nodes that contain their modules, using `parent`.
- A connector means "uses": imports, calls, reads from, sends to.
- Give a connector a short `label` when the reason is not obvious, like "HTTP" or "reads".
- Use `meta` for facts that are not a title, such as `"file": "src/server/web.py"`.
- Use a `text` attachment for a longer explanation, written in Markdown.
- Aim for 10 to 40 nodes in total. Too many nodes make the picture useless.
  Put detail one level down, inside a parent node.
- Leave out `layout`. The editor places nodes automatically.
- Short snake_case names work well as IDs.

## Check your work

Run this from the FlowGraph repository folder:

```
python3 -m scripts.check_graph path/to/architecture.json
```

It lists every problem in plain English and exits with code 1 if there are any.
Fix them all and run it again until it says "The graph is valid."

## Look at it

```
python3 -m scripts.start_editor path/to/architecture.json
```

This starts the editor and opens your browser.
