// Flat config (ESLint v9+). 入门级规则，避免对现有代码做破坏性改写。
import js from '@eslint/js';
import globals from 'globals';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';

export default [
  {
    ignores: ['lib/**', 'node_modules/**', '.opensource-mirror/**', '**/*.tgz'],
  },
  js.configs.recommended,
  {
    files: ['src/**/*.js', 'scripts/**/*.{js,mjs}', 'test/**/*.js'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      parserOptions: {
        ecmaFeatures: { jsx: true },
      },
      globals: {
        ...globals.node,
        ...globals.browser,
        ...globals.es2023,
      },
    },
    rules: {
      // Allow full-width spacing characters in string / template / comment text.
      'no-irregular-whitespace': ['error', { skipStrings: true, skipTemplates: true, skipComments: true }],
      // 项目里有大量 `const noop = () => {}` 之类意图明确的占位
      'no-empty': ['warn', { allowEmptyCatch: true }],
      // 避免误报：解构里收集剩余字段，或占位参数
      'no-unused-vars': [
        'warn',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrors: 'none',
          ignoreRestSiblings: true,
        },
      ],
      'no-undef': 'error',
      // 允许 console / 空块里 fall-through
      'no-console': 'off',
    },
  },
  {
    // client 子目录是 React（flat config 下独立声明 plugin + 规则）
    files: ['src/client/**/*.js', 'scripts/preview/**/*.js'],
    plugins: {
      react,
      'react-hooks': reactHooks,
    },
    rules: {
      'react/jsx-uses-react': 'error',
      'react/jsx-uses-vars': 'error',
      'react/jsx-no-undef': 'error',
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
    },
  },
];
