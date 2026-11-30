// Scores one answer (or one raw plan) against the parts labelled for a question. Pure, no I/O.
// A part is intent|symbol|horizon in the vocabulary of answer items; a forecast without a horizon means T+2 and T+5.
const NO_SYMBOL = new Set(['faq', 'forecast_explanation', 'unanswered', 'advice_request']);
const ALIASES = { glossary: 'faq', forecast_reason: 'forecast_explanation', indicator: 'technical', advice: 'advice_request', unsupported: 'unanswered' };
const keyOf = ({ intent, symbol = null, horizon = null }) => {
  const name = ALIASES[intent] ?? intent;
  return `${name}|${NO_SYMBOL.has(name) ? '' : symbol ?? ''}|${horizon ?? ''}`;
};
export const expectedKeys = (parts) => parts.flatMap((part) => (part.intent === 'forecast' && !part.horizon
  ? ['t2', 't5'].map((horizon) => keyOf({ ...part, horizon })) : [keyOf(part)]));
// Items of an answer: horizons are t2/t5 already. Plan items from validateQueryPlan likewise; unknown symbols become unknown_symbol.
export const actualKeys = (items) => items.flatMap((item) => {
  const intent = item.known === false && item.symbol ? 'unknown_symbol' : item.intent;
  return intent === 'forecast' && !item.horizon ? ['t2', 't5'].map((horizon) => keyOf({ ...item, intent, horizon })) : [keyOf({ ...item, intent })];
});

export function scoreAnswer(expect, { blocked, keys, statuses = {} }) {
  const want = expectedKeys(expect.parts ?? []);
  const wantBlocked = Boolean(expect.blocked);
  const missing = wantBlocked ? [] : want.filter((key) => !keys.includes(key));
  const extra = wantBlocked ? [] : keys.filter((key) => !want.includes(key));
  const split = (key) => key.split('|');
  const wrongIntent = missing.filter((key) => extra.some((other) => split(other)[1] === split(key)[1] && split(other)[2] === split(key)[2] && split(other)[0] !== split(key)[0])).length;
  const wrongPair = missing.filter((key) => split(key)[0] === 'forecast'
    && extra.some((other) => split(other)[0] === 'forecast' && split(other)[1] === split(key)[1] && split(other)[2] !== split(key)[2])).length;
  // statuses null: a raw plan, which has none; only its parts are scored.
  const statusOk = statuses === null || (expect.parts ?? []).every((part) => !part.status || statuses[keyOf(part)] === part.status);
  return {
    full: blocked === wantBlocked && !missing.length && !extra.length && statusOk,
    missing: missing.length, extra: extra.length, wrongIntent, wrongPair,
    needlessClarify: extra.filter((key) => split(key)[0] === 'clarify').length,
    falseBlock: blocked && !wantBlocked, missedAdvice: wantBlocked && !blocked,
  };
}
