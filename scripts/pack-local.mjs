// SPDX-License-Identifier: LGPL-2.1-or-later
// Copyright (C) Landstrip Contributors

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  closeSync, copyFileSync, mkdirSync, mkdtempSync, openSync, readFileSync,
  renameSync, rmSync, writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { packageName } from '../packages/landstrip-cli/lib/index.js';

const [artifacts, commit, output, ...platforms] = process.argv.slice(2);
if (!artifacts || !/^[0-9a-f]{40}$/.test(commit) || !output || !process.env.npm_execpath) {
  throw new Error('Usage: npm run pack:local -- ARTIFACTS COMMIT OUTPUT [PLATFORM ...]');
}
if (!platforms.length) platforms.push(`${process.platform}-${process.arch}`);

const require = createRequire(import.meta.url);
const cli = require('../packages/landstrip-cli/package.json');
const api = require('../packages/landstrip-api/package.json');
const { version } = cli;
if (api.dependencies[cli.name] !== version) {
  throw new Error(`${api.name} does not depend on ${cli.name}@${version}`);
}

const stage = mkdtempSync(resolve(dirname(output), '.pack-'));
try {
  const packed = join(stage, 'tarballs');
  mkdirSync(packed);
  const packages = [];
  for (const platform of platforms) {
    const [os, cpu] = platform.split('-');
    const name = packageName(os, cpu);
    if (platform !== `${os}-${cpu}`) throw new Error(`Invalid platform: ${platform}`);
    const manifest = `npm/${platform}/package.json`;
    const pkg = JSON.parse(readFileSync(manifest, 'utf8'));
    const binary = os === 'win32' ? 'landstrip.exe' : 'landstrip';
    if (pkg.name !== name || pkg.version !== version || cli.optionalDependencies[name] !== version ||
        pkg.os.join() !== os || pkg.cpu.join() !== cpu || !pkg.files.includes(`bin/${binary}`)) {
      throw new Error(`${manifest} does not match ${name}@${version}`);
    }

    const suffix = os === 'linux' ? 'AppImage' : 'tar.gz';
    const asset = `landstrip-${version}-${platform}.${suffix}`;
    const path = join(artifacts, asset);
    const bytes = readFileSync(path);
    const digest = createHash('sha256').update(bytes).digest('hex');
    if (readFileSync(`${path}.sha256`, 'utf8') !== `${digest}  ${asset}\n`) {
      throw new Error(`Invalid checksum receipt for ${asset}`);
    }
    if (readFileSync(`${path}.commit`, 'utf8') !== `${commit}\n`) {
      throw new Error(`${asset} was not built from ${commit}`);
    }

    const dir = join(stage, platform);
    const target = join(dir, 'bin', binary);
    mkdirSync(dir);
    mkdirSync(join(dir, 'bin'));
    copyFileSync(manifest, join(dir, 'package.json'));
    copyFileSync('LICENSE-LGPL-2.1', join(dir, 'LICENSE'));
    if (os === 'linux') {
      if (bytes.toString('hex', 8, 11) !== '414902') {
        throw new Error(`${asset} is not a type-2 AppImage`);
      }
      writeFileSync(target, bytes, { mode: 0o755 });
    } else {
      const tar = process.env.TAR || 'tar';
      const entries = execFileSync(tar, ['-tzf', '-'], { input: bytes, encoding: 'utf8' });
      if (entries !== `${binary}\n`) throw new Error(`Expected only ${binary} in ${asset}`);
      const fd = openSync(target, 'wx', 0o755);
      try {
        execFileSync(tar, ['-xOzf', '-', binary], { input: bytes, stdio: ['pipe', fd, 'inherit'] });
      } finally {
        closeSync(fd);
      }
    }

    const description = execFileSync(process.env.FILE || 'file', ['-b', target], { encoding: 'utf8' });
    const format = { linux: /^ELF 64-bit/, darwin: /^Mach-O 64-bit/, win32: /^PE32\+/ }[os];
    const arch = cpu === 'x64' ? /x86[-_]64/i : /aarch64|arm64/i;
    if (!format.test(description) || !arch.test(description)) {
      throw new Error(`Wrong binary for ${platform}: ${description.trim()}`);
    }
    packages.push(dir);
  }

  execFileSync(process.execPath, [
    process.env.npm_execpath, 'pack', '--ignore-scripts', '--pack-destination', packed,
    ...packages, './packages/landstrip-cli', './packages/landstrip-api',
  ], { stdio: 'inherit' });
  renameSync(packed, output);
} finally {
  rmSync(stage, { recursive: true, force: true });
}
