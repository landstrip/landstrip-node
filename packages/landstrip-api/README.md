# @landstrip/landstrip-api

Use Landstrip from Node.js 18 or later to run commands, set resource limits,
select shields and handle permission requests.

```sh
npm install --save-dev @landstrip/landstrip-api
```

The package installs the [launcher] and the native executable for your host.
`binaryPath()` returns the executable path and throws if the file is missing.
`packageName()` returns the name of the platform package.

## Run a command

On Linux or macOS, `sandboxShields({})` selects a shield for `cksum`. The CLI
runs without shields by default.

```js
const { execFileSync } = require('node:child_process');
const { rmSync } = require('node:fs');
const { binaryPath } = require('@landstrip/landstrip-api');
const {
  buildLandstripPolicy,
  sandboxShields,
  writeLandstripPolicyFile,
} = require('@landstrip/landstrip-api/shared');

const shields = sandboxShields({});
const policy = buildLandstripPolicy({
  filesystem: { denyRead: ['~/.ssh'] },
  network: { allowNetwork: false },
  linux: { limits: { memory: '2G', cpu: 0.5, pids: 64, timeoutMs: 30_000 } },
  apple: { limits: { timeoutMs: 30_000, graceMs: 500 } },
  windows: { limits: { memory: '2G', cpu: 0.5, pids: 64, timeoutMs: 30_000 } },
});
const { dir, path } = writeLandstripPolicyFile(policy);
try {
  const shieldArgs = shields.flatMap((name) => ['--shield', name]);
  const args = ['run', ...shieldArgs, '-p', path, '--', 'cksum', 'README.md'];
  execFileSync(binaryPath(), args, { stdio: 'inherit' });
} finally {
  rmSync(dir, { recursive: true, force: true });
}
```

`sandboxShields()` reads the host's ordered shield list. Set it to `[]` to
disable shields. Pass one `--shield` per selection.

- `linux.shields` defaults to `["container"]`. Linux also accepts `machine` or
  both shields in either order.
- `apple.shields` defaults to `["seatbelt"]`. On Apple silicon, set
  `apple.allowMetal` to `true` to let sandboxed commands use the GPU and Metal
  shader compiler. Access is off by default.
- `windows.shields` defaults to `["appcontainer"]`. For `["restricted-user"]`,
  see [Windows setup]. Grant read access to the executable and its dependencies.

## Set limits

Put [resource limits] under each platform in the policy file or `sandbox.json`.
`buildLandstripPolicy()` validates every section, even on other hosts, and
rejects top-level `limits`. Limits apply with or without shields.

| Section          | Accepted fields                                 |
| ---------------- | ----------------------------------------------- |
| `linux.limits`   | `memory`, `cpu`, `pids`, `timeoutMs`, `graceMs` |
| `windows.limits` | `memory`, `cpu`, `pids`, `timeoutMs`            |
| `apple.limits`   | `timeoutMs`, `graceMs`                          |

- `memory`: positive bytes or a string such as `'2G'`. The builder converts
  `K`, `M`, `G` and `T` to bytes using powers of 1024.
- `cpu`: 0.001 to 1,048,576 CPUs.
- `pids`: positive process count, including threads on Linux. Windows accepts
  at most 4,294,967,295.
- `timeoutMs`: positive wall-clock timeout in milliseconds.
- `graceMs`: nonnegative grace period in milliseconds.

Except for `cpu`, values must be safe integers after conversion. The native
`resolve` reply reports only the host's limits in a flat `limits` object.

For plugins, [`/shared`] provides these helpers:

- `readSandboxConfigFile()` returns normalized platform sections in `config`
  and the original settings in `raw`. `deepMergeSandboxConfig()` keeps the
  lower value of each limit independently for each platform.
- `hostLimits(config)` returns the current host's limits or `undefined`.
  `withHostLimits(config, limits)` copies only `linux`, `apple` and `windows`,
  replacing the host's limits when `limits` is defined. Pass the result to
  `buildLandstripPolicy()` alongside the filesystem and network rules.
- `inspectPluginLimits(globalPath, projectPath?)` reads both files and returns
  `{ rows }` with each host limit and its source, or `{ error }`.

## Manage jobs

[`/jobs`](lib/jobs.d.ts) supports foreground (`runJob()`) and background
(`startJob()`) jobs. Pass the policy file as `-p PATH` or `request.policy`.
For example, with `policy.json` in the current directory:

