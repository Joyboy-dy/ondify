# Development-only mode

A development mode may make frontend work easier (for example, working on screens without
signing in). It is written in phase 1 of the roadmap, together with authentication.

## Rules

- Explicitly isolated: enabled by one dedicated variable, off by default.
- Impossible to enable in production: the API refuses to start if it is on while `NODE_ENV`
  is `production`.
- Never works on production data or production environments.
- When it is off, authentication, permissions, tokens, redirects and every other protection
  are fully restored: nothing in the normal code path depends on it.
- Covered by a test that proves the production refusal.
