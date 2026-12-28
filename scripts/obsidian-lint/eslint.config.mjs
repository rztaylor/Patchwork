import tseslint from "typescript-eslint";
import obsidianmd from "eslint-plugin-obsidianmd";

export default tseslint.config(
  ...obsidianmd.configs.recommended,
  {
    files: ["src/**/*.ts"],
    languageOptions: { parser: tseslint.parser, parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
  },
  {
    // The directory's scan warns of it in types too, which obsidianmd/no-global-this skips (PAT-129, PAT-279).
    files: ["src/**/*.ts"],
    rules: {
      "no-restricted-syntax": ["error", { selector: "Identifier[name='globalThis']", message: "Write `typeof window` for the type of a window, or use the window itself: the directory's scan warns of globalThis." }],
    },
  },
);
