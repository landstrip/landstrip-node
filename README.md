# Landstrip for Node.js

This repository contains the [npm launcher](packages/landstrip-cli/README.md),
the [Node.js API](packages/landstrip-api/README.md) and the platform package
manifests in `npm/`. Run `npm ci --ignore-scripts` to develop against the
published native package for your host.

## Pack a native build

Use Node.js, npm, `file` and `tar`. Supply the artifact directory from
[Landstrip], its full Git commit ID and a new output directory. For example:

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

[Landstrip]: https://github.com/landstrip/landstrip

## Licenses

The launcher and API use [Apache-2.0](LICENSE-APACHE). The native binaries
and packaging script use [LGPL-2.1-or-later](LICENSE-LGPL-2.1).
