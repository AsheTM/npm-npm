// Live tests against the real npm registry: `npm run test:live` (never part of `npm test` or `prepublishOnly`)
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createNpmClient } from './client.ts';
import { getDownloads, getDownloadsBulk, getDownloadsRange } from './downloads.ts';
import type { DownloadsPoint, DownloadsRange } from './downloads.types.ts';
import type { NpmClient } from './client.ts';
import { NpmApiError } from './error.ts';
import { getPeerDependencies, getTypesInfo, isDeprecated } from './helpers.ts';
import type { PeerDependency, TypesInfo } from './helpers.ts';
import type { AbbreviatedPackument, DistTags, PackageVersion, Packument } from './package.types.ts';
import { getAbbreviatedPackage, getDistTags, getLatestVersion, getPackage, getVersion } from './packages.ts';
import { searchPackages } from './search.ts';
import type { SearchResult } from './search.types.ts';
import { getOrgPackages, getUserPackages, getUserPackagesDetails } from './users.ts';

const SEMVER: RegExp = /^\d+\.\d+\.\d+/;

const hasCode: (code: string) => (error: unknown) => boolean = (code) => (error) => error instanceof NpmApiError && error.code === code;

describe('registry (live)', () => {
  it('should get a scoped package', async () => {
    // GIVEN
    const name: string = '@ashetm/platform';

    // WHEN
    const result: Packument = await getPackage(name);

    // THEN
    assert.equal(result.name, name);
    assert.match(result['dist-tags'].latest, SEMVER);
    assert.ok(result.versions['1.0.0']);
    assert.equal(result.author?.name, 'DAWOUD Haitham');
    assert.equal(result.repository?.url, 'git+https://github.com/AsheTM/npm-platform.git');
    assert.ok(result.time.created);
  });

  it('should normalize an old package (uppercase name, string fields)', async () => {
    // GIVEN
    const name: string = 'JSONStream';

    // WHEN
    const result: Packument = await getPackage(name);

    // THEN
    assert.equal(result.name, name);
    assert.equal(typeof result.author?.name, 'string');
    assert.equal(typeof result.repository?.url, 'string');
    assert.ok(result.maintainers.length > 0);
  });

  it('should get the abbreviated document', async () => {
    // GIVEN
    const name: string = 'request';

    // WHEN
    const result: AbbreviatedPackument = await getAbbreviatedPackage(name);

    // THEN
    assert.equal(result.name, name);
    assert.ok(result.modified);
    assert.match(result.versions[result['dist-tags'].latest]?.deprecated ?? '', /deprecated/);
    assert.equal('readme' in result, false);
  });

  it('should get a version by tag and by number', async () => {
    // GIVEN
    const name: string = '@angular/core';

    // WHEN
    const latest: PackageVersion = await getVersion(name, 'latest');
    const exact: PackageVersion = await getVersion(name, latest.version);

    // THEN
    assert.equal(latest.name, name);
    assert.equal(exact.version, latest.version);
    assert.ok(latest.peerDependencies?.['rxjs']);
    assert.match(latest.dist.tarball, /\.tgz$/);
  });

  it('should get the dist-tags and the latest version', async () => {
    // GIVEN
    const name: string = 'typescript';

    // WHEN
    const tags: DistTags = await getDistTags(name);
    const latest: string = await getLatestVersion(name);

    // THEN
    assert.equal(latest, tags.latest);
    assert.match(tags['next'] ?? '', SEMVER);
  });

  it('should throw `not-found` for an unknown package and version', async () => {
    // GIVEN
    const unknown: string = '@ashetm/this-package-does-not-exist';

    // WHEN
    const packagePromise: Promise<Packument> = getPackage(unknown);
    const versionPromise: Promise<PackageVersion> = getVersion('@ashetm/platform', '0.0.0-does-not-exist');

    // THEN
    await assert.rejects(packagePromise, hasCode('not-found'));
    await assert.rejects(versionPromise, hasCode('not-found'));
  });

  it('should search with qualifiers', async () => {
    // GIVEN
    const query: { text: string; author: string; keywords: string[] } = { text: 'platform', author: 'ashetm', keywords: ['ssr'] };

    // WHEN
    const result: SearchResult = await searchPackages(query, { size: 5 });

    // THEN
    assert.ok(result.total >= 1);
    assert.ok(result.objects.length <= 5);
    assert.ok(result.objects.some((object) => object.package.name === '@ashetm/platform'));
    assert.equal(typeof result.objects[0]?.dependents, 'number');
  });

  it('should get downloads of a scoped package', async () => {
    // GIVEN
    const name: string = '@angular/core';

    // WHEN
    const point: DownloadsPoint = await getDownloads(name, 'last-week');
    const range: DownloadsRange = await getDownloadsRange(name, 'last-week');

    // THEN
    assert.equal(point.package, name);
    assert.ok(point.downloads > 0);
    assert.equal(range.downloads.length, 7);
    assert.equal(
      range.downloads.reduce((total, day) => total + day.downloads, 0),
      point.downloads,
    );
  });

  it('should throw `not-found` for downloads of an unknown package', async () => {
    // GIVEN
    const name: string = 'this-package-does-not-exist-zzq';

    // WHEN
    const promise: Promise<DownloadsPoint> = getDownloads(name, 'last-day');

    // THEN
    await assert.rejects(promise, hasCode('not-found'));
  });

  it('should get bulk downloads of scoped, unscoped and unknown packages', async () => {
    // GIVEN
    const names: string[] = ['react', 'vue', '@angular/core', 'this-package-does-not-exist-zzq'];

    // WHEN
    const result: Record<string, DownloadsPoint | null> = await getDownloadsBulk(names, 'last-week');

    // THEN
    assert.deepEqual(Object.keys(result), names);
    assert.ok((result['react']?.downloads ?? 0) > 0);
    assert.ok((result['@angular/core']?.downloads ?? 0) > 0);
    assert.equal(result['this-package-does-not-exist-zzq'], null);
  });

  it('should tell whether a package is deprecated', async () => {
    // GIVEN
    const deprecated: string = 'request';
    const maintained: string = 'react';

    // WHEN
    const results: boolean[] = await Promise.all([isDeprecated(deprecated), isDeprecated(maintained)]);

    // THEN
    assert.deepEqual(results, [true, false]);
  });

  it('should get peer dependencies with their optional flag', async () => {
    // GIVEN
    const name: string = '@angular/core';

    // WHEN
    const result: Record<string, PeerDependency> = await getPeerDependencies(name);

    // THEN
    assert.equal(result['rxjs']?.optional, false);
    assert.equal(result['zone.js']?.optional, true);
  });

  it('should tell where the types come from', async () => {
    // GIVEN
    const names: string[] = ['axios', 'express', 'left-pad'];

    // WHEN
    const [axios, express, leftPad]: TypesInfo[] = await Promise.all(names.map((name) => getTypesInfo(name)));

    // THEN
    assert.equal(axios?.source, 'bundled');
    assert.equal(express?.source, 'definitely-typed');
    assert.equal(express?.typesPackage, '@types/express');
    assert.equal(leftPad?.source, 'bundled');
  });

  it('should list the packages of a user', async () => {
    // GIVEN
    const username: string = 'ashetm';

    // WHEN
    const result: string[] = await getUserPackages(username);

    // THEN
    assert.ok(result.includes('@ashetm/platform'));
    assert.ok(result.includes('@ashetm/npm'));
    assert.deepEqual(result, [...result].sort());
  });

  it('should list the packages of a user with details', async () => {
    // GIVEN
    const username: string = 'ashetm';

    // WHEN
    const result: Awaited<ReturnType<typeof getUserPackagesDetails>> = await getUserPackagesDetails(username);

    // THEN
    const platform: { version: string; description?: string } | undefined = result.find((pkg) => pkg.name === '@ashetm/platform');
    assert.match(platform?.version ?? '', /^\d+\.\d+\.\d+/);
    assert.ok(platform?.description);
  });

  it('should list the packages of an organization', async () => {
    // GIVEN
    const org: string = '@angular';

    // WHEN
    const result: string[] = await getOrgPackages(org);

    // THEN
    // every package the org has access to, not only `@angular/*`
    assert.ok(result.includes('@angular/core'));
    assert.ok(result.includes('angular-in-memory-web-api'));
  });

  it('should revalidate a cached document with its ETag', async () => {
    // GIVEN
    let statuses: number[] = [];
    const client: NpmClient = createNpmClient({
      cache: { ttl: 0 },
      fetch: async (input, init) => {
        const response: Response = await fetch(input, init);

        statuses = [...statuses, response.status];

        return response;
      },
    });

    // WHEN
    const first: Packument = await client.getPackage('@ashetm/platform');
    const second: Packument = await client.getPackage('@ashetm/platform');

    // THEN
    assert.deepEqual(statuses, [200, 304]);
    assert.deepEqual(second, first);
  });

  it('should work through a client', async () => {
    // GIVEN
    const client: NpmClient = createNpmClient({ registry: 'https://registry.npmjs.org/' });

    // WHEN
    const result: string = await client.getLatestVersion('@ashetm/types');

    // THEN
    assert.match(result, SEMVER);
  });

  it('should abort a request', async () => {
    // GIVEN
    const controller: AbortController = new AbortController();

    // WHEN
    const promise: Promise<Packument> = getPackage('typescript', { signal: controller.signal });
    controller.abort();

    // THEN
    await assert.rejects(promise, (error: unknown) => (error as Error).name === 'AbortError');
  });
});
