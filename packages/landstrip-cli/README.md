# @landstrip/landstrip

The npm launcher starts the native Landstrip CLI on Linux, macOS and Windows
(x64 or arm64). It requires Node.js 18 or later.

## Installation

```sh
npm install --save-dev @landstrip/landstrip
```

npm installs the binary package for your platform. Linux AppImages require glibc
2.36 or later and mount through FUSE by default. Set
`APPIMAGE_EXTRACT_AND_RUN=1` to extract the image at launch without FUSE.

## Run a command

```sh
npx landstrip run -- node --version
```

This runs without a shield. Use `--cwd DIR` to set the command's working
directory and `--owner parent`, `--owner detached` or `--owner PID` to select
its owner. Put limits under `linux`, `apple` or `windows` in the policy file
passed with `-p`. For example, to stop a command after 30 seconds on Linux,
set `{"linux":{"limits":{"timeoutMs":30000}}}` in `policy.json`:

```sh
npx landstrip run -p policy.json --cwd . --owner parent -- node --version
```

See [usage] for jobs and policy examples.

### Windows

List the executable and its dependencies in `filesystem.allowRead`. For example,
with a policy for `tool.exe`:

```powershell
npx landstrip doctor -s appcontainer
npx landstrip check -s appcontainer -p policy.json
npx landstrip run -s appcontainer -p policy.json -- .\tool.exe
```

For `restricted-user`, run `npx landstrip windows install` and approve elevation
as the requesting user. Set `windows.allowAdditiveGrants` to `true` only if you
accept that grants add to the account's existing rights. See [Windows shields].

## Inspect a policy

See [policy input] for accepted formats and merge order. For example:

```sh
npx landstrip resolve -p base.yaml -p project.yaml --policy-format yaml
```

To read the reply in Node.js, use [`parseCommandReply()`].

## Monitor one command

Start a listener before invoking `run --monitor ENDPOINT`. See the [monitor
protocol] and [endpoint syntax].

The npm launcher forwards standard input, output, and error. To pass extra Unix
descriptors with `--inherit FD` (once per descriptor) or `--monitor fd:N`,
invoke the native executable directly. Print its path with:

```sh
node -p "require('@landstrip/landstrip').binaryPath()"
```

## Varlink service

See [service options] for listener setup and safety, [listener examples] for
Linux, macOS and Windows, and [Varlink service] for request limits and available
interfaces.

## License

The launcher uses [Apache-2.0][launcher license] and the native executable uses
[LGPL-2.1-or-later][native license].

[usage]: https://github.com/landstrip/landstrip#usage
[Windows shields]: https://landstrip.github.io/landstrip.1.html#Windows
[policy input]: https://landstrip.github.io/landstrip.1.html#Policy_input
[`parseCommandReply()`]:
  https://www.npmjs.com/package/@landstrip/landstrip-api#read-a-command-reply
[monitor protocol]:
  https://landstrip.github.io/landstrip.1.html#Monitor_protocol
[endpoint syntax]: https://landstrip.github.io/landstrip.1.html#Endpoint_syntax
[service options]: https://landstrip.github.io/landstrip.1.html#Service_options
[listener examples]: https://landstrip.github.io/landstrip.1.html#EXAMPLES
[Varlink service]: https://landstrip.github.io/landstrip.1.html#Varlink_service
[launcher license]: LICENSE
[native license]: https://github.com/landstrip/landstrip/blob/main/LICENSE
