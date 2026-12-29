import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/node_modules/**',
      '**/coverage/**',
      '**/vendor/**',
      '**/.agents/**/fixtures/**',
      'artwork/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.js', '**/*.mjs', '**/*.cjs'],
    languageOptions: {
      globals: {
        module: 'readonly',
        require: 'readonly',
        process: 'readonly',
        __dirname: 'readonly',
        console: 'readonly',
        // Standard Node globals used by scripts (e.g. the browser smoke).
        setTimeout: 'readonly',
        fetch: 'readonly',
      },
    },
  },
  {
    // Plain-JS browser module served to the Web UI (marked/KaTeX are globals
    // injected by their vendored <script> tags).
    files: ['packages/cli/src/server/modernView.js'],
    languageOptions: {
      globals: {
        window: 'readonly',
        marked: 'readonly',
        katex: 'readonly',
      },
    },
    rules: {
      // ANSI sanitization intentionally matches ESC/BEL control characters.
      'no-control-regex': 'off',
    },
  },
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
);
