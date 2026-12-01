// Self-contained: starts tests/serve.js on its own port (5501) so it never collides
// with VS Code Live Server (5500) or any other dev server. reuseExistingServer is off
// on purpose: the audit asserts headers that only tests/serve.js sends.
import { defineConfig } from '@playwright/test';

export const TEST_PORT = 5501;
export const BASE_URL = 'http://127.0.0.1:' + TEST_PORT;

// Two projects. `chromium` runs every *.spec.js except *.gl.spec.js, headless as
// always (often without WebGL; tests/teleop-3d.spec.js forces the no-WebGL fallback
// with a hook and also checks whatever this browser does by itself).
// `chromium-gl` runs only *.gl.spec.js with SwiftShader (software WebGL) switched on;
// each gl spec skips itself with a message when the browser still has no WebGL, so
// `npm test` stays green without it. `npm run test:gl` runs that project alone.
// Playwright's own artefacts go to test-results/playwright (cleared on every run);
// the 3D screenshots and frame-time log are written to test-results/v2.1-3d and kept.
export default defineConfig({
  testDir: 'tests',
  testMatch: /.*\.spec\.js/,
  outputDir: 'test-results/playwright',
  timeout: 30000,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: 'list',
  use: {
    baseURL: BASE_URL,
    viewport: { width: 1280, height: 800 },
    headless: true
  },
  webServer: {
    command: 'node tests/serve.js',
    env: { PORT: String(TEST_PORT) },
    url: BASE_URL + '/',
    reuseExistingServer: false,
    timeout: 10000
  },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' }, testIgnore: /\.gl\.spec\.js$/ },
    {
      name: 'chromium-gl',
      testMatch: /\.gl\.spec\.js$/,
      use: {
        browserName: 'chromium',
        launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }
      }
    }
  ]
});
