import { defineConfig } from "oxlint";

export default defineConfig({
  plugins: ["import", "react", "react-perf"],
  rules: {
    "react/jsx-filename-extension": ["error", { extensions: [".jsx", ".tsx"] }], // default is .jsx and we need .tsx as well
    "react/jsx-max-depth": ["error", { max: 10 }], // default of 2 is too small
    "react/no-unstable-nested-components": "off", // nested component definitions are sometimes necessary
    "import/no-unassigned-import": ["error", { allow: ["**/*.css"] }], // allow importing CSS files without assigning them to a variable
    "react/forbid-component-props": "off", // className on components is standard React
    "react/jsx-props-no-spreading": "off", // too convenient to disallow spreading props
    "react/only-export-components": ["error", { allowConstantExport: true }],
    "react/react-in-jsx-scope": "off", // not needed with modern React
    "react-perf/jsx-no-jsx-as-prop": "off", // premature optimization
    "react-perf/jsx-no-new-function-as-prop": "off", // premature optimization
    "react-perf/jsx-no-new-object-as-prop": "off", // premature optimization
  },
});
