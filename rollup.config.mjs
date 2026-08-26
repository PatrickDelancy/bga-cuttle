import typescript from '@rollup/plugin-typescript';
export default {
  input: 'src/ts/cuttle.ts',
  output: {
    file: 'modules/js/Game.js',
    format: 'es',
    sourcemap: false,
  },
  plugins: [
    typescript({
      tsconfig: './tsconfig.json',
      outDir: 'modules/js',
    }),
  ],
  treeshake: false,
};
