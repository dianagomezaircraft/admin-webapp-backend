import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { listClaimsQuerySchema } from './claim.validator';

describe('listClaimsQuerySchema assignedTo', () => {
  it('accepts an agent UUID', () => {
    const parsed = listClaimsQuerySchema.parse({
      assignedTo: '7ee00893-aa26-4d85-b1ef-ee8995725397',
    });
    assert.equal(parsed.assignedTo, '7ee00893-aa26-4d85-b1ef-ee8995725397');
  });

  it('normalizes unassigned', () => {
    const parsed = listClaimsQuerySchema.parse({ assignedTo: ' Unassigned ' });
    assert.equal(parsed.assignedTo, 'unassigned');
  });

  it('rejects a value that is neither a UUID nor unassigned', () => {
    assert.throws(() => listClaimsQuerySchema.parse({ assignedTo: 'agent-1' }));
  });
});
