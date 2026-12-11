export default [
  "**/dist/**",
  "**/node_modules/**",
  "**/.next/**",
  "**/out/**",
  "**/next-env.d.ts",
  "**/CHANGELOG.md", // Changesets writes the changelogs
  "**/oxlint.config.ts", // oxlint config files use .ts extensions which TypeScript doesn't normally allow
  "config/oxlint/**", // the same, for the shared rule sets that the root config imports
];
