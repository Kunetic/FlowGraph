# ----------------
# PROJECT SPECIFIC
# ----------------

# PROJECT FOLDER STRUCTURE
- sourcecode/server/: the Python server code
- sourcecode/editor/: HTML and JavaScript editor / viewer code

# PROJECT GOALS
Build a general-purpose node-based graph tool that:
- Uses JSON as file format
- A flow-graph comprises of nodes and connectors (lines, arrows) that connect the nodes
- Nodes and lines have optional text labels
- Nodes and lines have optional meta data
- Supports node nesting: a node can contain its own node-graph
- Includes automatic layout node placement
- Flow-graphs can be viewed and edited in an html-based editor, by default in 2D but also supports 3D
- The editor uses a small local Python server
- Runs on Linux, Windows and macOS

The use-case of the flow-graphs is to be able to:
- Visualize complex systems and relationships
- Design systems in an intuitive way
- Discuss systems and code architecture efficiently (humans and AIs alike), it should be easy to share or co-edit a flow-graph with an AI agent.

A long term goal is to be able to take a code project (or possibly other data sources like a narrative script), 
and create a flow-diagram overview of it.
The overview can create insight into the system's architecture, 
and allow for more effective discussions and improvements to the system.

# PROJECT DESIGN
- Keep the graph data in one place in memory. The viewer / editor page only displays it.

# ----------------
# PROJECT AGNOSTIC
# ----------------

# ADDITIONAL RULES AND GUIDELINES
Carefully read these additional .md files, and follow the instructions in them:
- .agents/ARCHITECTURE.md
- .agents/CODE.md
- .agents/FORMATTING.md
- .agents/RESPONSES.md
- .agents/WORKFLOW.md (includes the planning workflow)
- .agents/ROBOTICS.md

# SKILLS
Skills are located in .agents/skills

# GENERAL FOLDER STRUCTURE
- scripts/: executable entry points.
- sourcecode/: non executable code files.
- configuration/: shared runtime settings and selectable experiment profiles.
- automatedtests/: automated tests named test_<topic>.<extension>
- data/: collected, downloaded, generated, any data the project needs.
- assets/: models, textures, materials, prefabs etc.
- research/: experiment results, failed approaches and research decisions.
