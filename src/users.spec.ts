import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { NpmApiError } from './error.ts';
import { fakeFetch, jsonResponse } from './testing/fetch.ts';
import type { FakeFetch } from './testing/fetch.ts';
import { stubGlobal } from './testing/global.ts';
import { getOrgPackages, getUserDownloads, getUserPackages, getUserPackagesDetails } from './users.ts';
import type { UserDownloads } from './users.ts';
import type { SearchPackage } from './search.types.ts';

const hasCode: (code: string) => (error: unknown) => boolean = (code) => (error) => error instanceof NpmApiError && error.code === code;

let restores: (() => void)[] = [];

afterEach(() => {
  restores.reverse().forEach((restore) => restore());
  restores = [];
});

const stubBrowser: () => void = () => {
  restores.push(stubGlobal('window', {}), stubGlobal('navigator', {}));
};

// A search object for `name`, maintained by `maintainers`
const searchObject: (name: string, maintainers: string[]) => Record<string, unknown> = (name, maintainers) => ({
  package: { name, version: '1.0.0', date: '', links: {}, maintainers: maintainers.map((username) => ({ username })) },
  score: { final: 1, detail: { popularity: 1, quality: 1, maintenance: 1 } },
  searchScore: 1,
});

describe('getUserPackages on the server', () => {
  it('should request the user endpoint and sort the names', async () => {
    // GIVEN
    const fake: FakeFetch = fakeFetch(() => jsonResponse({ vuegc: 'write', '@ashetm/types': 'write', '@ashetm/npm': 'read' }));

    // WHEN
    const result: string[] = await getUserPackages('ashetm', { fetch: fake.fetch });

    // THEN
    assert.equal(fake.calls[0]?.url, 'https://registry.npmjs.org/-/user/ashetm/package');
    assert.deepEqual(result, ['@ashetm/npm', '@ashetm/types', 'vuegc']);
  });

  it('should use a mirror registry', async () => {
    // GIVEN
    const fake: FakeFetch = fakeFetch(() => jsonResponse({}));

    // WHEN
    const result: string[] = await getUserPackages('ashetm', { fetch: fake.fetch, registry: 'https://registry.npmmirror.com/' });

    // THEN
    assert.equal(fake.calls[0]?.url, 'https://registry.npmmirror.com/-/user/ashetm/package');
    assert.deepEqual(result, []);
  });

  it('should throw `not-found` for an unknown user', async () => {
    // GIVEN
    const fake: FakeFetch = fakeFetch(() => jsonResponse({ error: 'Scope not found' }, { status: 404 }));

    // WHEN
    const promise: Promise<string[]> = getUserPackages('nobody-zzq', { fetch: fake.fetch });

    // THEN
    await assert.rejects(promise, hasCode('not-found'));
  });

  it('should throw `invalid-response` for an unexpected list', async () => {
    // GIVEN
    const fake: FakeFetch = fakeFetch(() => jsonResponse({ react: 1 }));

    // WHEN
    const promise: Promise<string[]> = getUserPackages('ashetm', { fetch: fake.fetch });

    // THEN
    await assert.rejects(promise, hasCode('invalid-response'));
  });

  for (const username of ['', ' ashetm', 'a/b', 'a b', '../x']) {
    it(`should throw \`invalid-name\` for ${JSON.stringify(username)} without any request`, async () => {
      // GIVEN
      const fake: FakeFetch = fakeFetch(() => jsonResponse({}));

      // WHEN
      const promise: Promise<string[]> = getUserPackages(username, { fetch: fake.fetch });

      // THEN
      await assert.rejects(promise, hasCode('invalid-name'));
      assert.equal(fake.calls.length, 0);
    });
  }
});

