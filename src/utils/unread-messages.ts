export function countUnreadMessages(
  messages: Array<{ id: string; senderEmail: string }>,
  userEmail: string,
  readMessageIds: Iterable<string>
) {
  const ownEmail = userEmail.trim().toLowerCase();
  const read = new Set(readMessageIds);
  return messages.filter((message) => {
    const sender = message.senderEmail.trim().toLowerCase();
    return sender !== ownEmail && !read.has(message.id);
  }).length;
}
