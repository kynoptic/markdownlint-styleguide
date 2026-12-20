// @ts-check

/**
 * A consumer imports telemetry through the package name, not a source path.
 * The rules it lints with must record into that same telemetry instance.
 */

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
      expect.objectContaining({ rule: 'sentence-case', original: 'Widget Setup Guide', fixed: 'Widget setup guide' })
    ]);
  });
});