describe('getUserPackages in a browser', () => {
  it('should use the search and keep only the packages of this maintainer', async () => {
    // GIVEN
    stubBrowser();
    const fake: FakeFetch = fakeFetch(() =>
      jsonResponse({
        objects: [searchObject('vuegc', ['ashetm']), searchObject('@ashetm/npm', ['ashetm', 'jane']), searchObject('other', ['jane'])],
        total: 3,
        time: '',
      }),
    );

    // WHEN
    const result: string[] = await getUserPackages('ashetm', { fetch: fake.fetch });

    // THEN
    assert.equal(fake.calls.length, 1);
    assert.equal(new URL(fake.calls[0]!.url).searchParams.get('text'), 'maintainer:ashetm');
    assert.equal(new URL(fake.calls[0]!.url).searchParams.get('size'), '250');
    assert.deepEqual(result, ['@ashetm/npm', 'vuegc']);
  });

  it('should read every page of 250', async () => {
    // GIVEN
    stubBrowser();
    const all: Record<string, unknown>[] = Array.from({ length: 600 }, (_, index) => searchObject(`pkg-${index}`, ['jane']));
    const fake: FakeFetch = fakeFetch((url) => {
      const from: number = Number(new URL(url).searchParams.get('from'));

      return jsonResponse({ objects: all.slice(from, from + 250), total: 600, time: '' });
    });

    // WHEN
    const result: string[] = await getUserPackages('jane', { fetch: fake.fetch });

    // THEN
    assert.deepEqual(
      fake.calls.map((call) => new URL(call.url).searchParams.get('from')),
      ['0', '250', '500'],
    );
    assert.equal(result.length, 600);
  });

  it('should return an empty array for an unknown user', async () => {
    // GIVEN
    stubBrowser();
    const fake: FakeFetch = fakeFetch(() => jsonResponse({ objects: [], total: 0, time: '' }));

    // WHEN
    const result: string[] = await getUserPackages('nobody-zzq', { fetch: fake.fetch });

    // THEN
    assert.deepEqual(result, []);
  });
});

describe('getOrgPackages', () => {
  for (const org of ['angular', '@angular']) {
    it(`should request the org endpoint for ${JSON.stringify(org)} and sort the names`, async () => {
      // GIVEN
      const fake: FakeFetch = fakeFetch(() => jsonResponse({ '@angular/router': 'write', '@angular/core': 'write' }));

      // WHEN
      const result: string[] = await getOrgPackages(org, { fetch: fake.fetch });

      // THEN
      assert.equal(fake.calls[0]?.url, 'https://registry.npmjs.org/-/org/angular/package');
      assert.deepEqual(result, ['@angular/core', '@angular/router']);
    });
  }

  it('should throw `not-found` for an unknown org', async () => {
    // GIVEN
    const fake: FakeFetch = fakeFetch(() => jsonResponse({ error: 'Scope not found' }, { status: 404 }));

    // WHEN
    const promise: Promise<string[]> = getOrgPackages('nobody-zzq', { fetch: fake.fetch });

    // THEN
    await assert.rejects(promise, hasCode('not-found'));
  });

  for (const org of ['', '@', '@a/b', 'a b']) {
    it(`should throw \`invalid-name\` for ${JSON.stringify(org)} without any request`, async () => {
      // GIVEN
      const fake: FakeFetch = fakeFetch(() => jsonResponse({}));

      // WHEN
      const promise: Promise<string[]> = getOrgPackages(org, { fetch: fake.fetch });

      // THEN
      await assert.rejects(promise, hasCode('invalid-name'));
      assert.equal(fake.calls.length, 0);
    });
  }

  it('should still call the org endpoint in a browser (it fails there without CORS)', async () => {
    // GIVEN
    stubBrowser();
    const fake: FakeFetch = fakeFetch(() => Promise.reject(new TypeError('Failed to fetch')));

    // WHEN
    const promise: Promise<string[]> = getOrgPackages('angular', { fetch: fake.fetch });

    // THEN
    await assert.rejects(promise, hasCode('network'));
    assert.equal(fake.calls[0]?.url, 'https://registry.npmjs.org/-/org/angular/package');
  });
});

describe('getUserPackagesDetails', () => {
  it('should return the packages of this maintainer with details, sorted, on the server too', async () => {
    // GIVEN
    const fake: FakeFetch = fakeFetch(() =>
      jsonResponse({
        objects: [searchObject('vuegc', ['ashetm']), searchObject('@ashetm/npm', ['ashetm']), searchObject('other', ['jane'])],
        total: 3,
        time: '',
      }),
    );

    // WHEN
    const result: SearchPackage[] = await getUserPackagesDetails('ashetm', { fetch: fake.fetch });

    // THEN
    assert.equal(new URL(fake.calls[0]!.url).searchParams.get('text'), 'maintainer:ashetm');
    assert.deepEqual(
      result.map((pkg) => `${pkg.name}@${pkg.version}`),
      ['@ashetm/npm@1.0.0', 'vuegc@1.0.0'],
    );
  });

  it('should read every page of 250', async () => {
    // GIVEN
    const all: Record<string, unknown>[] = Array.from({ length: 300 }, (_, index) => searchObject(`pkg-${index}`, ['jane']));
    const fake: FakeFetch = fakeFetch((url) => {
      const from: number = Number(new URL(url).searchParams.get('from'));

      return jsonResponse({ objects: all.slice(from, from + 250), total: 300, time: '' });
    });

    // WHEN
    const result: SearchPackage[] = await getUserPackagesDetails('jane', { fetch: fake.fetch });

    // THEN
    assert.equal(fake.calls.length, 2);
    assert.equal(result.length, 300);
  });

  it('should return an empty array for an unknown user', async () => {
    // GIVEN
    const fake: FakeFetch = fakeFetch(() => jsonResponse({ objects: [], total: 0, time: '' }));

    // WHEN
    const result: SearchPackage[] = await getUserPackagesDetails('nobody-zzq', { fetch: fake.fetch });

    // THEN
    assert.deepEqual(result, []);
  });

  it('should throw `invalid-name` without any request', async () => {
    // GIVEN
    const fake: FakeFetch = fakeFetch(() => jsonResponse({}));

    // WHEN
    const promise: Promise<SearchPackage[]> = getUserPackagesDetails('a/b', { fetch: fake.fetch });

    // THEN
    await assert.rejects(promise, hasCode('invalid-name'));
    assert.equal(fake.calls.length, 0);
  });
});

