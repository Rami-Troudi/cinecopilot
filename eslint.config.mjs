import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import hooks from 'eslint-plugin-react-hooks';
export default tseslint.config(
 {ignores:['**/node_modules/**','**/.next/**','**/dist/**','artifacts/**','apps/web/public/**','apps/web/next-env.d.ts']},
 js.configs.recommended,...tseslint.configs.recommended,
 {files:['apps/web/**/*.{ts,tsx}'],plugins:{'react-hooks':hooks},rules:{
 'react-hooks/rules-of-hooks':'error','react-hooks/exhaustive-deps':'warn',
 '@typescript-eslint/no-explicit-any':'error','@typescript-eslint/no-unused-vars':['error',{argsIgnorePattern:'^_'}],
 'no-empty':['error',{allowEmptyCatch:true}]
 }}
);
