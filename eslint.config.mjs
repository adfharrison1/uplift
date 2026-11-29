import eslint from '@eslint/js';
import eslintConfigPrettier from 'eslint-config-prettier';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: ['dist/**', 'node_modules/**', 'coverage/**', 'public/**', 'logs/**', 'saves/**'],
  },
  eslint.configs.recommended,
  ...tseslint.configs.strict,
  ...tseslint.configs.stylistic,
  {
    files: [
      'src/**/*.ts',
      'tests/**/*.ts',
      'vitest.config.ts',
      'vite.config.ts',
      'eslint.config.mjs',
    ],
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { prefer: 'type-imports', fixStyle: 'inline-type-imports' },
      ],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/array-type': 'off',
    },
  },
  {
    files: ['src/domain/**/*.ts', 'src/content/**/*.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'CallExpression[callee.object.name="Math"][callee.property.name="random"]',
          message:
            'Math.random() is banned in domain and content layers. Use injected SeededRandom.',
        },
        {
          selector: 'CallExpression[callee.object.name="Date"][callee.property.name="now"]',
          message:
            'Date.now() is banned in domain and content layers. Keep domain logic deterministic.',
        },
        {
          selector: 'CallExpression[callee.object.name="performance"][callee.property.name="now"]',
          message:
            'performance.now() is banned in domain and content layers. Keep domain logic deterministic.',
        },
        {
          selector: 'NewExpression[callee.name="Date"]',
          message:
            'new Date() is banned in domain and content layers. Keep domain logic deterministic.',
        },
      ],
    },
  },
  {
    files: ['src/application/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['node:*'],
              message:
                'node: built-in imports are banned in the application layer. Use domain ports and injected clocks.',
            },
          ],
        },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: 'CallExpression[callee.object.name="Math"][callee.property.name="random"]',
          message:
            'Math.random() is banned in the application layer. Use injected SeededRandom via SimulationCoordinator.',
        },
        {
          selector:
            'CallExpression[callee.type="MemberExpression"][callee.computed=true][callee.object.name="Math"][callee.property.type="Literal"][callee.property.value="random"]',
          message:
            'Math["random"]() is banned in the application layer. Use injected SeededRandom.',
        },
        {
          selector:
            'CallExpression[callee.type="MemberExpression"][callee.computed=true][callee.object.name="Date"][callee.property.type="Literal"][callee.property.value="now"]',
          message: 'Date["now"]() is banned in the application layer. Use TelemetryClock.',
        },
        {
          selector:
            'CallExpression[callee.type="MemberExpression"][callee.computed=true][callee.object.name="performance"][callee.property.type="Literal"][callee.property.value="now"]',
          message: 'performance["now"]() is banned in the application layer. Use TelemetryClock.',
        },
        {
          selector: 'CallExpression[callee.object.name="Date"][callee.property.name="now"]',
          message:
            'Date.now() is banned in the application layer. Use TelemetryClock from domain ports.',
        },
        {
          selector: 'CallExpression[callee.object.name="performance"][callee.property.name="now"]',
          message:
            'performance.now() is banned in the application layer. Use TelemetryClock from domain ports.',
        },
        {
          selector: 'NewExpression[callee.name="Date"]',
          message:
            'new Date() is banned in the application layer. Use TelemetryClock from domain ports.',
        },
        {
          selector: 'CallExpression[callee.name="require"]',
          message: 'CommonJS require() is banned in the application layer.',
        },
        {
          selector: "ImportExpression[source.type!='Literal']",
          message:
            'Non-literal dynamic import() is banned in the application layer. Use static imports.',
        },
      ],
    },
  },
  eslintConfigPrettier,
);
