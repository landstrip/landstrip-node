// SPDX-License-Identifier: Apache-2.0

export type {
  JobState,
  JobInfo,
  RunningJob,
  TerminalJob,
  ManagedJob,
  JobContext,
  RunJobOptions,
  JobStartRequest,
} from './jobs.js';

export type {
  MonitorEvent,
  MonitorReport,
  MonitorFailure,
  MonitorProcess,
  FilesystemDenial,
  NetworkDenial,
  Denial,
  Question,
  Verdict,
} from './monitor.js';

export type LandstripPathSelector =
  | string
  | { literal: string; glob?: never }
  | { glob: string; literal?: never };

export interface LandstripFilesystemPolicy {
  denyRead?: LandstripPathSelector[];
  denyReadAlways?: LandstripPathSelector[];
  allowRead?: LandstripPathSelector[];
  allowWrite?: LandstripPathSelector[];
  denyWrite?: LandstripPathSelector[];
  denyWriteAlways?: LandstripPathSelector[];
}

export interface LandstripNetworkPolicy {
  allowNetwork?: boolean;
  allowLocalBinding?: boolean;
  allowAllUnixSockets?: boolean;
  allowUnixSockets?: LandstripPathSelector[];
  allowedDomains?: string[];
  deniedDomains?: string[];
  /** Linux: replace the detected service manager socket paths. */
  supervisorSockets?: LandstripPathSelector[];
  httpProxyPort?: number;
  socksProxyPort?: number;
}

export interface LandstripLinuxPolicy {
  limits?: Limits;
}

export interface LandstripDarwinPolicy {
  limits?: Pick<Limits, 'timeoutMs' | 'graceMs'>;
  /**
   * Seatbelt log correlation tag: nonempty, without double quotes, backslashes,
   * ASCII controls or DEL; not null.
   */
  logTag?: string;
  allowTrustd?: boolean;
  allowMachLookup?: string[];
  allowAppleEvents?: boolean;
  allowMetal?: boolean;
  allowPty?: boolean;
}

export type LandstripWindowsAppContainerMode = 'lpac' | 'standard';

export interface LandstripWindowsPolicy {
  limits?: Omit<Limits, 'graceMs'>;
  appContainerMode?: LandstripWindowsAppContainerMode;
  allowLoopback?: boolean;
  /**
   * Accept the additive grants the restricted-user shield applies on top of
   * the sandbox account's own rights.
   */
  allowAdditiveGrants?: boolean;
}

/** Requested per-run limits. Supported limits apply with or without shields. */
export interface Limits {
  /** Positive bytes or a K, M, G or T suffix. */
  memory?: number | string;
  /** CPUs' worth of time per second, from 0.001 to 1,048,576. */
  cpu?: number;
  /** Concurrent processes, including threads on Linux. Maximum 4,294,967,295 on Windows. */
  pids?: number;
  /** Positive wall-clock timeout in milliseconds. */
  timeoutMs?: number;
  /** Nonnegative grace period in milliseconds. */
  graceMs?: number;
}

export interface LandstripPolicy {
  filesystem?: LandstripFilesystemPolicy;
  network?: LandstripNetworkPolicy;
  linux?: LandstripLinuxPolicy;
  apple?: LandstripDarwinPolicy;
  windows?: LandstripWindowsPolicy;
}

export type SandboxPlatform = 'linux' | 'apple' | 'windows';

/** Shield names in activation order. A platform narrows the allowed lists. */
export type Shields<P extends SandboxPlatform = SandboxPlatform> = {
  linux:
    | readonly ['container']
    | readonly ['machine']
    | readonly ['container', 'machine']
    | readonly ['machine', 'container'];
  apple: readonly ['seatbelt'];
  windows: readonly ['appcontainer'] | readonly ['restricted-user'];
}[P];

/** Shields run in order. An empty list disables them. */
export type ShieldSelection<P extends SandboxPlatform = SandboxPlatform> =
  | readonly []
  | Shields<P>;

