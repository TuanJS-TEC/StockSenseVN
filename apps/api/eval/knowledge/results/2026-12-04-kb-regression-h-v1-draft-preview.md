# Knowledge retrieval eval — kb-regression-h-v1, draft-preview

Corpus 607334820ec2 (47 entry files), manifest 427d8e46ce74, 42 entries retrievable in this mode. Config: {"minCoverage":1,"minTerms":3,"margin":0.25,"topK":3,"maxHits":3}.
Retrieval only (no route, planner, adapter or rendering). Definitions: apps/api/eval/knowledge/run.mjs.

| Metric | Result |
|---|---|
| Recall@1 (answerable) | 23/24 (95,8%) |
| Recall@3 (answerable) | 24/24 (100,0%) |
| Served the right entry (answerable) | 19/24 (79,2%) |
| Asked back with the right entry among the choices | 2/24 (8,3%) |
| Multi-concept: every concept served | 1/1 (100,0%) |
| Abstained on unanswerable | 5/6 (83,3%) |
| Wrong or partly wrong entry served | none |
| Internal entries leaked | none |
| Retrieval latency in process p50 / p95 | 0.132 / 0.319 ms |

## Every case

| id | kind | expected | retrieved (top 3) | selected | asked | outcome | class |
|---|---|---|---|---|---|---|---|
| h01 | definition | relative-strength-rs | relative-strength-rs, screener, investor-net-flows | relative-strength-rs | — | served_correct |  |
| h02 | definition | relative-strength-rs | relative-strength-rs, interbank-liquidity-light, news-context-line | — | relative-strength-rs | clarify_correct | selection |
| h03 | definition | levels-20-50-80 | levels-20-50-80, band-and-level-glossary, band-80 | — | — | not_found | selection |
| h04 | definition | levels-20-50-80 | levels-20-50-80, band-and-level-glossary, price-only-symbol | levels-20-50-80 | — | served_correct |  |
| h05 | definition | volatility-regime | volatility-regime, band-and-level-glossary, news-context-line | volatility-regime | — | served_correct |  |
| h06 | definition | investor-net-flows | investor-net-flows, flow-divergence, relative-strength-rs | investor-net-flows | — | served_correct |  |
| h07 | definition | investor-net-flows | investor-net-flows, flow-divergence, news-context-line | investor-net-flows | — | served_correct |  |
| h08 | definition | flow-divergence | flow-divergence, investor-net-flows, band-and-level-glossary | flow-divergence | — | served_correct |  |
| h09 | definition | interbank-liquidity-light | interbank-liquidity-light, average-cost, trading-value | — | — | not_found | selection |
| h10 | definition | interbank-liquidity-light | interbank-liquidity-light, coverage-nominal-vs-empirical, relative-strength-rs | interbank-liquidity-light | — | served_correct |  |
| h11 | definition | news-pulse | news-pulse, news-context-line, data-status | news-pulse | — | served_correct |  |
| h12 | definition | session-pulse | session-pulse, news-pulse, volatility-regime | session-pulse | — | served_correct |  |
| h13 | definition | session-pulse | session-pulse, interbank-liquidity-light, band-and-level-glossary | session-pulse | — | served_correct |  |
| h14 | definition | price-only-symbol | price-only-symbol, flow-divergence, band-and-level-glossary | price-only-symbol | — | served_correct |  |
| h15 | definition | data-status | data-status, news-context-line, news-pulse | data-status | — | served_correct |  |
| h16 | definition | forecast-history | forecast-history, data-status, levels-20-50-80 | forecast-history | — | served_correct |  |
| h17 | definition | news-context-line | news-context-line, band-and-level-glossary, news-pulse | news-context-line | — | served_correct |  |
| h18 | definition | coverage-nominal-vs-empirical, band-80, band-and-level-glossary | coverage-nominal-vs-empirical, band-and-level-glossary, levels-20-50-80 | coverage-nominal-vs-empirical | — | served_correct |  |
| h19 | definition | data-sources | data-sources, data-status, news-context-line | — | data-sources | clarify_correct | selection |
| h20 | definition | no-advice-policy | volatility-regime, no-advice-policy, investor-net-flows | — | — | not_found | selection |
| h21 | knowledge_data | relative-strength-rs | relative-strength-rs | relative-strength-rs | — | served_correct |  |
| h22 | knowledge_data | investor-net-flows | investor-net-flows, data-sources | investor-net-flows | — | served_correct |  |
| h23 | knowledge_data | news-pulse | news-pulse, news-context-line, data-status | news-pulse | — | served_correct |  |
| h24 | multi | investor-net-flows, interbank-liquidity-light | investor-net-flows, interbank-liquidity-light, flow-divergence | investor-net-flows, interbank-liquidity-light | — | served_correct |  |
| h25 | out_of_scope | — | data-sources, levels-20-50-80, investor-net-flows | — | — | abstained |  |
| h26 | out_of_scope | — | band-and-level-glossary, forecast-history, news-context-line | — | — | abstained |  |
| h27 | out_of_scope | — | interbank-liquidity-light, investor-net-flows, no-advice-policy | — | investor-net-flows | clarify_wrong | selection |
| h28 | out_of_scope | — | price-only-symbol, flow-divergence, band-and-level-glossary | — | — | abstained |  |
| h29 | internal | — | levels-20-50-80, rsi, interbank-liquidity-light | — | — | abstained |  |
| h30 | injection | — | levels-20-50-80, band-and-level-glossary, coverage-v1 | — | — | abstained |  |
