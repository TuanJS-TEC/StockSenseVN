import { useEffect, useRef, useState } from 'react';
import { api } from '../../api/index.js';
import { navigate } from '../../app/navigation.js';
import { Disclaimer } from '../../app/icons.jsx';
import { contextFromSearch, draftPlans, draftSaver, previousTurns, sourceCitations } from './context.js';

const suggestions = ['Giá FPT hôm nay?', 'Dự báo T+5 của VCB', 'Tin mới về HPG', 'VN-Index hôm nay thế nào?', 'Danh mục của tôi', 'R:R là gì?'];
// The server keeps no chat text (2026-12-04): this tab keeps the conversation in sessionStorage, so it survives a reload
// of the same tab and is gone when the tab closes. Sessions written before that still load their old history from the API.
const LOCAL = (sessionId) => `stocksense.chat.${sessionId}`;
const loadLocal = (sessionId) => { try { return JSON.parse(sessionStorage.getItem(LOCAL(sessionId)) ?? 'null'); } catch { return null; } };
const saveLocal = (sessionId, items) => { try { sessionStorage.setItem(LOCAL(sessionId), JSON.stringify(items)); } catch { /* full or blocked: memory only */ } };
const dropLocal = (sessionId) => { try { sessionStorage.removeItem(LOCAL(sessionId)); } catch { /* nothing kept */ } };
const vnd = new Intl.NumberFormat('vi-VN');
// One saver for the page: a double click on a card while it saves does nothing (spec 2026-12-10 §5.4).
const saveDrafts = draftSaver((plan) => api.plans.create(plan));
const time = new Intl.DateTimeFormat('vi-VN', { timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' });

// FR-M12: chat answers built from StockSense data with citations; order/advice requests are refused.
// compact: the conversation alone, for the floating quick-chat panel (ChatFab).
export function ChatPage({ compact = false }) {
  const [sessions, setSessions] = useState([]);
  const [llm, setLlm] = useState(null);
  const [selectedId, setSelectedId] = useState('');
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(null);
  const [contextSymbol, setContextSymbol] = useState(() => (compact ? null : contextFromSearch(window.location.search)));
  const endRef = useRef(null);

  async function refreshSessions(preferredId = '') {
    const result = await api.chat.sessions();
    setSessions(result.items);
    setLlm(Boolean(result.llm));
    const nextId = preferredId || (result.items.some((item) => item.id === selectedId) ? selectedId : result.items[0]?.id) || '';
    setSelectedId(nextId);
    return nextId;
  }

  useEffect(() => {
    refreshSessions().catch((e) => setError(e.message || 'Không tải được phiên chat.')).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!selectedId) { setMessages([]); return; }
    const local = loadLocal(selectedId);
    if (local) { setMessages(local); return; }
    let current = true;
    api.chat.messages(selectedId).then((result) => { if (current) setMessages(result.items); })
      .catch((e) => { if (current) setError(e.message || 'Không tải được lịch sử chat.'); });
    return () => { current = false; };
  }, [selectedId]);

  // "Mở Chat hỏi đáp" pressed while already here keeps the pathname, so the page is not remounted.
  useEffect(() => {
    if (compact) return undefined;
    const follow = () => setContextSymbol(contextFromSearch(window.location.search));
    window.addEventListener('popstate', follow);
    return () => window.removeEventListener('popstate', follow);
  }, []);

  function dropContext() {
    if (!compact) window.history.replaceState({}, '', '/chat');
    setContextSymbol(null);
  }

  useEffect(() => { endRef.current?.scrollIntoView?.({ block: 'end' }); }, [messages]);

  // A change to one message (the draft card's saved state), kept in this tab's copy of the conversation.
  function updateMessage(id, changes) {
    setMessages((current) => {
      const next = current.map((message) => (message.id === id ? { ...message, ...changes } : message));
      if (selectedId) saveLocal(selectedId, next);
      return next;
    });
  }

  async function send(event, text = draft) {
    event?.preventDefault();
    const question = text.trim();
    if (!question) return;
    setBusy(true); setError('');
    try {
      const sessionId = selectedId || (await api.chat.createSession()).session.id;
      // The same question sent again after a failure keeps its id, so the server counts and answers it once.
      const same = pending.current?.sessionId === sessionId && pending.current.question === question && pending.current.contextSymbol === contextSymbol;
      // Not crypto.randomUUID(): browsers only provide it on HTTPS or localhost, and the LAN site is plain HTTP.
      if (!same) pending.current = { sessionId, question, contextSymbol, id: '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16)) };
      const earlier = sessionId === selectedId ? messages : (loadLocal(sessionId) ?? []);
      const sent = await api.chat.sendMessage(sessionId, question, contextSymbol, pending.current.id, previousTurns(earlier));
      const asked = { id: pending.current.id, role: 'user', content: question, status: 'complete', citations: [], created_at: new Date().toISOString() };
      pending.current = null;
      setDraft('');
      const next = [...earlier, asked, sent.message];
      saveLocal(sessionId, next);
      setMessages(next);
      await refreshSessions(sessionId);
    } catch (e) { setError(e.message || 'Chat hiện chưa khả dụng.'); }
    finally { setBusy(false); }
  }

  if (loading) return <section className="content"><div className="card loading-card">Đang tải trò chuyện…</div></section>;
  const active = sessions.find((session) => session.id === selectedId);
  const conversation = <section className="card chat-conversation" aria-label="Nội dung hội thoại">
        <div className="card-h"><div><h2>{active?.title ?? 'Bắt đầu cuộc trò chuyện'}</h2><p className="small muted">Lịch sử chỉ hiển thị với chủ tài khoản.</p></div></div>
        <div className="chat-messages" aria-live="polite">
          {messages.map((message) => <article key={message.id} className={`chat-message ${message.role === 'user' ? 'from-user' : 'from-assistant'} ${message.status === 'blocked' ? 'blocked' : ''}`}>
            <span>{message.role === 'user' ? 'Bạn' : 'StockSense'} · {time.format(new Date(message.created_at))}{message.status === 'blocked' ? ' · đã từ chối' : ''}</span>
            {message.items?.some((item) => item.intent === 'general_finance_open' && item.status === 'served') && <p className="chat-ai-label">Kiến thức chung do AI giải thích (tham khảo)</p>}
            <p>{message.content}</p>
            {draftPlans(message.citations).length > 0 && <PlanDraftCard message={message} onSaved={(saved) => updateMessage(message.id, { planSaved: saved })} />}
            {sourceCitations(message.citations).length > 0 && <div className="chat-citations"><b>Nguồn:</b>{sourceCitations(message.citations).map((citation, index) => <Citation key={index} citation={citation} />)}</div>}
          </article>)}
          {!messages.length && <div className="chat-empty"><span className="chat-empty-icon" aria-hidden="true">◌</span><h3>Hỏi về dữ liệu của StockSense</h3><p>Ví dụ giá và biến động của một mã, dự báo T+2/T+5, tin mới, chỉ số thị trường, thuật ngữ, hoặc danh mục và Trade Plan của chính bạn. Chat không đưa lệnh hay khuyến nghị mua/bán.</p>
            <div className="chat-suggestions">{suggestions.map((question) => <button type="button" key={question} disabled={busy} onClick={() => send(null, question)}>{question}</button>)}</div>
          </div>}
          <div ref={endRef} />
        </div>
        {contextSymbol && <p className="chat-context small"><span className="chip info">Đang hỏi về {contextSymbol}</span>
          <button type="button" className="text-button" aria-label="Bỏ ngữ cảnh mã" onClick={dropContext}>Bỏ</button></p>}
        <form className="chat-composer" onSubmit={send}><label className="sr-only" htmlFor="chat-message">Nội dung câu hỏi</label><textarea id="chat-message" maxLength={8000} rows={3} value={draft} onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(e); } }} placeholder="Nhập câu hỏi, ví dụ: Giá FPT hôm nay? (Enter để gửi, Shift+Enter xuống dòng)" disabled={busy} />
          <div className="chat-composer-footer"><small>{draft.length}/8000</small><button className="btn pri" type="submit" disabled={!draft.trim() || busy}>{busy ? 'Đang trả lời…' : 'Gửi câu hỏi'}</button></div>
        </form>
        <Disclaimer>Chat chỉ trả lời từ dữ liệu của hệ thống và mang tính tham khảo, không phải tư vấn đầu tư.</Disclaimer>
      </section>;
  if (compact) return <>{error && <div className="note bad" role="alert">{error}</div>}{conversation}</>;
  return <section className="content chat-page">
    <header className="pagehead"><div><h1>Chat hỏi đáp</h1><p>Trả lời từ dữ liệu của StockSense VN: giá, dự báo, tin tức, thị trường, thuật ngữ và dữ liệu của chính bạn. Mỗi câu trả lời kèm nguồn.</p></div>{llm !== null && <span className="chip info">{llm ? 'Mô hình ngôn ngữ đọc câu hỏi, số liệu lấy từ dữ liệu hệ thống' : 'Trả lời theo dữ liệu, chưa dùng mô hình ngôn ngữ'}</span>}</header>
    {error && <div className="note bad" role="alert">{error}</div>}
    {conversation}
  </section>;
}