export interface FeatureCapabilities {
  filesystemTiers: (keyof LandstripFilesystemPolicy)[];
  networkMediation: boolean;
  unixSocketFiltering: boolean;
  processIsolation: boolean;
}

export interface PlacementReport {
  tier: 'systemd' | 'cgroup';
  controllers: ('memory' | 'cpu' | 'pids')[];
}

export type ProbeReport = {
  supported: FeatureCapabilities;
  available: FeatureCapabilities;
} & (
  | ({ platform: 'linux'; shields: ShieldSelection<'linux'> } & (
      | { ok: true; error?: never; placement: PlacementReport }
      | { ok: false; error: string; placement?: PlacementReport }
    ))
  | ({ placement?: never } & ({ ok: true; error?: never } | { ok: false; error: string }) & (
      | { platform: 'apple'; shields: ShieldSelection<'apple'> }
      | { platform: 'windows'; shields: ShieldSelection<'windows'> }
    ))
);

export interface SandboxFilesystemConfig {
  denyRead: string[];
  denyReadAlways: string[];
  allowRead: string[];
  allowWrite: string[];
  denyWrite: string[];
  denyWriteAlways: string[];
}

export type ShellReadAccess = 'host' | 'policy';

export interface SandboxShellConfig {
  readAccess: ShellReadAccess;
}

export interface SandboxNetworkConfig {
  allowNetwork: boolean;
  allowLocalBinding: boolean;
  allowAllUnixSockets: boolean;
  allowUnixSockets: string[];
  allowedDomains: string[];
  deniedDomains: string[];
}

export interface SandboxLinuxConfig extends LandstripLinuxPolicy {
  shields: ShieldSelection<'linux'>;
}

export interface SandboxDarwinConfig extends LandstripDarwinPolicy {
  shields?: ShieldSelection<'apple'>;
  allowTrustd: boolean;
  allowMachLookup: string[];
  allowAppleEvents: boolean;
  allowPty: boolean;
}

export interface SandboxWindowsConfig extends LandstripWindowsPolicy {
  shields: ShieldSelection<'windows'>;
  appContainerMode: LandstripWindowsAppContainerMode;
  allowLoopback: boolean;
}

export interface SandboxConfig {
  shell?: SandboxShellConfig;
  network: SandboxNetworkConfig;
  filesystem: SandboxFilesystemConfig;
  linux?: SandboxLinuxConfig;
  apple?: SandboxDarwinConfig;
  windows?: SandboxWindowsConfig;
}

export type SandboxFilesystemConfigFile = Partial<SandboxFilesystemConfig>;
export type SandboxShellConfigFile = Partial<SandboxShellConfig>;
export type SandboxNetworkConfigFile = Partial<SandboxNetworkConfig>;
export type SandboxLinuxConfigFile = Partial<SandboxLinuxConfig>;
export type SandboxDarwinConfigFile = Partial<SandboxDarwinConfig>;
export type SandboxWindowsConfigFile = Partial<SandboxWindowsConfig>;

export interface SandboxConfigFile {
  shell?: SandboxShellConfigFile;
  network?: SandboxNetworkConfigFile;
  filesystem?: SandboxFilesystemConfigFile;
  linux?: SandboxLinuxConfigFile;
  apple?: SandboxDarwinConfigFile;
  windows?: SandboxWindowsConfigFile;
}

export type SandboxConfigOverrides = SandboxConfigFile;

export type {
  PathAccessDecision,
  DomainAccessDecision,
  EvaluateReadOptions,
  EvaluateWriteOptions,
  EvaluateDomainOptions,
  ExtractDeniedPathOptions,
} from './shared.js';

export { binaryPath, packageName } from '@landstrip/landstrip';

export type {
  ProxyPortRange,
  FilterProxyOptions,
  FilterProxyHandle,
  ProxyEnvironmentVariable,
  ProxyCredentials,
  CreateProxyEnvironmentOptions,
} from './proxy.js';
