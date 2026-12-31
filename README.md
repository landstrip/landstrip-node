# Landstrip for Node.js

Use the [npm launcher](packages/landstrip-cli/README.md) to run the native CLI
or the [Node.js API](packages/landstrip-api/README.md) to run commands from
JavaScript. Both require Node.js 18 or later.

For development, run `npm ci --ignore-scripts` from the repository root to
install the published native package for your host. Platform package manifests
are in `npm/`.

## Pack a native build

Build the [native packages] first. Packing requires Node.js, npm, `file` and
`tar`. Pass `pack:local` the artifact directory, the build's full Git commit ID
and a new output directory:

```sh
native="$HOME/src/landstrip"
commit=$(git -C "$native" rev-parse HEAD)
npm run pack:local -- "$native/artifacts" "$commit" dist
```

The default target is the current host. Append target names such as
`darwin-arm64 linux-x64` to select other platforms. Each artifact needs
its matching `.sha256` and `.commit` files. Obtain the commit ID from a
trusted source; the receipts alone do not authenticate the producer.

The command writes the launcher, API and selected platform tarballs together.
It does not build Rust, change the lockfile or publish packages.

[native packages]:
  https://github.com/landstrip/landstrip/blob/main/docs/build.md#native-packages

## Publish

Follow the [Orgwide guide] for npm trusted publishing, signed tags and retries.
Use `publish-npm.yml` in `landstrip/landstrip-node`.

Run `make publish-check VERSION=X.Y.Z` to check existing uploads and verify the
tarballs and SHA-256 receipts in `.git/releases/X.Y.Z/`. Set `ASSETS` to use
another directory.

`make publish VERSION=X.Y.Z` verifies the tag on GitHub and stages a draft. The
tagged workflow publishes with npm provenance. Checksum or provenance mismatches
stop publication.

[Orgwide guide]: https://github.com/landstrip/orgwide/blob/main/landstrip.md

## Licenses

The launcher and API use [Apache-2.0](LICENSE-APACHE). The native binaries
and packaging script use [LGPL-2.1-or-later](LICENSE-LGPL-2.1).
