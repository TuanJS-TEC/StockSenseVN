import { createHmac, randomBytes } from 'node:crypto';
import { ApiError } from '../errors.js';
import { validateChatMessage } from './repository.js';

const LIMIT_TEXT = {
  day: 'Bạn đã dùng hết 30 câu hỏi hôm nay (giờ Việt Nam). Hạn mức đặt lại lúc 00:00.',
  minute: 'Bạn hỏi quá nhanh: tối đa 10 câu trong 60 giây.',
};
const CONFLICT_TEXT = {
  CHAT_CLIENT_ID_CONFLICT: 'Mã tin nhắn này đã được dùng cho một câu hỏi khác.',
  CHAT_IN_PROGRESS: 'Câu hỏi này đang được xử lý, vui lòng chờ.',
  CHAT_CLIENT_ID_USED: 'Câu trả lời của tin nhắn này không còn được lưu.',
};
// Compared on resend only; never logged. Keyed, so the value stored in chat_admissions cannot be matched against guessed
// questions without the key (CHAT_PAYLOAD_SECRET, else a key that lives only as long as the process: a resend after a
// restart is then refused as a conflict, and the client keeps its own copy of the answer).
const PAYLOAD_KEY = process.env.CHAT_PAYLOAD_SECRET || randomBytes(32);
const payloadHash = (content, contextSymbol) => createHmac('sha256', PAYLOAD_KEY).update(JSON.stringify([content, contextSymbol ?? null])).digest('hex');

// Answers of the last minutes, in process memory only, for a resent clientMessageId (the server stores no chat content).
// ponytail: one process, LRU by insertion; a second API process would need a shared store or would answer 409.
const REPLAY_MS = 10 * 60_000;
const REPLAY_MAX = 2000;
const replays = new Map();
const replayKey = (userId, messageId) => `${userId}:${messageId}`;
function remember(userId, message, now) {
  replays.set(replayKey(userId, message.id), { message, until: now + REPLAY_MS });
  while (replays.size > REPLAY_MAX) replays.delete(replays.keys().next().value);
}
function recall(userId, messageId, now) {
  const hit = replays.get(replayKey(userId, messageId));
  if (hit && hit.until > now) return hit.message;
  replays.delete(replayKey(userId, messageId));
  return null;
}

// POST /chat/sessions/:id/messages (spec 2026-11-30 §7): validate, own session, admit (quota + idempotency), answer, save.
// Anything that fails after admission gives the question back, so only answered questions count.
export async function handleChatMessage({ chat, quota, assistant, user, sessionId, body, now, requestId, elapsed }) {
  const { content: question, contextSymbol, clientMessageId } = validateChatMessage(body);
  await chat.assertSession(user.id, sessionId);
  const admission = await quota.admit({ userId: user.id, sessionId, clientMessageId, payloadHash: payloadHash(question, contextSymbol), now });
  if (admission.kind === 'limit') throw new ApiError(429, 'CHAT_QUOTA_EXCEEDED', LIMIT_TEXT[admission.reason]);
  if (admission.kind === 'conflict') throw new ApiError(409, admission.code, CONFLICT_TEXT[admission.code]);
  if (admission.kind === 'replay') {
    const message = recall(user.id, admission.messageId, now) ?? await chat.getAnswer(user.id, admission.messageId);
    if (!message) throw new ApiError(409, 'CHAT_CLIENT_ID_USED', CONFLICT_TEXT.CHAT_CLIENT_ID_USED);
    return { message };
  }
  try {
    const answer = await assistant.answer({ user, question, contextSymbol, requestId });
    // Only how the answer was produced reaches the database: no question, answer text or citations.
    const { status, engine, intent, filterResult, personal, plannerFallback, items } = answer;
    const { message: stored } = await chat.recordAnswer(user.id, sessionId, { status, engine, intent, filterResult, personal, plannerFallback, items },
      { requestId, latencyMs: elapsed() });
    await quota.complete(admission.admissionId, stored.id);
    // The answer goes back to the client only; the client keeps the conversation (sessionStorage).
    const message = { ...stored, content: answer.content, citations: answer.citations, requestId, overallStatus: answer.overallStatus, items: answer.items };
    remember(user.id, message, now);
    return { message };
  } catch (error) {
    await quota.refund(admission.admissionId);
    throw error;
  }
}
