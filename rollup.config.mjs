import typescript from '@rollup/plugin-typescript';
import fs from 'node:fs';

const helperOutputFiles = [
  'modules/js/cuttle/cuttle-cards.js',
  'modules/js/cuttle/cuttle-players.js',
  'modules/js/cuttle/cuttle-rules.js',
  'modules/js/cuttle/cuttle-states.js',
];

function combineGameModules() {
  return {
    name: 'combine-game-modules',
    buildStart() {
      for (const file of helperOutputFiles) {
        if (fs.existsSync(file))
          fs.rmSync(file);
      }
    },
    generateBundle(_options, bundle) {
      const mainChunk = Object.values(bundle).find(
        (item) => item.type === 'chunk' && item.name === 'cuttle'
      );
      const helperChunks = Object.values(bundle).filter(
        (item) => item.type === 'chunk' && item.name.startsWith('cuttle/cuttle-')
      );

      if (!mainChunk || helperChunks.length !== 4)
        throw new Error('Expected the main game chunk and four helper chunks');

      mainChunk.code = helperChunks.map((chunk) => chunk.code).join('\n') + mainChunk.code;
      for (const chunk of helperChunks)
        delete bundle[chunk.fileName];
    },
  };
}

export default {
  input: {
    cuttle: 'src/ts/cuttle.ts',
    'cuttle/cuttle-cards': 'src/ts/cuttle/cuttle-cards.ts',
    'cuttle/cuttle-players': 'src/ts/cuttle/cuttle-players.ts',
    'cuttle/cuttle-rules': 'src/ts/cuttle/cuttle-rules.ts',
    'cuttle/cuttle-states': 'src/ts/cuttle/cuttle-states.ts',
  },
  output: {
    dir: '.',
    entryFileNames: ({ name }) => name.startsWith('cuttle/')
      ? `modules/js/${name}.js`
      : `${name}.js`,
    format: 'es',
    sourcemap: false,
    inlineDynamicImports: false,
  },
  plugins: [
    typescript({
      tsconfig: './tsconfig.json',
      outDir: 'modules/js',
    }),
    combineGameModules(),
  ],
  treeshake: false,
};
