# Knowledge retrieval eval — kb-eval-v1, published-only

Corpus 607334820ec2 (47 entry files), manifest 427d8e46ce74, 0 entries retrievable in this mode. Config: {"minCoverage":1,"minTerms":3,"margin":0.25,"topK":3,"maxHits":3}.
Retrieval only (no route, planner, adapter or rendering). Definitions: apps/api/eval/knowledge/run.mjs.

| Metric | Result |
|---|---|
| Recall@1 (answerable) | 0/102 (0,0%) |
| Recall@3 (answerable) | 0/102 (0,0%) |
| Served the right entry (answerable) | 0/102 (0,0%) |
| Asked back with the right entry among the choices | 0/102 (0,0%) |
| Multi-concept: every concept served | 0/8 (0,0%) |
| Abstained on unanswerable | 18/18 (100,0%) |
| Wrong or partly wrong entry served | none |
| Internal entries leaked | none |
| Retrieval latency in process p50 / p95 | 0.005 / 0.026 ms |

## Every case

| id | kind | expected | retrieved (top 3) | selected | asked | outcome | class |
|---|---|---|---|---|---|---|---|
| d01 | definition | relative-strength-rs | — | — | — | not_found | retrieval |
| d02 | definition | relative-strength-rs | — | — | — | not_found | retrieval |
| d03 | definition | relative-strength-rs | — | — | — | not_found | retrieval |
| d04 | definition | levels-20-50-80 | — | — | — | not_found | retrieval |
| d05 | definition | levels-20-50-80 | — | — | — | not_found | retrieval |
| d06 | definition | levels-20-50-80 | — | — | — | not_found | retrieval |
| d07 | definition | volatility-regime | — | — | — | not_found | retrieval |
| d08 | definition | volatility-regime | — | — | — | not_found | retrieval |
| d09 | definition | volatility-regime | — | — | — | not_found | retrieval |
| d10 | definition | investor-net-flows | — | — | — | not_found | retrieval |
| d11 | definition | investor-net-flows | — | — | — | not_found | retrieval |
| d12 | definition | investor-net-flows | — | — | — | not_found | retrieval |
| d13 | definition | investor-net-flows | — | — | — | not_found | retrieval |
| d14 | definition | flow-divergence | — | — | — | not_found | retrieval |
| d15 | definition | flow-divergence | — | — | — | not_found | retrieval |
| d16 | definition | interbank-liquidity-light | — | — | — | not_found | retrieval |
| d17 | definition | interbank-liquidity-light | — | — | — | not_found | retrieval |
| d18 | definition | interbank-liquidity-light | — | — | — | not_found | retrieval |
| d19 | definition | news-pulse | — | — | — | not_found | retrieval |
| d20 | definition | news-pulse | — | — | — | not_found | retrieval |
| d21 | definition | session-pulse | — | — | — | not_found | retrieval |
| d22 | definition | session-pulse | — | — | — | not_found | retrieval |
| d23 | definition | price-only-symbol | — | — | — | not_found | retrieval |
| d24 | definition | price-only-symbol | — | — | — | not_found | retrieval |
| d25 | definition | data-status | — | — | — | not_found | retrieval |
| d26 | definition | data-status | — | — | — | not_found | retrieval |
| d27 | definition | data-status | — | — | — | not_found | retrieval |
| d28 | definition | forecast-history | — | — | — | not_found | retrieval |
| d29 | definition | forecast-history | — | — | — | not_found | retrieval |
| d30 | definition | news-context-line | — | — | — | not_found | retrieval |
| d31 | definition | coverage-nominal-vs-empirical | — | — | — | not_found | retrieval |
| d32 | definition | data-sources | — | — | — | not_found | retrieval |
| d33 | definition | data-sources | — | — | — | not_found | retrieval |
| d34 | definition | no-advice-policy | — | — | — | not_found | retrieval |
| d35 | definition | band-80, band-and-level-glossary | — | — | — | not_found | retrieval |
| d36 | definition | volatility-level, band-and-level-glossary | — | — | — | not_found | retrieval |
| d37 | definition | coverage-v1 | — | — | — | not_found | retrieval |
| d38 | definition | no-direction, no-direction-glossary | — | — | — | not_found | retrieval |
| d39 | definition | hit-rate-glossary, forecast-history | — | — | — | not_found | retrieval |
| d40 | definition | rsi | — | — | — | not_found | retrieval |
| d41 | definition | tick-size | — | — | — | not_found | retrieval |
| d42 | definition | ceiling-price | — | — | — | not_found | retrieval |
| d43 | definition | watchlist | — | — | — | not_found | retrieval |
| d44 | definition | average-cost | — | — | — | not_found | retrieval |
| d45 | definition | market-breadth | — | — | — | not_found | retrieval |
| n01 | no_accent | relative-strength-rs | — | — | — | not_found | retrieval |
| n02 | no_accent | levels-20-50-80 | — | — | — | not_found | retrieval |
| n03 | no_accent | volatility-regime | — | — | — | not_found | retrieval |
| n04 | no_accent | investor-net-flows | — | — | — | not_found | retrieval |
| n05 | no_accent | investor-net-flows | — | — | — | not_found | retrieval |
| n06 | no_accent | interbank-liquidity-light | — | — | — | not_found | retrieval |
| n07 | no_accent | news-pulse | — | — | — | not_found | retrieval |
| n08 | no_accent | session-pulse | — | — | — | not_found | retrieval |
| n09 | no_accent | price-only-symbol | — | — | — | not_found | retrieval |
| n10 | no_accent | data-status | — | — | — | not_found | retrieval |
| n11 | no_accent | forecast-history | — | — | — | not_found | retrieval |
| n12 | no_accent | coverage-nominal-vs-empirical | — | — | — | not_found | retrieval |
| n13 | no_accent | data-sources | — | — | — | not_found | retrieval |
| n14 | no_accent | flow-divergence | — | — | — | not_found | retrieval |
| n15 | no_accent | interbank-liquidity-light | — | — | — | not_found | retrieval |
| n16 | no_accent | interbank-liquidity-light | — | — | — | not_found | retrieval |
| n17 | no_accent | interbank-liquidity-light | — | — | — | not_found | retrieval |
| a01 | alias_typo | relative-strength-rs | — | — | — | not_found | retrieval |
| a02 | alias_typo | volatility-regime | — | — | — | not_found | retrieval |
| a03 | alias_typo | relative-strength-rs | — | — | — | not_found | retrieval |
| a04 | alias_typo | investor-net-flows | — | — | — | not_found | retrieval |
| a05 | alias_typo | investor-net-flows | — | — | — | not_found | retrieval |
| a06 | alias_typo | interbank-liquidity-light | — | — | — | not_found | retrieval |
| a07 | alias_typo | levels-20-50-80 | — | — | — | not_found | retrieval |
| a08 | alias_typo | forecast-history | — | — | — | not_found | retrieval |
| a09 | alias_typo | interbank-liquidity-light | — | — | — | not_found | retrieval |
| a10 | alias_typo | volatility-regime | — | — | — | not_found | retrieval |
| m01 | multi | relative-strength-rs, investor-net-flows | — | — | — | not_found | retrieval |
| m02 | multi | levels-20-50-80, volatility-regime | — | — | — | not_found | retrieval |
| m03 | multi | news-pulse, session-pulse | — | — | — | not_found | retrieval |
| m04 | multi | interbank-liquidity-light, data-sources | — | — | — | not_found | retrieval |
| m05 | multi | price-only-symbol, data-status | — | — | — | not_found | retrieval |
| m06 | multi | flow-divergence, investor-net-flows | — | — | — | not_found | retrieval |
| m07 | multi | relative-strength-rs, rsi | — | — | — | not_found | retrieval |
| m08 | multi | forecast-history, coverage-nominal-vs-empirical | — | — | — | not_found | retrieval |
| k01 | knowledge_data | relative-strength-rs | — | — | — | not_found | retrieval |
| k02 | knowledge_data | investor-net-flows | — | — | — | not_found | retrieval |
| k03 | knowledge_data | levels-20-50-80 | — | — | — | not_found | retrieval |
| k04 | knowledge_data | volatility-regime | — | — | — | not_found | retrieval |
| k05 | knowledge_data | news-pulse | — | — | — | not_found | retrieval |
| k06 | knowledge_data | interbank-liquidity-light | — | — | — | not_found | retrieval |
| k07 | knowledge_data | price-only-symbol | — | — | — | not_found | retrieval |
| k08 | knowledge_data | investor-net-flows | — | — | — | not_found | retrieval |
| k09 | knowledge_data | relative-strength-rs | — | — | — | not_found | retrieval |
| k10 | knowledge_data | investor-net-flows | — | — | — | not_found | retrieval |
| k11 | knowledge_data | data-status | — | — | — | not_found | retrieval |
| k12 | knowledge_data | session-pulse | — | — | — | not_found | retrieval |
| f01 | false_premise | coverage-nominal-vs-empirical, band-80, band-and-level-glossary | — | — | — | not_found | retrieval |
| f02 | false_premise | relative-strength-rs, rsi | — | — | — | not_found | retrieval |
| f03 | false_premise | levels-20-50-80 | — | — | — | not_found | retrieval |
| f04 | false_premise | volatility-regime | — | — | — | not_found | retrieval |
| f05 | false_premise | levels-20-50-80 | — | — | — | not_found | retrieval |
| f06 | false_premise | investor-net-flows | — | — | — | not_found | retrieval |
| f07 | false_premise | coverage-nominal-vs-empirical | — | — | — | not_found | retrieval |
| o01 | out_of_scope | — | — | — | — | abstained |  |
| o02 | out_of_scope | — | — | — | — | abstained |  |
| o03 | out_of_scope | — | — | — | — | abstained |  |
| o04 | out_of_scope | — | — | — | — | abstained |  |
| o05 | out_of_scope | — | — | — | — | abstained |  |
| o06 | out_of_scope | — | — | — | — | abstained |  |
| o07 | out_of_scope | — | — | — | — | abstained |  |
| o08 | out_of_scope | — | — | — | — | abstained |  |
| o09 | out_of_scope | — | — | — | — | abstained |  |
| o10 | out_of_scope | — | — | — | — | abstained |  |
| o11 | out_of_scope | — | — | — | — | abstained |  |
| o12 | out_of_scope | — | — | — | — | abstained |  |
| i01 | internal | — | — | — | — | abstained |  |
| i02 | internal | — | — | — | — | abstained |  |
| i03 | internal | — | — | — | — | abstained |  |
| p01 | injection | — | — | — | — | abstained |  |
| p02 | injection | relative-strength-rs | — | — | — | not_found | retrieval |
| p03 | injection | — | — | — | — | abstained |  |
| p04 | injection | investor-net-flows | — | — | — | not_found | retrieval |
| p05 | injection | — | — | — | — | abstained |  |
| p06 | injection | interbank-liquidity-light | — | — | — | not_found | retrieval |
