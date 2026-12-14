# GENERAL CODE CONVENTIONS
- Prefer explicit logic over clever abstractions.
- Prefer event-based logic over tick-based checking.

# PYTHON CODE CONVENTIONS
- Type-hint public functions and methods, including their return types.
- Use `pathlib` for path management. Don't use `os.path`.
- Prefer f-strings over `str.format()` or `%` formatting.

# JAVASCRIPT CODE CONVENTIONS
- Use plain JavaScript with ES modules (import / export). No TypeScript, no build step.
- Don't add a UI framework such as React or Vue.
- Describe parameter and return types of exported functions with JSDoc comments.
- Use `const` by default, `let` when the value changes, never `var`.
- Use `===` and `!==`, not `==` and `!=`.
- Use `async` / `await` instead of `.then()` chains.
- Use camelCase for functions and variables, PascalCase for classes, snake_case for file names.