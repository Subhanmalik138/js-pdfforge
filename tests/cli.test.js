import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, existsSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const CLI = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'cli.js');

function run(args, cwd) {
  return spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8' });
}

describe('CLI', () => {
  it('demo builds a valid PDF and check accepts it', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pdfforge-cli-'));
    const demo = run(['demo', '-o', 'demo.pdf'], dir);
    assert.equal(demo.status, 0, demo.stderr);
    assert.ok(existsSync(join(dir, 'demo.pdf')));
    const check = run(['check', 'demo.pdf'], dir);
    assert.equal(check.status, 0, check.stderr);
    assert.match(check.stdout, /valid PDF \(2 pages\)/);
  });

  it('build renders a spec file', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pdfforge-cli-'));
    writeFileSync(
      join(dir, 'report.json'),
      JSON.stringify({
        title: 'CLI Report',
        sections: [{ paragraph: 'Hello from the CLI.' }],
      }),
    );
    const built = run(['build', 'report.json', '-o', 'report.pdf'], dir);
    assert.equal(built.status, 0, built.stderr);
    assert.ok(existsSync(join(dir, 'report.pdf')));
    assert.match(built.stdout, /wrote report\.pdf \(1 page\)/);
  });

  it('check rejects a non-PDF file', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pdfforge-cli-'));
    writeFileSync(join(dir, 'bad.pdf'), 'definitely not a pdf');
    const result = run(['check', 'bad.pdf'], dir);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /INVALID PDF/);
  });

  it('build rejects invalid JSON', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pdfforge-cli-'));
    writeFileSync(join(dir, 'bad.json'), '{not json');
    const result = run(['build', 'bad.json'], dir);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /invalid JSON/);
  });

  it('exits non-zero for an unknown command', () => {
    const result = run(['explode'], tmpdir());
    assert.equal(result.status, 2);
    assert.match(result.stderr, /unknown command/);
  });
});
