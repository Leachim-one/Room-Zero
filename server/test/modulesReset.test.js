import { test, describe } from 'node:test';
import assert from 'node:assert';
import { MODULE_REGISTRY } from '../src/config/modules.js';

describe('Room Zero - Super-App Module Registry & Danger Zone Reset', () => {
  test('registers all required core mini-app modules', () => {
    const requiredModules = ['cs', 'maths', 'languages', 'bodyweight', 'chess', 'instructors'];
    for (const modKey of requiredModules) {
      assert.ok(MODULE_REGISTRY[modKey], `Missing registered module: ${modKey}`);
      assert.strictEqual(typeof MODULE_REGISTRY[modKey].name, 'string');
      assert.strictEqual(typeof MODULE_REGISTRY[modKey].unlockDay, 'number');
      assert.strictEqual(typeof MODULE_REGISTRY[modKey].reset, 'function');
    }
  });

  test('validates unlock day configuration across registered modules', () => {
    assert.strictEqual(MODULE_REGISTRY.cs.unlockDay, 1);
    assert.strictEqual(MODULE_REGISTRY.maths.unlockDay, 1);
    assert.strictEqual(MODULE_REGISTRY.bodyweight.unlockDay, 1);
    assert.strictEqual(MODULE_REGISTRY.languages.unlockDay, 4);
    assert.strictEqual(MODULE_REGISTRY.chess.unlockDay, 8);
  });
});
