-- The typing-indicator feature was removed (not fixed): subscribeToTyping's
-- realtime callback compared against a stale closure of typingUserId
-- (effect deps didn't include it), so a DELETE event could never actually
-- clear the indicator once set — it would show "typing..." forever after
-- the other party typed once. Rather than patch the closure bug, the whole
-- feature (startTyping/stopTyping/subscribeToTyping in src/lib/chat.js,
-- and the UI in ChatScreen.js) was removed. This table backed it and has
-- no other purpose.
DROP TABLE IF EXISTS public.typing_indicators;
