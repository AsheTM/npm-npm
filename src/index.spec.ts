import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import * as api from './index.ts';

describe('index', () => {
  it('should export the public API only', () => {
    // GIVEN
    const expected: string[] = [
      'DEFAULT_DOWNLOADS_API',
      'DEFAULT_REGISTRY',
      'MAX_BULK_SIZE',
      'MAX_SEARCH_SIZE',
      'NpmApiError',
      'createNpmClient',
      'getAbbreviatedPackage',
      'getCollaborators',
      'getDistTags',
      'getDownloads',
      'getDownloadsBulk',
      'getDownloadsRange',
      'getLatestVersion',
      'getOrgMembers',
      'getOrgPackages',
      'getPackage',
      'getPeerDependencies',
      'getTypesInfo',
      'getUserDownloads',
      'getUserPackages',
      'getUserPackagesDetails',
      'getVersion',
      'getVersionHistory',
      'groupDownloads',
      'isDeprecated',
      'isDownloadPeriod',
      'isValidPackageName',
      'searchPackages',
      'toDownloadDate',
      'toDownloadPeriod',
      'toTypesPackageName',
      'whoami',
    ];

    // WHEN
    const result: string[] = Object.keys(api).sort();

    // THEN
    assert.deepEqual(result, expected);
  });
});
