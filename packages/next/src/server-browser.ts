// The `browser` export condition of `@relevan-dev/next/server` resolves to
// this file, so a bundle for the page gets no server code and fails at once.

throw new Error(
  "@relevan-dev/next/server holds a secret API key and must not run in a browser. Import it only in server code: a server component, a server action, or a route handler.",
);

export {};