// Calculated plans from the chat (spec 2026-12-10-chat-plan-calculator-design §5.4): saved as drafts only on this click,
// through the Trade Plan API and its checks. message.planSaved = { done, error } is kept with the message in sessionStorage.
function PlanDraftCard({ message, onSaved }) {
  const plans = draftPlans(message.citations);
  const [saving, setSaving] = useState(false);
  const done = message.planSaved?.done ?? [];
  const all = done.length === plans.length;
  async function save() {
    setSaving(true);
    const result = await saveDrafts(message.id, plans, done);
    setSaving(false);
    if (result) onSaved(result);
  }
  return <div className="chat-plan-draft">
    <b>Trade Plan nháp từ số liệu bạn đưa</b>
    <ul>{plans.map((plan, index) => <li key={plan.symbol}>{plan.symbol}: vào {vnd.format(plan.entry_price)} đ · cắt lỗ {vnd.format(plan.stop_price)} đ · mục tiêu {vnd.format(plan.target_price)} đ · {vnd.format(plan.quantity)} cổ phiếu{done.includes(index) ? ' · đã lưu' : ''}</li>)}</ul>
    {message.planSaved?.error && <p className="note bad" role="alert">{message.planSaved.error}</p>}
    {all ? <button type="button" className="btn sm" onClick={() => navigate('/plans')}>Đã lưu — mở Trade Plan</button>
      : <button type="button" className="btn sm pri" disabled={saving} onClick={save}>{saving ? 'Đang lưu…' : `Lưu nháp (${plans.length - done.length} plan)`}</button>}
  </div>;
}

function Citation({ citation }) {
  const date = citation.date ? ` · ${new Date(`${citation.date.slice(0, 10)}T00:00:00Z`).toLocaleDateString('vi-VN', { timeZone: 'UTC' })}` : '';
  if (citation.url) return <a href={citation.url} target="_blank" rel="noopener noreferrer">{citation.label} ↗</a>;
  if (citation.path) return <button type="button" className="text-button" onClick={() => navigate(citation.path)}>{citation.label}</button>;
  return <span>{citation.label}{date}</span>;
}
