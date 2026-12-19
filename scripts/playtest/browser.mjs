import { constants } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import process from 'node:process';

export const MAC_BROWSER_VERSION = '145.0.7632.6';

export async function playtestTool(host, name) {
  if (host.platform !== 'darwin') return name;
  for (const prefix of ['/opt/homebrew/bin', '/usr/local/bin']) {
    const path = join(prefix, name);
    if (
      await host.fs.access(path, constants.X_OK).then(
        () => true,
        () => false,
      )
    )
      return path;
  }
  throw new Error(`Homebrew ${name} is unavailable`);
}

export async function browserLaunch(host) {
  const tool = await playtestTool(host, 'playwright-cli');
  const command = host.platform === 'darwin' ? host.node : tool;
  const prefix = host.platform === 'darwin' ? [tool] : [];
  if (host.platform !== 'darwin') return { command, prefix, config: {} };

  const local = join(host.cwd, '.playtest/tools/playwright-cli');
  const codex = join(host.codexHome, 'skills/playwright');
  const skill = await host.fs.lstat(local).then(
    () => local,
    (error) => {
      if (error.code !== 'ENOENT') throw error;
      return codex;
    },
  );
  await host.fs.access(join(skill, 'SKILL.md'), constants.R_OK);
  const configPath = join(skill, 'references/local-browser.json');
  const config = JSON.parse(await host.fs.readFile(configPath, 'utf8'));
  const executable = config?.browser?.launchOptions?.executablePath;
  if (
    config?.browser?.browserName !== 'chromium' ||
    typeof executable !== 'string' ||
    !isAbsolute(executable)
  )
    throw new Error('Playwright skill config must name an absolute Chromium executable');
  if (!executable.endsWith('/Google Chrome for Testing'))
    throw new Error('Playwright skill config must select Chrome for Testing');
  await host.fs.access(executable, constants.X_OK);
  const version = (await host.run(executable, ['--version'], { timeoutMs: 5000 })).trim();
  if (version !== `Google Chrome for Testing ${MAC_BROWSER_VERSION}`)
    throw new Error(`expected Chrome for Testing ${MAC_BROWSER_VERSION}; found ${version}`);
  const { launchOptions, contextOptions } = config.browser;
  if (contextOptions?.viewport === null)
    throw new Error('Uplift playtest requires a fixed viewport');
  if (
    Object.keys(config).some((key) => key !== 'browser') ||
    Object.keys(config.browser).some(
      (key) => !['browserName', 'launchOptions', 'contextOptions'].includes(key),
    ) ||
    Object.keys(launchOptions).some((key) => key !== 'executablePath') ||
    (contextOptions !== undefined &&
      (!contextOptions ||
        Array.isArray(contextOptions) ||
        typeof contextOptions !== 'object' ||
        Object.keys(contextOptions).some(
          (key) => !['viewport', 'deviceScaleFactor'].includes(key),
        )))
  )
    throw new Error('Playwright skill config must describe an owned local browser');
  return { command, prefix, config, configPath, skill, executable, version: MAC_BROWSER_VERSION };
}

export function browserEnvironment(directory) {
  const env = Object.fromEntries(
    Object.keys(process.env)
      .filter((name) => name.startsWith('PLAYWRIGHT_MCP_'))
      .map((name) => [name, undefined]),
  );
  return { ...env, PWTEST_CLI_GLOBAL_CONFIG: directory, NO_UPDATE_NOTIFIER: '1' };
}

export async function verifyBrowser(cli, version) {
  if (!version) return;
  const product = await cli([
    '--raw',
    'run-code',
    `async page => {
    const session = await page.context().newCDPSession(page);
    try { return (await session.send('Browser.getVersion')).product; }
    finally { await session.detach(); }
  }`,
  ]);
  if (product.trim().replace(/^"|"$/g, '') !== `Chrome/${version}`)
    throw new Error(
      `launched browser ${product.trim()} does not match Chrome for Testing ${version}`,
    );
}
