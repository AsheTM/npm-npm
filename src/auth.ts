import { NpmApiError } from './error.ts';
import { assertPackageName, encodeRegistryName } from './name.ts';
import type { NpmApiOptions } from './options.ts';
import { getRegistryUrl } from './options.ts';
import { requestJson } from './request.ts';

// Access of a package collaborator
export type CollaboratorAccess = 'read-only' | 'read-write';

// Role of an organization member
export type OrgRole = 'developer' | 'admin' | 'owner';

const COLLABORATOR_ACCESS: readonly string[] = ['read-only', 'read-write'];
const ORG_ROLES: readonly string[] = ['developer', 'admin', 'owner'];

// The authenticated calls need the `token` option: refuse before any request
const assertToken: (options: NpmApiOptions | undefined, url: string) => void = (options, url) => {
  if (!options?.token) {
    throw new NpmApiError(`A token is required: ${url}`, { code: 'unauthorized', url });
  }
};

// An npm username or org name: not empty, URL-safe, no `/`
const assertAccountName: (name: string) => void = (name) => {
  if (typeof name !== 'string' || name.length === 0 || name.trim() !== name || encodeURIComponent(name) !== name) {
    throw new NpmApiError(`Invalid npm organization: ${JSON.stringify(name)}`, { code: 'invalid-name', url: '' });
  }
};

// `{ name: value }` where each value is one of `allowed`
const toRecord: <T extends string>(raw: Record<string, unknown>, allowed: readonly string[], url: string) => Record<string, T> = <
  T extends string,
>(
  raw: Record<string, unknown>,
  allowed: readonly string[],
  url: string,
): Record<string, T> => {
  if (!Object.values(raw).every((value) => typeof value === 'string' && allowed.includes(value))) {
    throw new NpmApiError(`Unexpected response from ${url}`, { code: 'invalid-response', url });
  }

  return raw as Record<string, T>;
};

// The username of the `token` (`/-/whoami`). Server only.
export const whoami: (options?: NpmApiOptions) => Promise<string> = async (options) => {
  const url: string = `${getRegistryUrl(options)}/-/whoami`;

  assertToken(options, url);

  const body: { username?: unknown } = await requestJson(url, options);

  if (typeof body.username !== 'string' || body.username === '') {
    throw new NpmApiError(`Unexpected response from ${url}`, { code: 'invalid-response', url });
  }

  return body.username;
};

// Who can read or write a package, `{ username: access }` (`/-/package/{name}/collaborators`). Server only, needs `token`.
export const getCollaborators: (name: string, options?: NpmApiOptions) => Promise<Record<string, CollaboratorAccess>> = async (
  name,
  options,
) => {
  assertPackageName(name);

  const url: string = `${getRegistryUrl(options)}/-/package/${encodeRegistryName(name)}/collaborators`;

  assertToken(options, url);

  return toRecord<CollaboratorAccess>(await requestJson(url, options), COLLABORATOR_ACCESS, url);
};

// The members of an organization and their roles, `{ username: role }` (`/-/org/{org}/user`). `org` may start with `@`.
// Server only, needs `token`.
export const getOrgMembers: (org: string, options?: NpmApiOptions) => Promise<Record<string, OrgRole>> = async (org, options) => {
  const name: string = typeof org === 'string' ? org.replace(/^@/, '') : org;

  assertAccountName(name);

  const url: string = `${getRegistryUrl(options)}/-/org/${name}/user`;

  assertToken(options, url);

  return toRecord<OrgRole>(await requestJson(url, options), ORG_ROLES, url);
};
