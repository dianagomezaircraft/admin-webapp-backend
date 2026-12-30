import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { deliveryStepFromEvent, messageStatusToApi, nextStoredStatus } from './message-status';

describe('messageStatusToApi', () => {
  it('maps stored statuses to the API values', () => {
    assert.equal(messageStatusToApi('SENDING'), 'sending');
    assert.equal(messageStatusToApi('SENT'), 'sent');
    assert.equal(messageStatusToApi('DELIVERED'), 'delivered');
    assert.equal(messageStatusToApi('FAILED'), 'failed');
  });

  it('treats a missing status as delivered', () => {
    assert.equal(messageStatusToApi(null), 'delivered');
  });
});

describe('nextStoredStatus', () => {
  it('moves sending to sent, then delivered', () => {
    assert.equal(nextStoredStatus('SENDING', 'sent'), 'SENT');
    assert.equal(nextStoredStatus('SENT', 'delivered'), 'DELIVERED');
  });

  it('does not move a delivered message backwards when sent arrives late', () => {
    assert.equal(nextStoredStatus('DELIVERED', 'sent'), 'DELIVERED');
  });

  it('marks a send or delivery failure as failed', () => {
    assert.equal(nextStoredStatus('SENDING', 'failed'), 'FAILED');
    assert.equal(nextStoredStatus('SENT', 'failed'), 'FAILED');
  });

  it('keeps a delivered message delivered if a later failure event arrives', () => {
    assert.equal(nextStoredStatus('DELIVERED', 'failed'), 'DELIVERED');
  });
});

describe('deliveryStepFromEvent', () => {
  it('maps Resend events onto the message lifecycle', () => {
    assert.equal(deliveryStepFromEvent('email.sent'), 'sent');
    assert.equal(deliveryStepFromEvent('email.delivered'), 'delivered');
    assert.equal(deliveryStepFromEvent('email.bounced'), 'failed');
    assert.equal(deliveryStepFromEvent('email.failed'), 'failed');
    assert.equal(deliveryStepFromEvent('email.received'), null);
  });
});
