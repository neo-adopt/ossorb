import type { License, LicensePolicy } from './types.js';

const PERMISSIVE: License[] = [
  { id: 'MIT', name: 'MIT License', spdxId: 'MIT', category: 'permissive' },
  { id: 'Apache-2.0', name: 'Apache License 2.0', spdxId: 'Apache-2.0', category: 'permissive' },
  { id: 'BSD-2-Clause', name: 'BSD 2-Clause', spdxId: 'BSD-2-Clause', category: 'permissive' },
  { id: 'BSD-3-Clause', name: 'BSD 3-Clause', spdxId: 'BSD-3-Clause', category: 'permissive' },
  { id: 'ISC', name: 'ISC License', spdxId: 'ISC', category: 'permissive' },
  { id: 'Unlicense', name: 'The Unlicense', spdxId: 'Unlicense', category: 'permissive' },
];

const WEAK_COPYLEFT: License[] = [
  { id: 'MPL-2.0', name: 'Mozilla Public License 2.0', spdxId: 'MPL-2.0', category: 'copyleft' },
  { id: 'LGPL-2.1', name: 'GNU LGPL 2.1', spdxId: 'LGPL-2.1-only', category: 'copyleft' },
  { id: 'LGPL-3.0', name: 'GNU LGPL 3.0', spdxId: 'LGPL-3.0-only', category: 'copyleft' },
];

const STRONG_COPYLEFT: License[] = [
  { id: 'GPL-2.0', name: 'GNU GPL 2.0', spdxId: 'GPL-2.0-only', category: 'copyleft' },
  { id: 'GPL-3.0', name: 'GNU GPL 3.0', spdxId: 'GPL-3.0-only', category: 'copyleft' },
  { id: 'AGPL-3.0', name: 'GNU AGPL 3.0', spdxId: 'AGPL-3.0-only', category: 'copyleft' },
];

const SPDX_TO_GITHUB: Record<string, string> = {
  'MIT': 'mit',
  'Apache-2.0': 'apache-2.0',
  'BSD-2-Clause': 'bsd-2-clause',
  'BSD-3-Clause': 'bsd-3-clause',
  'ISC': 'isc',
  'Unlicense': 'unlicense',
  'MPL-2.0': 'mpl-2.0',
  'LGPL-2.1': 'lgpl-2.1',
  'LGPL-3.0': 'lgpl-3.0',
  'GPL-2.0': 'gpl-2.0',
  'GPL-3.0': 'gpl-3.0',
  'AGPL-3.0': 'agpl-3.0',
};

export function isAllowed(licenseId: string, policy: LicensePolicy): boolean {
  if (policy === 'any') return true;

  const isPermissive = PERMISSIVE.some((l) => l.id === licenseId);
  if (isPermissive) return true;

  if (policy === 'copyleft') {
    return WEAK_COPYLEFT.some((l) => l.id === licenseId);
  }

  return false;
}

export function classify(spdxId: string): License {
  const all = [...PERMISSIVE, ...WEAK_COPYLEFT, ...STRONG_COPYLEFT];
  const found = all.find(
    (l) => l.spdxId === spdxId || l.id === spdxId || l.id.toLowerCase() === spdxId.toLowerCase(),
  );
  return found ?? { id: spdxId, name: spdxId, spdxId, category: 'copyleft' };
}

export function toGitHubKeyword(spdxId: string): string {
  return SPDX_TO_GITHUB[spdxId] ?? spdxId.toLowerCase();
}

export function allowedLicenseKeywords(policy: LicensePolicy): string[] {
  if (policy === 'any') return [];
  const licenses = policy === 'copyleft' ? [...PERMISSIVE, ...WEAK_COPYLEFT] : PERMISSIVE;
  return licenses.map((l) => toGitHubKeyword(l.id));
}
