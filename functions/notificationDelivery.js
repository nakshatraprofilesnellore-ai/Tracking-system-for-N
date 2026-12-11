async function sendPushBestEffort({ tokens, send, removeInvalidTokens, logger = console }) {
  if (!tokens || tokens.length === 0) return { attempted: 0, sent: 0, failed: 0 };
  try {
    const result = await send(tokens);
    const invalidTokens = [];
    let sent = 0;
    let failed = 0;
    (result.responses || []).forEach((response, index) => {
      if (response.success) {
        sent += 1;
      } else {
        failed += 1;
        const code = response.error && response.error.code;
        if (code === 'messaging/invalid-registration-token'
          || code === 'messaging/registration-token-not-registered') {
          invalidTokens.push(tokens[index]);
        }
      }
    });
    if (invalidTokens.length && removeInvalidTokens) {
      try {
        await removeInvalidTokens(invalidTokens);
      } catch (error) {
        logger.warn('Could not remove invalid FCM tokens.', error);
      }
    }
    return { attempted: tokens.length, sent, failed };
  } catch (error) {
    logger.warn('FCM push delivery failed; in-app notifications remain saved.', error);
    return { attempted: tokens.length, sent: 0, failed: tokens.length, error: error.code || 'push_delivery_failed' };
  }
}

module.exports = { sendPushBestEffort };
