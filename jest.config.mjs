import nextJest from 'next/jest.js'

const createJestConfig = nextJest({
  dir: './',
})

// Payload and its dependencies use ESM, which Jest can't handle by default.
// next/jest hardcodes /node_modules/ in transformIgnorePatterns, so we
// override the patterns to transform all node_modules with SWC.
// See: https://github.com/vercel/next.js/issues/35634
function addEsmTransformSupport(jestConfig) {
  return {
    ...jestConfig,
    transformIgnorePatterns: ['^.+\\.module\\.(css|sass|scss)$'],
    transform: {
      ...jestConfig.transform,
      '\\.css$': '<rootDir>/__tests__/helpers/rawTextTransform.cjs',
    },
    moduleNameMapper: {
      // `file.css?raw` → the real file, which rawTextTransform turns into a string export.
      // Listed before next/jest's mappers, which would otherwise stub every .css import.
      '^(.+\\.css)\\?raw$': '$1',
      ...jestConfig.moduleNameMapper,
      // file-type is a pure ESM package that Jest/SWC can't transform.
      // No tests need actual file-type detection, so stub it out.
      '^file-type$': '<rootDir>/__tests__/server/fixtures/fileTypeStub.js',
    },
  }
}

// Claude Code creates ephemeral worktrees under .claude/ for parallel agent
// runs. Their __tests__ directories must not be discovered by Jest.
const ignoredPaths = ['/node_modules/', '/.claude/']

const clientTestConfig = {
  displayName: 'client',
  testEnvironment: 'jsdom',
  clearMocks: true,
  // Sits beside the suites rather than inside client/, so testMatch doesn't collect it as one.
  setupFilesAfterEnv: ['<rootDir>/__tests__/client-setup.ts'],
  testMatch: ['**/__tests__/client/**/*.[jt]s?(x)'],
  testPathIgnorePatterns: ignoredPaths,
}

const serverTestConfig = {
  displayName: 'server',
  testEnvironment: 'node',
  clearMocks: true,
  testMatch: ['**/__tests__/server/*.[jt]s?(x)'],
  testPathIgnorePatterns: ignoredPaths,
}

/** @type {import('jest').Config} */
const config = {
  projects: [
    addEsmTransformSupport(await createJestConfig(clientTestConfig)()),
    addEsmTransformSupport(await createJestConfig(serverTestConfig)()),
  ],
}

export default config
