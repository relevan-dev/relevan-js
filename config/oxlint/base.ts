import { defineConfig } from "oxlint";

import ignorePatterns from "./ignore-patterns.ts";

export default defineConfig({
  plugins: ["eslint", "import", "oxc", "promise", "typescript"],
  ignorePatterns,
  // Oxlint accepts these options only in a root config. A package config is
  // the root config when `pnpm lint` runs in the package, so the options apply.
  // The VS Code extension loads each package config as a nested config. Oxlint
  // 1.55 and later ignores inherited root-only options in a nested config, so
  // the editor gets them from `.vscode/settings.json` (oxc-project/oxc#19932).
  // A config that spreads `base` and sets its own `extends` must keep
  // `...(base.extends ?? [])`, or the options stop without an error.
  extends: [
    defineConfig({
      plugins: [],
      options: {
        typeAware: true,
        typeCheck: true,
        reportUnusedDisableDirectives: "error",
      },
    }),
  ],
  categories: {
    correctness: "error",
    suspicious: "error",
    pedantic: "error",
    perf: "error",
    style: "error",
    restriction: "error",
  },
  rules: {
    "eslint/capitalized-comments": "off", // arbitrary style nitpick
    "eslint/func-style": "off", // arrow fns and function declarations are both used, no need to force one
    "eslint/id-length": [2, { exceptions: ["T", "K", "a", "b", "c", "i", "j", "k"] }],
    "eslint/init-declarations": "off", // declare-then-assign (try/catch, conditional init) is common
    "eslint/max-lines-per-function": ["error", { max: 100 }], // default of 50 is too small for some React components
    "eslint/max-params": ["error", { max: 5 }], // functions with >5 params should use an options object
    "eslint/max-statements": ["error", { max: 50 }], // default of 10 is too few
    "eslint/no-console": "off", // used broadly for lambda/CloudWatch output and client error logging, not all funneled through `debug`
    "eslint/no-continue": "off", // continue in loops is fine/readable here
    "eslint/no-inline-comments": "off", // inline comments are useful for brief clarifications
    "eslint/no-magic-numbers": "off", // too strict, most numbers are self-evident in context (ports, limits, indices)
    "eslint/no-ternary": "off", // ternaries are idiomatic, especially inline in JSX
    "eslint/no-undefined": "off", // `undefined` is a valid, distinct-from-null value in TS
    "eslint/no-underscore-dangle": "off", // underscore-prefixed keys are required by OpenSearch (_id, _source, _score) and private fields
    "eslint/no-use-before-define": "off", // prevents BLUF code, function declarations are hoisted so no issue
    "eslint/no-void": ["error", { allowAsStatement: true }],
    "eslint/one-var": "off", // one declaration per statement is the convention here
    "eslint/prefer-destructuring": "off", // forced destructuring hurts readability in some cases
    "eslint/prefer-named-capture-group": "off", // named capture groups add verbosity without significant benefit in simple regexes
    "eslint/require-await": "off", // ignored in favor of typescript/require-await which is more accurate for TS code
    "eslint/require-unicode-regexp": "off", // overly strict, unicode flag not always needed
    "eslint/sort-keys": "off", // doesn't auto sort so painful
    "eslint/sort-imports": "off", // conflicts with oxfmt
    "import/consistent-type-specifier-style": "off", // inline vs separate type imports both fine, oxfmt doesn't enforce either
    "import/exports-last": "off", // no benefit to forcing export position
    "import/group-exports": "off", // no benefit to forcing a single combined export statement
    "import/max-dependencies": ["error", { max: 30 }], // default of 10 is too few
    "import/no-named-export": "off", // conflicts with named-exports-only convention
    "import/no-unassigned-import": ["error", { allow: ["zod/compile"] }], // zod/compile only has side effects; import it first in an entry so it compiles every schema
    "import/no-relative-parent-imports": "off", // `../` imports are common and necessary given the folder structure
    "import/prefer-default-export": "off", // conflicts with named-exports-only convention
    "node/no-process-env": "off", // runtime code reads process.env directly; varlock is deploy/build-time only
    "oxc/no-async-await": "off", // async/await is the standard idiom here, not something to avoid
    "oxc/no-optional-chaining": "off", // optional chaining is idiomatic modern TS
    "oxc/no-rest-spread-properties": "off", // rest/spread used throughout for props and object updates
    "typescript/explicit-member-accessibility": "off", // implicit public is fine
    "typescript/explicit-function-return-type": "off", // inferred return types are fine
    "typescript/explicit-module-boundary-types": "off", // inferred return types are fine at module boundaries too
    "typescript/method-signature-style": "off", // both method and property signatures are fine, each has use cases
    "typescript/no-invalid-void-type": ["error", { allowInGenericTypeArguments: true }], // allow void in generic type arguments, e.g. Promise<void>
    "typescript/no-misused-promises": [
      "error",
      {
        checksVoidReturn: {
          // see: https://github.com/orgs/react-hook-form/discussions/9325#discussioncomment-4060566
          attributes: false,
        },
      },
    ],
    "typescript/no-unnecessary-type-conversion": "off", // explicit type conversions can improve clarity
    "typescript/consistent-return": "off", // implicit undefined return is fine
    "typescript/prefer-readonly-parameter-types": "off", // would require readonly wrappers on nearly every param
    "typescript/prefer-readonly": "off", // private fields marked readonly is overly strict
    "typescript/prefer-regexp-exec": "off", // string.match() is more idiomatic than RegExp#exec()
    "typescript/strict-boolean-expressions": "off", // truthy checks on strings/nullables are idiomatic and pervasive
    "typescript/strict-void-return": "off", // void return type checking is too strict for async handlers
    "typescript/dot-notation": "off", // process.env["VAR"] is clearer and more greppable than process.env.VAR for environment variables
  },
  overrides: [
    {
      files: ["**/*.test.ts", "**/*.test.tsx"],
      plugins: ["vitest"],
      rules: {
        "eslint/max-lines-per-function": "off", // test files with many cases legitimately run long
        "typescript/require-await": "off", // async test callbacks without an internal await are common (vitest lifecycle hooks)
        "typescript/unbound-method": "off", // `expect(SomeMock.method).toHaveBeenCalledWith(...)` assertions are not class-method access
        "vitest/max-expects": ["error", { max: 10 }],
        "vitest/no-conditional-in-test": "off", // nullish-coalescing/type-narrowing before assertions, not branching test logic
        "vitest/no-hooks": "off", // hooks (beforeEach/afterAll) are standard test infrastructure
        "vitest/no-importing-vitest-globals": "off", // vitest globals aren't configured in vitest.config.ts, so explicit imports are required
        "vitest/prefer-called-once": "off", // conflicts with prefer-called-times
        "vitest/prefer-called-times": "off", // both styles are fine
        "vitest/prefer-called-with": "off", // toBeCalled is fine, don't need to always use toBeCalledWith
        "vitest/prefer-expect-assertions": "off", // overly strict, not all tests need explicit assertion counts
        "vitest/prefer-import-in-mock": "off", // static imports in mocks are fine
        "vitest/prefer-lowercase-title": "off", // allow uppercase in test names for acronyms (PROD, TEST, DEV)
        "vitest/prefer-strict-boolean-matchers": "off", // toBeTruthy/toBeFalsy are valid and more flexible than toBe(true)/toBe(false)
        "vitest/prefer-strict-equal": "off", // toEqual is fine for most cases
        "vitest/prefer-to-have-been-called-times": "off", // both styles are fine
        "vitest/require-to-throw-message": "off", // toThrow() without message is fine for brevity in tests
        "vitest/prefer-to-be-truthy": "off", // conflicts with vitest/prefer-strict-boolean-matchers
        "vitest/prefer-to-be-falsy": "off", // conflicts with vitest/prefer-strict-boolean-matchers
        "vitest/require-mock-type-parameters": "off", // vi.fn() type inference from usage is sufficient for test mocks
        "vitest/require-test-timeout": "off", // default timeout is fine, no need to annotate every test
        "vitest/valid-title": ["error", { allowArguments: true }], // allow dynamic test titles
      },
    },
    {
      files: ["**/*.config.{ts,js}"],
      rules: {
        "import/no-default-export": "off", // config files are the one place default exports are required (by their consuming tools)
        "import/no-nodejs-modules": "off", // config files can import node modules
      },
    },
  ],
});
