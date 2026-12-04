import { createHash } from 'node:crypto';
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
// Compared on resend only; never logged.
const payloadHash = (content, contextSymbol) => createHash('sha256').update(JSON.stringify([content, contextSymbol ?? null])).digest('hex');

// POST /chat/sessions/:id/messages (spec 2026-11-30 §7): validate, own session, admit (quota + idempotency), answer, save.
// Anything that fails after admission gives the question back, so only answered questions count.
export async function handleChatMessage({ chat, quota, assistant, user, sessionId, body, now, requestId, elapsed }) {
  const { content: question, contextSymbol, clientMessageId } = validateChatMessage(body);
  await chat.assertSession(user.id, sessionId);
  const admission = await quota.admit({ userId: user.id, sessionId, clientMessageId, payloadHash: payloadHash(question, contextSymbol), now });
  if (admission.kind === 'limit') throw new ApiError(429, 'CHAT_QUOTA_EXCEEDED', LIMIT_TEXT[admission.reason]);
  if (admission.kind === 'conflict') throw new ApiError(409, admission.code, CONFLICT_TEXT[admission.code]);
  if (admission.kind === 'replay') {
    const message = await chat.getAnswer(user.id, admission.messageId);
    if (!message) throw new ApiError(409, 'CHAT_CLIENT_ID_USED', CONFLICT_TEXT.CHAT_CLIENT_ID_USED);
    return { message };
  }
  try {
    const answer = await assistant.answer({ user, question, contextSymbol, requestId, previousSymbols: () => chat.lastSymbols(user.id, sessionId) });
    const { message } = await chat.addExchange(user.id, sessionId, question, answer, { requestId, latencyMs: elapsed() });
    await quota.complete(admission.admissionId, message.id);
    return { message: { ...message, requestId, overallStatus: answer.overallStatus, items: answer.items } };
  } catch (error) {
    await quota.refund(admission.admissionId);
    throw error;
  }
}
