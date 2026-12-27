import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';

export default tseslint.config(
  {
    ignores: [
      'node_modules/**',
      'dist/**',
      'release/**',
      'coverage/**',
      'saves/**',
      'logs/**',
      'public/**',
      '*.config.js',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2022,
      globals: {
        ...globals.browser,
        ...globals.worker,
        __APP_VERSION__: 'readonly',
      },
    },
    plugins: {
      'react-hooks': reactHooks,
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      'max-lines': ['error', { max: 400, skipBlankLines: true, skipComments: true }],
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      'no-console': 'warn',
    },
  },
  // Enforce unidirectional architecture: pure engine, core OOP kernel, and worker layers must never import UI, React, or stores.
  {
    files: ['src/engine/**/*.{ts,tsx}', 'src/core/**/*.{ts,tsx}', 'src/worker/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: 'react', message: 'Core, engine, and worker layers must stay framework-free (no React imports).' },
            { name: 'react-dom', message: 'Core, engine, and worker layers must stay framework-free (no ReactDOM imports).' },
            { name: 'zustand', message: 'Core, engine, and worker layers must not depend on UI state stores.' },
          ],
          patterns: [
            {
              group: ['**/components/**', '../components/**', '../../components/**'],
              message: 'Core, engine, and worker layers must not import UI components.',
            },
            {
              group: ['**/store/**', '../store/**', '../../store/**'],
              message: 'Core, engine, and worker layers must not import Zustand stores.',
            },
            {
              group: ['**/hooks/**', '../hooks/**', '../../hooks/**'],
              message: 'Core, engine, and worker layers must not import React hooks.',
            },
            {
              group: ['**/workspaces/**', '**/shared-ui/**', '**/app/**'],
              message: 'Core, engine, and worker layers must not depend on workspaces, shared-ui, or app shell.',
            },
          ],
        },
      ],
    },
  },
  // Platform adapter layer must stay framework-free and independent of UI/workspaces.
  {
    files: ['src/platform/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: 'react', message: 'Platform adapter layer must stay React-free.' },
            { name: 'react-dom', message: 'Platform adapter layer must stay ReactDOM-free.' },
          ],
          patterns: [
            {
              group: ['**/components/**', '**/shared-ui/**', '**/workspaces/**', '**/app/**'],
              message: 'Platform layer must not depend on UI components or workspaces.',
            },
          ],
        },
      ],
    },
  },
  // Shared-UI layer must never depend on specific business workspaces or app shell.
  {
    files: ['src/shared-ui/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/workspaces/**', '**/app/**'],
              message: 'shared-ui must remain workspace-agnostic (no workspace or app shell imports).',
            },
          ],
        },
      ],
    },
  },
  // Cross-workspace physical isolation lock: each workspace is strictly forbidden from importing sibling workspaces or app shell.
  ...['hub', 'net-sim', 'crypto-lab', 'dpi-range', 'pvp-arena', 'compute-grid'].map((ws) => ({
    files: [`src/workspaces/${ws}/**/*.{ts,tsx}`],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            ...['hub', 'net-sim', 'crypto-lab', 'dpi-range', 'pvp-arena', 'compute-grid']
              .filter((other) => other !== ws)
              .map((other) => ({
                group: [`**/workspaces/${other}/**`, `../${other}/**`, `../../${other}/**`],
                message: `Workspace "${ws}" must NOT import sibling workspace "${other}". Exchange data via src/platform/artifactExchange or reuse src/core & src/shared-ui.`,
              })),
            {
              group: ['**/app/**', '../../app/**'],
              message: 'Workspaces must not depend on src/app shell.',
            },
          ],
        },
      ],
    },
  })),
  // Store layer must never import UI components.
  {
    files: ['src/store/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/components/**', '../components/**', '../../components/**'],
              message: 'Store layer must not import UI components.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['tests/**/*.{ts,tsx,mjs}'],
    languageOptions: {
      ecmaVersion: 2022,
      globals: {
        ...globals.browser,
        ...globals.node,
        __APP_VERSION__: 'readonly',
      },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      'no-console': 'off',
    },
  },
  {
    files: ['electron/**/*.cjs'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'commonjs',
      globals: {
        ...globals.node,
      },
    },
    rules: {
      'max-lines': ['error', { max: 380, skipBlankLines: true, skipComments: true }],
      '@typescript-eslint/no-require-imports': 'off',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      'no-console': 'off',
    },
  }
);
