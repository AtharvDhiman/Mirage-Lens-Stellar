import ts from 'typescript-eslint'
export default ts.config(
  {
    ignores: [
      '.local/**',
      'target/**',
      'dist/**',
      'public/**',
      'test-results/**',
      'playwright-report/**',
    ],
  },
  ...ts.configs.recommended,
  {
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
)
