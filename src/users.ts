import { isServer } from '@ashetm/platform';

import { getDownloadsBulk } from './downloads.ts';
import type { DownloadPeriod, DownloadsPoint } from './downloads.types.ts';
import { NpmApiError } from './error.ts';
import type { NpmApiOptions } from './options.ts';
import { getRegistryUrl } from './options.ts';
import { requestJson } from './request.ts';
import { MAX_SEARCH_SIZE, searchPackages } from './search.ts';
import type { SearchPackage, SearchResult } from './search.types.ts';

// An npm username or org name: not empty, URL-safe, no `/`
const isValidAccountName: (name: string) => boolean = (name) =>
  typeof name === 'string' && name.length > 0 && name.trim() === name && encodeURIComponent(name) === name;

const assertAccountName: (name: string, label: string) => void = (name, label) => {
  if (!isValidAccountName(name)) {
    throw new NpmApiError(`Invalid npm ${label}: ${JSON.stringify(name)}`, { code: 'invalid-name', url: '' });
  }
};

// `{ "react": "write", ... }` → sorted names
const toSortedNames: (raw: Record<string, unknown>, url: string) => string[] = (raw, url) => {
  if (!Object.values(raw).every((access) => typeof access === 'string')) {
    throw new NpmApiError(`Unexpected response from ${url}: package list`, { code: 'invalid-response', url });
  }

  return Object.keys(raw).sort();
};

// Every page of `maintainer:{username}`, keeping the packages that really list this maintainer, sorted by name
const searchMaintainerPackages: (username: string, options?: NpmApiOptions) => Promise<SearchPackage[]> = async (username, options) => {
  const packages: Map<string, SearchPackage> = new Map();

  for (let from: number = 0; ; from += MAX_SEARCH_SIZE) {
    const page: SearchResult = await searchPackages({ maintainer: username }, { ...options, size: MAX_SEARCH_SIZE, from });

    for (const { package: pkg } of page.objects) {
      if (pkg.maintainers.some((maintainer) => maintainer.username === username)) {
        packages.set(pkg.name, pkg);
      }
    }

    if (page.objects.length < MAX_SEARCH_SIZE || from + MAX_SEARCH_SIZE >= page.total) {
      return [...packages.values()].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    }
  }
};

// A user's packages with their latest version, description, links... from the search (server and browser).
// The search index can lag a few minutes behind a new publish.
export const getUserPackagesDetails: (username: string, options?: NpmApiOptions) => Promise<SearchPackage[]> = async (
  username,
  options,
) => {
  assertAccountName(username, 'username');

  return searchMaintainerPackages(username, options);
};

// The sorted names of a user's packages.
// On the server: `/-/user/{username}/package`, complete in one request. In a browser (no CORS there): the search, every page.
export const getUserPackages: (username: string, options?: NpmApiOptions) => Promise<string[]> = async (username, options) => {
  assertAccountName(username, 'username');

  if (!isServer()) {
    return (await searchMaintainerPackages(username, options)).map((pkg) => pkg.name);
  }

  const url: string = `${getRegistryUrl(options)}/-/user/${username}/package`;

  return toSortedNames(await requestJson(url, options), url);
};

// The sorted names of the packages an organization has access to (`'angular'` or `'@angular'`), from `/-/org/{org}/package`.
// Not only its scope: e.g. `@angular` also lists `angular-in-memory-web-api`.
// Server only: the endpoint sends no CORS header, so a browser request fails with `'network'`.
export const getOrgPackages: (org: string, options?: NpmApiOptions) => Promise<string[]> = async (org, options) => {
  const name: string = typeof org === 'string' ? org.replace(/^@/, '') : org;

  assertAccountName(name, 'organization');

  const url: string = `${getRegistryUrl(options)}/-/org/${name}/package`;

  return toSortedNames(await requestJson(url, options), url);
};

// One package of `getUserDownloads`
export interface PackageDownloads {
  name: string;
  downloads: number;
}

// A user's total downloads over a period, and each package's share
export interface UserDownloads {
  total: number;
  // Most downloaded first, then by name
  packages: PackageDownloads[];
}

// Downloads of each of a user's packages over a period (default: `last-week`), most downloaded first.
// `getUserPackages` + `getDownloadsBulk`: one request per scoped package. A package without download data counts 0.
export const getUserDownloads: (username: string, period?: DownloadPeriod, options?: NpmApiOptions) => Promise<UserDownloads> = async (
  username,
  period = 'last-week',
  options,
) => {
  const names: string[] = await getUserPackages(username, options);
  const points: Record<string, DownloadsPoint | null> = await getDownloadsBulk(names, period, options);
  const packages: PackageDownloads[] = names
    .map((name) => ({ name, downloads: points[name]?.downloads ?? 0 }))
    .sort((a, b) => b.downloads - a.downloads || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

  return { total: packages.reduce((sum, pkg) => sum + pkg.downloads, 0), packages };
};
