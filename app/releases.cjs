const semver = require('semver');

const repositoryURL = 'https://github.com/Dosash/pve-desk';
const latestReleaseURL = repositoryURL + '/releases/latest';
const latestReleaseAPI = 'https://api.github.com/repos/Dosash/pve-desk/releases/latest';

async function availableUpdate(installedVersion, fetchRelease) {
  const response = await fetchRelease(latestReleaseAPI, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'PVE-Desk/' + installedVersion },
    credentials: 'omit',
    cache: 'no-store',
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error('GitHub HTTP ' + response.status);
  const release = await response.json();
  const version = semver.valid(release.tag_name);
  if (release.draft || release.prerelease || !version || semver.prerelease(version)) return null;
  return semver.gt(version, installedVersion) ? version : null;
}

module.exports = { availableUpdate, repositoryURL, latestReleaseURL };