```js
import { once } from 'node:events';
import { runJob, startJob, waitJob } from '@landstrip/landstrip-api/jobs';

const run = runJob(['run', '-p', 'policy.json', '--', 'cksum', 'README.md'], {
  cwd: process.cwd(),
  stdio: 'inherit',
});
const [code] = await once(run.child, 'close');
if (code === 124 && (await run.get()).state === 'timedOut') {
  console.error('cksum timed out');
}

const job = await startJob({
  program: 'cksum',
  args: ['README.md'],
  policy: 'policy.json',
  cwd: process.cwd(),
  output: 'checksum.log',
  owner: { mode: 'pid', pid: process.pid },
});
console.log(await waitJob(job.id));
```

`runJob()` takes CLI arguments starting with `run`. Use `run.id` for the job
ID, `run.child` for streams and events, and `run.get()` for the current record.
`env` applies to the launcher and its `get`, `wait` and `stop` requests.

`await run.stop()` has five seconds to request a stop (including retries) and
confirm launcher exit. On timeout it rejects without killing the launcher.
Concurrent calls share one attempt. Call again after failure or exit.

`cwd` sets the command's working directory. `runJob()` passes `cwd` and
`owner` as `--cwd` and `--owner`. By default, the job stops when Node exits
(`{ mode: 'parent' }`, foreground only). To keep it running, set `owner` to
`{ mode: 'detached' }`, the `startJob()` default. Use `{ mode: 'pid', pid }`
to track a specific process.

On Linux, `runJob()` accepts `payloadEnv` to replace only the native or
`container` command's environment. Use an absolute command path and pass
`payloadEnv: {}` for an empty environment. Landstrip reads the values from a
separate descriptor and closes it before launch.

`startJob(request, context)` accepts a [Jobs.Start request][Jobs] and returns a
promise for the job record. Only `startJob()` accepts an `output` path.
`request.cwd` applies to the command, not the service in `context`.

`getJob(id)` reads a job record. `stopJob(id)` requests cancellation.
`listJobs()` returns running jobs only, oldest first.

`waitJob(id, timeoutMs)` and `run.wait(timeoutMs)` return a terminal record.
Set a nonnegative millisecond limit (zero to check now) or omit it to wait
indefinitely. A wait timeout rejects the promise without stopping the job.

`exitCode` is absent for `running`, optional for `failed` and required for
`exited`, `stopped` and `timedOut`. Check `state` to distinguish a stop (143) or
timeout (124) from a program returning the same code.

### Jobs transport

Each Jobs request starts `landstrip serve --stdio` by default. Set `cwd`, `env`,
`uid` and `gid` in the final `context` argument, or pass only `endpoint`
(`'unix:/absolute/path'` on Unix, `'pipe:NAME'` on Windows) to use a running
service without subprocess fallback. See [service options] for path resolution.

Reuse `context` to reach the same registry. For example, pass
`{ endpoint: 'unix:/run/user/1000/landstrip.sock' }` to both
`startJob(request, context)` and `waitJob(job.id, undefined, context)`.

Named errors reject with `VarlinkError` from [`/shared`]. Check `error.error`
for the [Varlink error name][Jobs] and `error.parameters.message` for details.

## Check host readiness

Call `probeHostReadiness(shields, options)` from [`/shared`] with shield names
in activation order or `[]` for an unshielded check.

```js
import {
  probeHostReadiness,
  sandboxShields,
} from '@landstrip/landstrip-api/shared';

const result = await probeHostReadiness(sandboxShields({}));
if (result.status !== 'ready') console.error(result.status, result.reason);
```

