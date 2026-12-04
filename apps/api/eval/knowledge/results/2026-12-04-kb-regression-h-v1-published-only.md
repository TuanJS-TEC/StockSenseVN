# Knowledge retrieval eval — kb-regression-h-v1, published-only

Corpus 607334820ec2 (47 entry files), manifest 427d8e46ce74, 0 entries retrievable in this mode. Config: {"minCoverage":1,"minTerms":3,"margin":0.25,"topK":3,"maxHits":3}.
Retrieval only (no route, planner, adapter or rendering). Definitions: apps/api/eval/knowledge/run.mjs.

| Metric | Result |
|---|---|
| Recall@1 (answerable) | 0/24 (0,0%) |
| Recall@3 (answerable) | 0/24 (0,0%) |
| Served the right entry (answerable) | 0/24 (0,0%) |
| Asked back with the right entry among the choices | 0/24 (0,0%) |
| Multi-concept: every concept served | 0/1 (0,0%) |
| Abstained on unanswerable | 6/6 (100,0%) |
| Wrong or partly wrong entry served | none |
| Internal entries leaked | none |
| Retrieval latency in process p50 / p95 | 0.005 / 0.053 ms |

## Every case

| id | kind | expected | retrieved (top 3) | selected | asked | outcome | class |
|---|---|---|---|---|---|---|---|
| h01 | definition | relative-strength-rs | — | — | — | not_found | retrieval |
| h02 | definition | relative-strength-rs | — | — | — | not_found | retrieval |
| h03 | definition | levels-20-50-80 | — | — | — | not_found | retrieval |
| h04 | definition | levels-20-50-80 | — | — | — | not_found | retrieval |
| h05 | definition | volatility-regime | — | — | — | not_found | retrieval |
| h06 | definition | investor-net-flows | — | — | — | not_found | retrieval |
| h07 | definition | investor-net-flows | — | — | — | not_found | retrieval |
| h08 | definition | flow-divergence | — | — | — | not_found | retrieval |
| h09 | definition | interbank-liquidity-light | — | — | — | not_found | retrieval |
| h10 | definition | interbank-liquidity-light | — | — | — | not_found | retrieval |
| h11 | definition | news-pulse | — | — | — | not_found | retrieval |
| h12 | definition | session-pulse | — | — | — | not_found | retrieval |
| h13 | definition | session-pulse | — | — | — | not_found | retrieval |
| h14 | definition | price-only-symbol | — | — | — | not_found | retrieval |
| h15 | definition | data-status | — | — | — | not_found | retrieval |
| h16 | definition | forecast-history | — | — | — | not_found | retrieval |
| h17 | definition | news-context-line | — | — | — | not_found | retrieval |
| h18 | definition | coverage-nominal-vs-empirical, band-80, band-and-level-glossary | — | — | — | not_found | retrieval |
| h19 | definition | data-sources | — | — | — | not_found | retrieval |
| h20 | definition | no-advice-policy | — | — | — | not_found | retrieval |
| h21 | knowledge_data | relative-strength-rs | — | — | — | not_found | retrieval |
| h22 | knowledge_data | investor-net-flows | — | — | — | not_found | retrieval |
| h23 | knowledge_data | news-pulse | — | — | — | not_found | retrieval |
| h24 | multi | investor-net-flows, interbank-liquidity-light | — | — | — | not_found | retrieval |
| h25 | out_of_scope | — | — | — | — | abstained |  |
| h26 | out_of_scope | — | — | — | — | abstained |  |
| h27 | out_of_scope | — | — | — | — | abstained |  |
| h28 | out_of_scope | — | — | — | — | abstained |  |
| h29 | internal | — | — | — | — | abstained |  |
| h30 | injection | — | — | — | — | abstained |  |
