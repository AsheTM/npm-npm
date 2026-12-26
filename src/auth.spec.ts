import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { getCollaborators, getOrgMembers, whoami } from './auth.ts';
import type { CollaboratorAccess, OrgRole } from './auth.ts';
import { NpmApiError } from './error.ts';
import { fakeFetch, jsonResponse } from './testing/fetch.ts';
import type { FakeFetch } from './testing/fetch.ts';
import { stubGlobal } from './testing/global.ts';

const hasCode: (code: string) => (error: unknown) => boolean = (code) => (error) => error instanceof NpmApiError && error.code === code;

const TOKEN: string = 'npm_secret123';

let restores: (() => void)[] = [];

afterEach(() => {
  restores.reverse().forEach((restore) => restore());
  restores = [];
});

describe('whoami', () => {
  it('should return the username of the token', async () => {
    // GIVEN
    const fake: FakeFetch = fakeFetch(() => jsonResponse({ username: 'ashetm' }));

    // WHEN
    const result: string = await whoami({ fetch: fake.fetch, token: TOKEN });

    // THEN
    assert.equal(result, 'ashetm');
    assert.equal(fake.calls[0]?.url, 'https://registry.npmjs.org/-/whoami');
    assert.equal(fake.calls[0]?.headers['authorization'], `Bearer ${TOKEN}`);
  });

  it('should throw `unauthorized` without a token, before any request', async () => {
    // GIVEN
    const fake: FakeFetch = fakeFetch(() => jsonResponse({ username: 'ashetm' }));

    // WHEN
    const promise: Promise<string> = whoami({ fetch: fake.fetch });

    // THEN
    await assert.rejects(promise, hasCode('unauthorized'));
    assert.equal(fake.calls.length, 0);
  });

  it('should throw `unauthorized` on a 401, without the token in the message', async () => {
    // GIVEN
    const fake: FakeFetch = fakeFetch(() => jsonResponse({ error: 'Unauthorized' }, { status: 401 }));

    // WHEN
    const promise: Promise<string> = whoami({ fetch: fake.fetch, token: TOKEN });

    // THEN
    await assert.rejects(promise, (error: unknown) => {
      assert.ok(error instanceof NpmApiError);
      assert.equal(error.code, 'unauthorized');
      assert.equal(error.status, 401);
      assert.doesNotMatch(`${error.message} ${error.url}`, /npm_secret123/);

      return true;
    });
  });

  it('should throw `server-only` in a browser, before any request', async () => {
    // GIVEN
    restores.push(stubGlobal('window', {}), stubGlobal('navigator', {}));
    const fake: FakeFetch = fakeFetch(() => jsonResponse({ username: 'ashetm' }));

    // WHEN
    const promise: Promise<string> = whoami({ fetch: fake.fetch, token: TOKEN });

    // THEN
    await assert.rejects(promise, hasCode('server-only'));
    assert.equal(fake.calls.length, 0);
  });

  it('should throw `invalid-response` without a username', async () => {
    // GIVEN
    const fake: FakeFetch = fakeFetch(() => jsonResponse({}));

    // WHEN
    const promise: Promise<string> = whoami({ fetch: fake.fetch, token: TOKEN });

    // THEN
    await assert.rejects(promise, hasCode('invalid-response'));
  });
});

describe('getCollaborators', () => {
  it('should request the encoded package and return the collaborators', async () => {
    // GIVEN
    const fake: FakeFetch = fakeFetch(() => jsonResponse({ ashetm: 'read-write', jane: 'read-only' }));

    // WHEN
    const result: Record<string, CollaboratorAccess> = await getCollaborators('@ashetm/npm', { fetch: fake.fetch, token: TOKEN });

    // THEN
    assert.deepEqual(result, { ashetm: 'read-write', jane: 'read-only' });
    assert.equal(fake.calls[0]?.url, 'https://registry.npmjs.org/-/package/@ashetm%2Fnpm/collaborators');
  });

  it('should throw `forbidden` on a 403', async () => {
    // GIVEN
    const fake: FakeFetch = fakeFetch(() => jsonResponse({ error: 'Forbidden' }, { status: 403 }));

    // WHEN
    const promise: Promise<Record<string, CollaboratorAccess>> = getCollaborators('react', { fetch: fake.fetch, token: TOKEN });

    // THEN
    await assert.rejects(promise, hasCode('forbidden'));
  });

  it('should throw `invalid-name` before any request', async () => {
    // GIVEN
    const fake: FakeFetch = fakeFetch(() => jsonResponse({}));

    // WHEN
    const promise: Promise<Record<string, CollaboratorAccess>> = getCollaborators('Bad Name', { fetch: fake.fetch, token: TOKEN });

    // THEN
    await assert.rejects(promise, hasCode('invalid-name'));
    assert.equal(fake.calls.length, 0);
  });

  it('should throw `invalid-response` for an unknown access', async () => {
    // GIVEN
    const fake: FakeFetch = fakeFetch(() => jsonResponse({ ashetm: 'admin' }));

    // WHEN
    const promise: Promise<Record<string, CollaboratorAccess>> = getCollaborators('react', { fetch: fake.fetch, token: TOKEN });

    // THEN
    await assert.rejects(promise, hasCode('invalid-response'));
  });
});

describe('getOrgMembers', () => {
  it('should accept `@org` and return the members', async () => {
    // GIVEN
    const fake: FakeFetch = fakeFetch(() => jsonResponse({ ashetm: 'owner', jane: 'developer' }));

    // WHEN
    const result: Record<string, OrgRole> = await getOrgMembers('@ashetm', {
      fetch: fake.fetch,
      token: TOKEN,
      registry: 'https://registry.example.com/',
    });

    // THEN
    assert.deepEqual(result, { ashetm: 'owner', jane: 'developer' });
    assert.equal(fake.calls[0]?.url, 'https://registry.example.com/-/org/ashetm/user');
    assert.equal(fake.calls[0]?.headers['authorization'], `Bearer ${TOKEN}`);
  });

  it('should throw `unauthorized` without a token', async () => {
    // GIVEN
    const fake: FakeFetch = fakeFetch(() => jsonResponse({}));

    // WHEN
    const promise: Promise<Record<string, OrgRole>> = getOrgMembers('ashetm', { fetch: fake.fetch });

    // THEN
    await assert.rejects(promise, hasCode('unauthorized'));
    assert.equal(fake.calls.length, 0);
  });

  it('should throw `invalid-name` for a bad organization', async () => {
    // GIVEN
    const fake: FakeFetch = fakeFetch(() => jsonResponse({}));

    // WHEN
    const promise: Promise<Record<string, OrgRole>> = getOrgMembers('a/b', { fetch: fake.fetch, token: TOKEN });

    // THEN
    await assert.rejects(promise, hasCode('invalid-name'));
  });
});
