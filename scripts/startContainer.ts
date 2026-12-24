/**
 * Entry point of `Dockerfile.vercel`.
 *
 * The app starts before `intlayer live`: Vercel holds the first request until
 * port 80 listens, so a visitor waking the container up waits for the page
 * instead of getting the 503 of a proxy whose app is not ready.
 */
import { type ChildProcess, spawn } from 'node:child_process';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { connect } from 'node:net';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';

const PUBLIC_PORT = Number(process.env.PORT ?? 80);
const APPLICATION_PORT = 4173;
const STARTUP_TIMEOUT_MS = 30_000;

/** Value of INTLAYER_CLIENT_ID during the image build (`Dockerfile.vercel`). */
const CLIENT_ID_PLACEHOLDER = '__INTLAYER_CLIENT_ID__';

const projectDirectory = join(import.meta.dirname, '..');
const clientDirectory = join(projectDirectory, 'dist');
const binaryDirectory = join(projectDirectory, 'node_modules/.bin');

/**
 * Vercel gives its environment variables to the running container, not to the
 * image build: writes the public access key id in the built client. The secret
 * never goes there.
 */
const writeClientId = async (): Promise<void> => {
  const clientId = process.env.INTLAYER_CLIENT_ID ?? '';

  // The id lands inside JavaScript strings
  if (!/^[\w-]*$/.test(clientId)) {
    throw new Error('INTLAYER_CLIENT_ID has unexpected characters');
  }

  const filePaths = (await readdir(clientDirectory, { recursive: true }))
    .filter((filePath) => /\.(js|html)$/.test(filePath))
    .map((filePath) => join(clientDirectory, filePath));

  await Promise.all(
    filePaths.map(async (filePath) => {
      const content = await readFile(filePath, 'utf8');

      if (!content.includes(CLIENT_ID_PLACEHOLDER)) return;

      await writeFile(
        filePath,
        content.replaceAll(CLIENT_ID_PLACEHOLDER, clientId)
      );
    })
  );
};

/** Whether a server accepts connections on `port`. */
const isListening = (port: number): Promise<boolean> =>
  new Promise((resolve) => {
    const socket = connect(port, 'localhost');

    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('error', () => resolve(false));
  });

const waitUntilListening = async (port: number): Promise<void> => {
  const deadline = Date.now() + STARTUP_TIMEOUT_MS;

  while (!(await isListening(port))) {
    if (Date.now() > deadline) {
      throw new Error(`Nothing listens on port ${port}`);
    }
    await wait(50);
  }
};

const childProcesses: ChildProcess[] = [];

const stop = (exitCode: number): never => {
  for (const childProcess of childProcesses) childProcess.kill('SIGTERM');
  process.exit(exitCode);
};

/** Starts a binary of the project. The container stops with either of them. */
const start = (binary: string, commandArguments: string[]): void => {
  const childProcess = spawn(join(binaryDirectory, binary), commandArguments, {
    cwd: projectDirectory,
    stdio: 'inherit',
  });

  childProcess.once('exit', (exitCode) => stop(exitCode ?? 1));
  childProcess.once('error', (error) => {
    console.error(error);
    stop(1);
  });
  childProcesses.push(childProcess);
};

process.once('SIGTERM', () => stop(0));
process.once('SIGINT', () => stop(0));

await writeClientId();
start('vite', ['preview', '--port', String(APPLICATION_PORT), '--strictPort']);
await waitUntilListening(APPLICATION_PORT);
start('intlayer', ['live', `${PUBLIC_PORT}:${APPLICATION_PORT}`]);
