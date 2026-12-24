import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { crearDireccionRespuesta, leerDireccionRespuesta } from './reply-address';

const SECRET = 'unit-test-reply-address-secret';
const DOMAIN = 'respuestas.example.com';
const CLAIM_ID = '11111111-2222-4333-8444-555555555555';

describe('leerDireccionRespuesta', () => {
  it('returns the claim id for an address created by crearDireccionRespuesta', () => {
    const address = crearDireccionRespuesta(CLAIM_ID, SECRET, DOMAIN);
    assert.equal(leerDireccionRespuesta(address, SECRET), CLAIM_ID);
  });

  it('returns null when the signature is changed', () => {
    const address = crearDireccionRespuesta(CLAIM_ID, SECRET, DOMAIN);
    const [user, host] = address.split('@');
    const flipped = `${user.slice(0, -1)}${user.endsWith('a') ? 'b' : 'a'}@${host}`;
    assert.equal(leerDireccionRespuesta(flipped, SECRET), null);
  });

  it('returns null for an address without the expected format', () => {
    assert.equal(leerDireccionRespuesta('agente@arts.com', SECRET), null);
    assert.equal(leerDireccionRespuesta('claim-not-a-uuid-abc@respuestas.example.com', SECRET), null);
  });
});
