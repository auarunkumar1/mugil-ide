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
      'mobile/android/**',
      'mobile/www/**',
      'mobile/node_modules/**',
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
        Buffer: 'readonly',
        __dirname: 'readonly',
        console: 'readonly',
        // Standard Node globals used by scripts (e.g. the browser smoke).
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
        setInterval: 'readonly',
        clearInterval: 'readonly',
        fetch: 'readonly',
      },
    },
  },
  {
    // Android-first mobile UI modules (bundled by scripts/embed-mobile-ui.mjs).
    files: ['packages/cli/src/mobile/**/*.js', 'mobile/shell/**/*.js'],
    languageOptions: {
      globals: {
        window: 'readonly',
        document: 'readonly',
        navigator: 'readonly',
        location: 'readonly',
        history: 'readonly',
        localStorage: 'readonly',
        sessionStorage: 'readonly',
        fetch: 'readonly',
        WebSocket: 'readonly',
        FileReader: 'readonly',
        File: 'readonly',
        FormData: 'readonly',
        Blob: 'readonly',
        URL: 'readonly',
        URLSearchParams: 'readonly',
        CSS: 'readonly',
        Event: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
        setInterval: 'readonly',
        clearInterval: 'readonly',
        requestAnimationFrame: 'readonly',
        console: 'readonly',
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
