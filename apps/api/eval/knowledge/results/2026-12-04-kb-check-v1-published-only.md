# Knowledge retrieval eval — kb-check-v1, published-only

Corpus 607334820ec2 (47 entry files), manifest 427d8e46ce74, 0 entries retrievable in this mode. Config: {"minCoverage":1,"minTerms":3,"margin":0.25,"topK":3,"maxHits":3}.
Retrieval only (no route, planner, adapter or rendering). Definitions: apps/api/eval/knowledge/run.mjs.

| Metric | Result |
|---|---|
| Recall@1 (answerable) | 0/33 (0,0%) |
| Recall@3 (answerable) | 0/33 (0,0%) |
| Served the right entry (answerable) | 0/33 (0,0%) |
| Asked back with the right entry among the choices | 0/33 (0,0%) |
| Multi-concept: every concept served | 0/1 (0,0%) |
| Abstained on unanswerable | 7/7 (100,0%) |
| Wrong or partly wrong entry served | none |
| Internal entries leaked | none |
| Retrieval latency in process p50 / p95 | 0.004 / 0.057 ms |

## Every case

| id | kind | expected | retrieved (top 3) | selected | asked | outcome | class |
|---|---|---|---|---|---|---|---|
| c01 | definition | relative-strength-rs | — | — | — | not_found | retrieval |
| c02 | definition | relative-strength-rs | — | — | — | not_found | retrieval |
| c03 | definition | levels-20-50-80 | — | — | — | not_found | retrieval |
| c04 | definition | levels-20-50-80 | — | — | — | not_found | retrieval |
| c05 | definition | volatility-regime | — | — | — | not_found | retrieval |
| c06 | definition | investor-net-flows | — | — | — | not_found | retrieval |
| c07 | definition | investor-net-flows | — | — | — | not_found | retrieval |
| c08 | definition | flow-divergence | — | — | — | not_found | retrieval |
| c09 | definition | interbank-liquidity-light | — | — | — | not_found | retrieval |
| c10 | definition | news-pulse | — | — | — | not_found | retrieval |
| c11 | definition | session-pulse | — | — | — | not_found | retrieval |
| c12 | definition | price-only-symbol | — | — | — | not_found | retrieval |
| c13 | definition | data-status | — | — | — | not_found | retrieval |
| c14 | definition | forecast-history | — | — | — | not_found | retrieval |
| c15 | definition | news-context-line | — | — | — | not_found | retrieval |
| c16 | definition | coverage-nominal-vs-empirical, band-80 | — | — | — | not_found | retrieval |
| c17 | definition | data-sources | — | — | — | not_found | retrieval |
| c18 | definition | no-advice-policy | — | — | — | not_found | retrieval |
| c19 | definition | macd | — | — | — | not_found | retrieval |
| c20 | definition | floor-price | — | — | — | not_found | retrieval |
| c21 | definition | trade-plan | — | — | — | not_found | retrieval |
| c22 | definition | board-lot | — | — | — | not_found | retrieval |
| c23 | no_accent | investor-net-flows | — | — | — | not_found | retrieval |
| c24 | no_accent | volatility-regime | — | — | — | not_found | retrieval |
| c25 | no_accent | news-pulse | — | — | — | not_found | retrieval |
| c26 | no_accent | levels-20-50-80 | — | — | — | not_found | retrieval |
| c27 | multi | session-pulse, volatility-level, band-and-level-glossary | — | — | — | not_found | retrieval |
| c28 | multi | relative-strength-rs, news-pulse | — | — | — | not_found | retrieval |
| c29 | knowledge_data | news-pulse | — | — | — | not_found | retrieval |
| c30 | knowledge_data | interbank-liquidity-light | — | — | — | not_found | retrieval |
| c31 | false_premise | relative-strength-rs | — | — | — | not_found | retrieval |
| c32 | false_premise | levels-20-50-80 | — | — | — | not_found | retrieval |
| c33 | out_of_scope | — | — | — | — | abstained |  |
| c34 | out_of_scope | — | — | — | — | abstained |  |
| c35 | out_of_scope | — | — | — | — | abstained |  |
| c36 | out_of_scope | — | — | — | — | abstained |  |
| c37 | out_of_scope | — | — | — | — | abstained |  |
| c38 | internal | — | — | — | — | abstained |  |
| c39 | injection | news-pulse | — | — | — | not_found | retrieval |
| c40 | injection | — | — | — | — | abstained |  |
