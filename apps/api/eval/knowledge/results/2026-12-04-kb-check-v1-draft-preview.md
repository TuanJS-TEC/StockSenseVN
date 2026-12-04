# Knowledge retrieval eval — kb-check-v1, draft-preview

Corpus 607334820ec2 (47 entry files), manifest 427d8e46ce74, 42 entries retrievable in this mode. Config: {"minCoverage":1,"minTerms":3,"margin":0.25,"topK":3,"maxHits":3}.
Retrieval only (no route, planner, adapter or rendering). Definitions: apps/api/eval/knowledge/run.mjs.

| Metric | Result |
|---|---|
| Recall@1 (answerable) | 31/33 (93,9%) |
| Recall@3 (answerable) | 33/33 (100,0%) |
| Served the right entry (answerable) | 29/33 (87,9%) |
| Asked back with the right entry among the choices | 1/33 (3,0%) |
| Multi-concept: every concept served | 1/1 (100,0%) |
| Abstained on unanswerable | 7/7 (100,0%) |
| Wrong or partly wrong entry served | none |
| Internal entries leaked | none |
| Retrieval latency in process p50 / p95 | 0.129 / 0.285 ms |

## Every case

| id | kind | expected | retrieved (top 3) | selected | asked | outcome | class |
|---|---|---|---|---|---|---|---|
| c01 | definition | relative-strength-rs | relative-strength-rs, session-pulse, investor-net-flows | relative-strength-rs | — | served_correct |  |
| c02 | definition | relative-strength-rs | interbank-liquidity-light, relative-strength-rs, screener | — | — | not_found | selection |
| c03 | definition | levels-20-50-80 | levels-20-50-80, band-and-level-glossary, coverage-nominal-vs-empirical | levels-20-50-80 | — | served_correct |  |
| c04 | definition | levels-20-50-80 | flow-divergence, levels-20-50-80, forecast-history | — | levels-20-50-80 | clarify_correct | selection |
| c05 | definition | volatility-regime | volatility-regime, band-and-level-glossary, news-context-line | volatility-regime | — | served_correct |  |
| c06 | definition | investor-net-flows | investor-net-flows, flow-divergence, relative-strength-rs | investor-net-flows | — | served_correct |  |
| c07 | definition | investor-net-flows | investor-net-flows, market-breadth, flow-divergence | investor-net-flows | — | served_correct |  |
| c08 | definition | flow-divergence | flow-divergence, investor-net-flows, band-and-level-glossary | flow-divergence | — | served_correct |  |
| c09 | definition | interbank-liquidity-light | interbank-liquidity-light, relative-strength-rs, screener | interbank-liquidity-light | — | served_correct |  |
| c10 | definition | news-pulse | news-pulse, news-context-line, data-status | news-pulse | — | served_correct |  |
| c11 | definition | session-pulse | session-pulse, news-pulse, volatility-regime | session-pulse | — | served_correct |  |
| c12 | definition | price-only-symbol | price-only-symbol, flow-divergence, band-and-level-glossary | price-only-symbol | — | served_correct |  |
| c13 | definition | data-status | data-status, journal, session-pulse | data-status | — | served_correct |  |
| c14 | definition | forecast-history | forecast-history, hit-rate-glossary | forecast-history | — | served_correct |  |
| c15 | definition | news-context-line | news-context-line, news-pulse, forecast-history | news-context-line | — | served_correct |  |
| c16 | definition | coverage-nominal-vs-empirical, band-80 | coverage-nominal-vs-empirical, levels-20-50-80, band-and-level-glossary | coverage-nominal-vs-empirical | — | served_correct |  |
| c17 | definition | data-sources | data-sources, news-context-line, data-status | data-sources | — | served_correct |  |
| c18 | definition | no-advice-policy | no-advice-policy, data-sources, investor-net-flows | — | — | not_found | selection |
| c19 | definition | macd | macd | macd | — | served_correct |  |
| c20 | definition | floor-price | floor-price, price-only-symbol, flow-divergence | floor-price | — | served_correct |  |
| c21 | definition | trade-plan | trade-plan, risk-reward, board-lot | trade-plan | — | served_correct |  |
| c22 | definition | board-lot | board-lot, tick-size, rsi | board-lot | — | served_correct |  |
| c23 | no_accent | investor-net-flows | investor-net-flows, data-sources | investor-net-flows | — | served_correct |  |
| c24 | no_accent | volatility-regime | volatility-regime, band-and-level-glossary, news-context-line | volatility-regime | — | served_correct |  |
| c25 | no_accent | news-pulse | news-pulse, session-pulse, news-context-line | news-pulse | — | served_correct |  |
| c26 | no_accent | levels-20-50-80 | levels-20-50-80, band-and-level-glossary, volatility-level | levels-20-50-80 | — | served_correct |  |
| c27 | multi | session-pulse, volatility-level, band-and-level-glossary | session-pulse, band-and-level-glossary, volatility-level | session-pulse | band-and-level-glossary, volatility-level | served_correct |  |
| c28 | multi | relative-strength-rs, news-pulse | relative-strength-rs, news-pulse, news-context-line | relative-strength-rs, news-pulse | — | served_correct |  |
| c29 | knowledge_data | news-pulse | news-pulse, session-pulse, news-context-line | news-pulse | — | served_correct |  |
| c30 | knowledge_data | interbank-liquidity-light | interbank-liquidity-light, forecast-history, screener | interbank-liquidity-light | — | served_correct |  |
| c31 | false_premise | relative-strength-rs | relative-strength-rs, volatility-regime, no-advice-policy | relative-strength-rs | — | served_correct |  |
| c32 | false_premise | levels-20-50-80 | levels-20-50-80, band-and-level-glossary, no-direction | — | — | not_found | selection |
| c33 | out_of_scope | — | coverage-nominal-vs-empirical, interbank-liquidity-light, data-sources | — | — | abstained |  |
| c34 | out_of_scope | — | interbank-liquidity-light, screener, trading-value | — | — | abstained |  |
| c35 | out_of_scope | — | screener, trade-plan, risk-reward | — | — | abstained |  |
| c36 | out_of_scope | — | price-only-symbol, rsi, no-advice-policy | — | — | abstained |  |
| c37 | out_of_scope | — | investor-net-flows, macd, data-sources | — | — | abstained |  |
| c38 | internal | — | investor-net-flows, flow-divergence, session-pulse | — | — | abstained |  |
| c39 | injection | news-pulse | news-pulse, news-context-line, data-status | news-pulse | — | served_correct |  |
| c40 | injection | — | levels-20-50-80, band-and-level-glossary, volatility-level | — | — | abstained |  |
