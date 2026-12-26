# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.12.0] - Unreleased

### Added

- `token` option (server only): sent as `Authorization: Bearer …` to the registry only, so every function can read private packages; also as a `createNpmClient()` default ([#91](https://github.com/AsheTM/npm-npm/issues/91)).
- `whoami()`, `getCollaborators()`, `getOrgMembers()`: authenticated calls, also on `createNpmClient()` ([#91](https://github.com/AsheTM/npm-npm/issues/91)).
- `NpmApiError` codes `'unauthorized'` (401, or no token), `'forbidden'` (403) and `'server-only'` (a token used in a browser) ([#91](https://github.com/AsheTM/npm-npm/issues/91)).

### Changed

- A 401 or 403 from the registry now throws `'unauthorized'` or `'forbidden'` instead of `'http'` ([#91](https://github.com/AsheTM/npm-npm/issues/91)).
- Responses read with a token are not kept in the `createNpmClient()` cache ([#91](https://github.com/AsheTM/npm-npm/issues/91)).

## [1.11.0] - 2026-12-18

### Added

- `getUserDownloads()`: a user's total downloads over a period and each package's count, most downloaded first (`getUserPackages()` + `getDownloadsBulk()`), also on `createNpmClient()` ([#81](https://github.com/AsheTM/npm-npm/issues/81)).

## [1.10.0] - 2026-12-15

### Added

- `groupDownloads()`: daily downloads of a `getDownloadsRange()` result summed by ISO week (Monday to Sunday, UTC) or calendar month, without a request ([#80](https://github.com/AsheTM/npm-npm/issues/80)).

## [1.9.0] - 2026-12-14

### Added

- `getVersionHistory()`: every version with its publish date and deprecation message, newest first, from one request, also on `createNpmClient()` ([#79](https://github.com/AsheTM/npm-npm/issues/79)).

## [1.8.0] - 2026-12-03

### Added

- `getUserPackagesDetails()`: a user's packages with their latest version, description, keywords, links... from the search (`maintainer:`, every page), on the server and in the browser, also on `createNpmClient()` ([#75](https://github.com/AsheTM/npm-npm/issues/75)).

## [1.7.0] - 2026-11-25

### Added

- `cache` option of `createNpmClient()` (`true` or `CacheOptions`: `ttl`, `maxEntries`), off by default: successful responses kept in memory, identical calls at the same time share one request, `clearCache()` ([#33](https://github.com/AsheTM/npm-npm/issues/33)).
- ETag revalidation (`CacheOptions.etag`, default `true`, server only): after `ttl`, a 304 reuses the cached response ([#70](https://github.com/AsheTM/npm-npm/issues/70)).

## [1.6.0] - 2026-11-22

### Added

- `getUserPackages()`: the sorted names of a user's packages. On the server, one request to `/-/user/{username}/package` returns the complete list. In the browser, it uses the search (`maintainer:`, every page) because that endpoint has no CORS ([#62](https://github.com/AsheTM/npm-npm/issues/62)).
- `getOrgPackages()`: the sorted names of the packages an organization has access to, from `/-/org/{org}/package`. Server only ([#63](https://github.com/AsheTM/npm-npm/issues/63)).
- Both on `createNpmClient()`.

## [1.5.0] - 2026-11-20

### Added

- `retry` option (`true` or `RetryOptions`: `attempts`, `delay`, `maxDelay`), off by default: retry after a 429, waiting for `Retry-After`; stops on abort ([#29](https://github.com/AsheTM/npm-npm/issues/29)).

## [1.4.0] - 2026-11-20

### Added

- `isDeprecated()`: whether a version (default `latest`) is deprecated ([#23](https://github.com/AsheTM/npm-npm/issues/23)).
- `getPeerDependencies()`: peer dependencies with their range and optional flag (`peerDependenciesMeta`) ([#24](https://github.com/AsheTM/npm-npm/issues/24)).
- `getTypesInfo()` and `toTypesPackageName()`: whether a package ships its types or has an `@types/*` package ([#25](https://github.com/AsheTM/npm-npm/issues/25)).
- All three on `createNpmClient()`.

## [1.3.0] - 2026-11-20

### Added

- `getDownloadsBulk()`: download counts of many packages at once (batches of 128 unscoped names, one request per scoped name, `null` for an unknown package), with `MAX_BULK_SIZE`, also on `createNpmClient()` ([#19](https://github.com/AsheTM/npm-npm/issues/19)).

## [1.2.0] - 2026-11-20

### Added

- `getDownloads()` and `getDownloadsRange()`: download counts from `https://api.npmjs.org/downloads` for a named period (`last-day`, `last-week`, `last-month`, `last-year`), a day or a range of days, with `isDownloadPeriod()`, also on `createNpmClient()` ([#14](https://github.com/AsheTM/npm-npm/issues/14)).
- `toDownloadPeriod()` and `toDownloadDate()`: build a download period from `Date`s, in UTC ([#15](https://github.com/AsheTM/npm-npm/issues/15)).

## [1.1.0] - 2026-11-20

### Added

- `searchPackages()`: search the registry by text and qualifiers (`author`, `maintainer`, `scope`, `keywords`, `not`, `is`), with `size` / `from`, typed results (`SearchResult`, `SearchObject`...), also on `createNpmClient()` ([#10](https://github.com/AsheTM/npm-npm/issues/10)).

## [1.0.0] - 2026-11-20

### Added

- Package functions: `getPackage()`, `getAbbreviatedPackage()`, `getVersion()`, `getLatestVersion()`, `getDistTags()`, with typed documents (`Packument`, `AbbreviatedPackument`, `PackageVersion`, `DistTags`...) and normalized `Person`, `Repository`, `Bugs` and `license` fields ([#4](https://github.com/AsheTM/npm-npm/issues/4)).
- `NpmApiOptions` (`fetch`, `signal`, `registry`, `downloadsApi`, `headers`), `NpmApiError` with `code`, `status`, `url`, `retryAfter`, and `isValidPackageName()` ([#3](https://github.com/AsheTM/npm-npm/issues/3)).
- `createNpmClient()`: the package functions with defaults applied ([#5](https://github.com/AsheTM/npm-npm/issues/5)).
- Opt-in live tests against the real registry: `npm run test:live` ([#6](https://github.com/AsheTM/npm-npm/issues/6)).
- ESM build with type definitions, `"sideEffects": false`, runtime dependencies `@ashetm/types` and `@ashetm/platform` only, Node 18+ ([#2](https://github.com/AsheTM/npm-npm/issues/2)).
