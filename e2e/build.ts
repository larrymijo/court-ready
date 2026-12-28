import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const PORT = 8155;

/** The address the build was made for: "/court-ready" for GitHub Pages, "" otherwise. */
export function basePath(): string {
  const page = join(__dirname, '../dist/index.html');
  if (!existsSync(page)) throw new Error('There is no web build in dist. Run "npm run build:web" first.');
  return /src="([^"]*)\/_expo\//.exec(readFileSync(page, 'utf8'))?.[1] ?? '';
}
