import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { countUnreadMessages } from './unread-messages';

describe('countUnreadMessages', () => {
  const messages = [
    { id: '1', senderEmail: 'arts@example.com' },
    { id: '2', senderEmail: 'Arts@Example.com' },
    { id: '3', senderEmail: 'pilot@airline.com' },
  ];

  it('counts unread replies that the user did not write', () => {
    assert.equal(countUnreadMessages(messages, 'pilot@airline.com', []), 2);
  });

  it('returns 0 after those replies are marked read', () => {
    assert.equal(countUnreadMessages(messages, 'pilot@airline.com', ['1', '2']), 0);
  });

  it('keeps a separate count for another user', () => {
    assert.equal(countUnreadMessages(messages, 'other@airline.com', []), 3);
    assert.equal(countUnreadMessages(messages, 'other@airline.com', ['1']), 2);
  });
});
