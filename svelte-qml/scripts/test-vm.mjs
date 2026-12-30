#!/usr/bin/env zx
// All the tests, on Linux in the svelte-qml VM instead of on this machine.
//
//   just test-vm                    everything
//   just test-vm menus pickers      only test/menus.test.mjs, e2e/menus.spec.ts and so on
//   just test-vm --repeat=3 menus   three times in a row
//   just test-vm --from=DIR         another copy of the project
//   just test-vm --setup            only install what the tests need
//
// It copies the project as it is now, so files can be edited while it runs. One run at a
// time: a second one waits for the first. The Mac's own test is `just test-glass`.
import { createHash, randomBytes } from 'node:crypto';
import { homedir } from 'node:os';

const VM = 'svelte-qml';
const root = path.resolve(argv.from ?? path.join(import.meta.dirname, '..'));
const only = argv._.map(String);
const repeat = Number(argv.repeat ?? 1);
const config = path.join(homedir(), '.local/state/vm/ssh_config');
const sshArgs = ['-F', config, '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=10', '-o', 'ServerAliveInterval=15'];
const host = `vm-${VM}`;

if (only.some((name) => !/^[a-z0-9-]+$/.test(name)) || !Number.isInteger(repeat) || repeat < 1) {
	console.error('test-vm: give names of tests, such as "menus", and a whole number to --repeat');
	process.exit(2);
}

if ((await $`ssh ${sshArgs} ${host} true`.nothrow().quiet()).exitCode !== 0) {
	console.log(`test-vm: starting the ${VM} VM`);
	await $`vm start ${VM}`.quiet();
}

const lock = await fs.readFile(path.join(root, 'pnpm-lock.yaml'));
const deps = createHash('sha256').update(lock).digest('hex').slice(0, 12);
const run = `${new Date().toISOString().replace(/\D/g, '').slice(4, 14)}-${randomBytes(3).toString('hex')}`;
const work = `svelte-qml-tests/runs/${run}`;
await $`ssh ${sshArgs} ${host} ${`mkdir -p ${work}/scripts`}`.quiet();

const left = ['node_modules', 'dist', '.trellis', '.vscode', 'rug', 'test-results'].map((name) => `--exclude=/${name}`);
await $`rsync -a ${left} -e ${['ssh', ...sshArgs].join(' ')} ${root}/ ${`${host}:${work}/`}`.quiet();
// With --from, the copy may be older than this script.
await $`rsync -a -e ${['ssh', ...sshArgs].join(' ')} ${path.join(import.meta.dirname, 'test-vm-guest.sh')} ${`${host}:${work}/scripts/`}`.quiet();

// With a terminal, so that stopping this also stops what runs in the VM.
const command = `exec bash ${work}/scripts/test-vm-guest.sh ${work} ${deps} ${argv.setup ? 0 : repeat} ${only.join(' ')}`;
const running = $({ stdio: ['ignore', 'inherit', 'inherit'] })`ssh -tt ${sshArgs} ${host} ${command}`.nothrow();
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => running.kill());
const result = await running;
process.exit(result.exitCode ?? 1);