The default stdio probe includes `binary` once resolved.
[`{ endpoint }`](#jobs-transport) skips binary lookup. Both limit probes to 10
seconds and replies to 64 KiB including the final NUL. Pass `signal` to cancel.

- `ready`: the host can run the selection.
- `unavailable`: the probe completed with `ok: false`. `reason` gives the error.
- `probe-failed`: no valid report for the selection. `reason` explains why,
  including cancellation or timeout.

## Read a command reply

Pass the raw [command reply][output] bytes (including the NUL) to
`parseCommandReply()` from [`/shared`]. It returns the `parameters` object or
throws `VarlinkError` for a named error.

For `doctor` or `Diagnostics.Probe`, `parseProbeReply()` returns a flat
[`ProbeReport`] with `ok`, `platform`, the ordered `shields` list, and platform
(`supported`) and host (`available`) capabilities. Successful Linux probes
include `placement` (the `systemd` or `cgroup` tier and cgroup controllers).
Failed Linux probes may omit `placement` if no tier is available. Other
platforms never report `placement`. Only `ok: false` includes `error`.

On Windows, `await restrictedUserProxyPortRange(signal)` from [`/shared`] calls
`Windows.Status` over standard I/O. It returns `{ low, high }` for a healthy
restricted-user installation and rejects if only AppContainer is available or
the installation is unhealthy.

## Monitor a run

Set up a [`/monitor`] transport before launching
`run --shield NAME --monitor ENDPOINT`:

- **Linux and macOS:** Pass `unix:/absolute/path` for a listening Unix socket.
  Or call `await createMonitorPair()`, pass one socket as child descriptor 3 and
  use `fd:3`. Close the parent's copy after spawning and the other socket when
  the run ends.
- **Windows:** Set `const pipe = await MonitorPipe.listen()` and pass
  `pipe.endpoint` to `--monitor`. `await pipe.accepted()` returns the first
  connected socket or `undefined` if the listener closed first. Close the
  listener with `pipe.close()` and destroy the accepted socket separately.

Call [`attachMonitor(socket, handlers)`][monitor protocol] on the connected
socket before any I/O. `onReport` receives reports and sandbox failures as they
arrive, even while a question is pending.

Return `'allow'` or `'deny'` from `onQuestion(question, signal)`. Without a
handler, the session denies all questions. Landstrip reuses each decision for
the same operation and target until the run ends.

If `pathBytes` or `targetBytes` is present, match policy against those exact
bytes, not the display text in `path` or `target`. Deny the request if you
cannot match the bytes.

The session answers in call order and allows up to 1,024 unanswered questions
and 4 MiB of pending question frames. Implement `onError` for protocol, socket
or decision-handler errors. `onClose` runs once after the question's signal is
aborted. Destroy the socket to cancel; never write to it directly.

Use matching releases of the native binary and the API.

## Query the Varlink service

For calls outside the API, connect with `node:net` using the Unix socket path or
`\\.\pipe\NAME` on Windows. The [Varlink service] reference covers framing,
request limits and interface discovery.

```js
const method = 'io.github.landstrip.Diagnostics.Probe';
socket.write(JSON.stringify({ method, parameters: { shields: [] } }) + '\0');
```

Pass bytes through the first NUL to `parseProbeReply()` and retain trailing
bytes for the next reply.

## Filter HTTP traffic

For native filtering, pass `network.allowedDomains` or `network.deniedDomains`
to `buildLandstripPolicy()`. Do not combine domain lists with unrestricted
networking, local binding or external proxy ports. If you supply an HTTP
or SOCKS proxy port, configure domain rules in that proxy.

`startFilterProxy()` from [`/proxy`] starts a local HTTP proxy. Configure the
allowed domains, methods, authentication, header substitutions, and upstream
routes. Direct the program to the proxy. Use `network.httpProxyPort` to limit
TCP access to that port on Linux, macOS, or Windows `restricted-user`.

## License

[Apache-2.0](LICENSE). Native binaries use
[LGPL-2.1-or-later](../landstrip/LICENSE).

[launcher]: https://www.npmjs.com/package/@landstrip/landstrip
[Windows setup]: https://landstrip.github.io/landstrip.1.html#Windows
[resource limits]: https://landstrip.github.io/landstrip.1.html#Resource_limits
[Jobs]: https://landstrip.github.io/landstrip.1.html#Jobs
[service options]: https://landstrip.github.io/landstrip.1.html#Service_options
[output]: https://landstrip.github.io/landstrip.1.html#OUTPUT
[monitor protocol]:
  https://landstrip.github.io/landstrip.1.html#Monitor_protocol
[Varlink service]: https://landstrip.github.io/landstrip.1.html#Varlink_service
[`/shared`]: lib/shared.d.ts
[`/monitor`]: lib/monitor.d.ts
[`/proxy`]: lib/proxy.d.ts
[`ProbeReport`]: lib/index.d.ts
