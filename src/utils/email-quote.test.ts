import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { limpiar } from './email-quote';

describe('limpiar', () => {
  it('keeps only the new text before a Spanish quote marker', () => {
    const input = 'Gracias, lo reviso.\n\nEl jue escribió: …';
    assert.equal(limpiar(input), 'Gracias, lo reviso.');
  });

  it('returns the original text when the body is only a quote', () => {
    const input = 'El jue escribió: …';
    assert.equal(limpiar(input), input);
  });
});