describe('getUserDownloads', () => {
  const point: (name: string, downloads: number) => Record<string, unknown> = (name, downloads) => ({
    downloads,
    start: '2026-12-10',
    end: '2026-12-16',
    package: name,
  });

  it('should sum the downloads of the user packages, most downloaded first', async () => {
    // GIVEN
    const fake: FakeFetch = fakeFetch((url) => {
      if (url.includes('/-/user/')) {
        return jsonResponse({ '@ashetm/npm': 'write', vuegc: 'write', 'left-pad-x': 'write', 'new-pkg': 'write' });
      }

      if (url.endsWith('/@ashetm/npm')) {
        return jsonResponse(point('@ashetm/npm', 50));
      }

      return jsonResponse({ vuegc: point('vuegc', 10), 'left-pad-x': point('left-pad-x', 50), 'new-pkg': null });
    });

    // WHEN
    const result: UserDownloads = await getUserDownloads('ashetm', undefined, { fetch: fake.fetch });

    // THEN
    assert.deepEqual(result, {
      total: 110,
      packages: [
        { name: '@ashetm/npm', downloads: 50 },
        { name: 'left-pad-x', downloads: 50 },
        { name: 'vuegc', downloads: 10 },
        { name: 'new-pkg', downloads: 0 },
      ],
    });
    assert.deepEqual(fake.calls.map((call) => call.url).sort(), [
      'https://api.npmjs.org/downloads/point/last-week/@ashetm/npm',
      'https://api.npmjs.org/downloads/point/last-week/left-pad-x,new-pkg,vuegc',
      'https://registry.npmjs.org/-/user/ashetm/package',
    ]);
  });

  it('should use the given period', async () => {
    // GIVEN
    const fake: FakeFetch = fakeFetch((url) =>
      url.includes('/-/user/') ? jsonResponse({ vuegc: 'write' }) : jsonResponse(point('vuegc', 3)),
    );

    // WHEN
    const result: UserDownloads = await getUserDownloads('ashetm', 'last-month', { fetch: fake.fetch });

    // THEN
    assert.equal(fake.calls[1]?.url, 'https://api.npmjs.org/downloads/point/last-month/vuegc');
    assert.equal(result.total, 3);
  });

  it('should return zero for a user without packages', async () => {
    // GIVEN
    const fake: FakeFetch = fakeFetch(() => jsonResponse({}));

    // WHEN
    const result: UserDownloads = await getUserDownloads('ashetm', undefined, { fetch: fake.fetch });

    // THEN
    assert.deepEqual(result, { total: 0, packages: [] });
    assert.equal(fake.calls.length, 1);
  });

  it('should throw `invalid-name` without any request', async () => {
    // GIVEN
    const fake: FakeFetch = fakeFetch(() => jsonResponse({}));

    // WHEN
    const promise: Promise<UserDownloads> = getUserDownloads('a/b', undefined, { fetch: fake.fetch });

    // THEN
    await assert.rejects(promise, hasCode('invalid-name'));
    assert.equal(fake.calls.length, 0);
  });

  it('should throw `not-found` for an unknown user on the server', async () => {
    // GIVEN
    const fake: FakeFetch = fakeFetch(() => jsonResponse({ error: 'Scope not found' }, { status: 404 }));

    // WHEN
    const promise: Promise<UserDownloads> = getUserDownloads('nobody-zzq', undefined, { fetch: fake.fetch });

    // THEN
    await assert.rejects(promise, hasCode('not-found'));
  });
});
