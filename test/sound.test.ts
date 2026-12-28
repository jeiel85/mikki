import assert from 'node:assert/strict';
import { test } from 'node:test';
import { seam } from '../src/audio/sound.ts';
test('a loop runs into its own start without a step', () => { const x = Float32Array.from({ length: 1000 }, (_, i) => Math.sin(i / 9) + (i > 700 ? 0.4 : 0)), a = 200, b = 900, before = x.slice(0, 800); seam(x, a, b, 60); assert.ok(Math.abs(x[b - 1] - x[a - 1]) < 1e-6); assert.deepEqual(x.slice(0, 800), before); for (let i = b - 60; i < b; i++) assert.ok(Math.abs(x[i] - x[i - 1]) < 0.2); });
