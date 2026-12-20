// @ts-check

/**
 * A consumer imports telemetry through the package name, not a source path.
 * The rules it lints with must record into that same telemetry instance.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, test, expect, afterEach } from '@jest/globals';
import { lint } from 'markdownlint/promise';
import styleguideRules from 'markdownlint-styleguide';
import { initTelemetry, resetTelemetry } from 'markdownlint-styleguide/telemetry';

describe('telemetry package export', () => {
  afterEach(() => {
    initTelemetry({ enabled: false });
    resetTelemetry();
  });

  test('test_should_record_sc001_decision_when_consumer_enables_telemetry_from_package_subpath', async () => {
    const telemetry = initTelemetry({ enabled: true });

    await lint({
      strings: { 'guide.md': '# Widget Setup Guide\n' },
      customRules: styleguideRules,
      config: { default: false, 'sentence-case-heading': true }
    });

    const decisions = telemetry.getData().decisions;
    expect(decisions).toEqual([
      expect.objectContaining({ rule: 'sentence-case', original: 'Widget Setup Guide', fixed: 'Widget setup guide', file: 'guide.md', line: 1 })
    ]);
  });
});

describe('telemetry docs example', () => {
  // Runs the first code block in docs/telemetry.md as written, from a project that
  // installs this package, so a missing import in the example fails here.
  test('test_should_run_and_write_json_when_docs_example_is_copied_into_a_consumer', () => {
    const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
    const docs = fs.readFileSync(path.join(repoRoot, 'docs/telemetry.md'), 'utf8');
    const example = /```javascript\n([\s\S]*?)```/.exec(docs);
    expect(example).not.toBeNull();

    const consumerDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mdsg-telemetry-'));
    try {
      fs.mkdirSync(path.join(consumerDir, 'node_modules'));
      fs.symlinkSync(repoRoot, path.join(consumerDir, 'node_modules', 'markdownlint-styleguide'), 'dir');
      fs.writeFileSync(path.join(consumerDir, 'example.mjs'), /** @type {RegExpExecArray} */ (example)[1]);

      const result = spawnSync(process.execPath, ['example.mjs'], { cwd: consumerDir, encoding: 'utf8', timeout: 30000 });

      expect(result.stderr).toBe('');
      expect(result.status).toBe(0);
      expect(JSON.parse(fs.readFileSync(path.join(consumerDir, 'telemetry.json'), 'utf8'))).toHaveProperty('decisions');
    } finally {
      fs.rmSync(consumerDir, { recursive: true, force: true });
    }
  });
});
