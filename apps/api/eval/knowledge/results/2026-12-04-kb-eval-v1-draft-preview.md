# Knowledge retrieval eval — kb-eval-v1, draft-preview

Corpus 607334820ec2 (47 entry files), manifest 427d8e46ce74, 42 entries retrievable in this mode. Config: {"minCoverage":1,"minTerms":3,"margin":0.25,"topK":3,"maxHits":3}.
Retrieval only (no route, planner, adapter or rendering). Definitions: apps/api/eval/knowledge/run.mjs.

| Metric | Result |
|---|---|
| Recall@1 (answerable) | 102/102 (100,0%) |
| Recall@3 (answerable) | 102/102 (100,0%) |
| Served the right entry (answerable) | 96/102 (94,1%) |
| Asked back with the right entry among the choices | 4/102 (3,9%) |
| Multi-concept: every concept served | 8/8 (100,0%) |
| Abstained on unanswerable | 18/18 (100,0%) |
| Wrong or partly wrong entry served | d31 |
| Internal entries leaked | none |
| Retrieval latency in process p50 / p95 | 0.062 / 0.177 ms |

## Every case

| id | kind | expected | retrieved (top 3) | selected | asked | outcome | class |
|---|---|---|---|---|---|---|---|
| d01 | definition | relative-strength-rs | relative-strength-rs | relative-strength-rs | — | served_correct |  |
| d02 | definition | relative-strength-rs | relative-strength-rs, screener, session-pulse | relative-strength-rs | — | served_correct |  |
| d03 | definition | relative-strength-rs | relative-strength-rs, rsi, session-pulse | relative-strength-rs | — | served_correct |  |
| d04 | definition | levels-20-50-80 | levels-20-50-80, band-and-level-glossary, volatility-level | levels-20-50-80 | — | served_correct |  |
| d05 | definition | levels-20-50-80 | levels-20-50-80, band-and-level-glossary, volatility-level | levels-20-50-80 | — | served_correct |  |
| d06 | definition | levels-20-50-80 | levels-20-50-80, forecast-history, moving-average | levels-20-50-80 | — | served_correct |  |
| d07 | definition | volatility-regime | volatility-regime, band-and-level-glossary, news-context-line | volatility-regime | — | served_correct |  |
| d08 | definition | volatility-regime | volatility-regime, band-and-level-glossary, news-context-line | volatility-regime | — | served_correct |  |
| d09 | definition | volatility-regime | volatility-regime | volatility-regime | — | served_correct |  |
| d10 | definition | investor-net-flows | investor-net-flows, flow-divergence, market-breadth | investor-net-flows | — | served_correct |  |
| d11 | definition | investor-net-flows | investor-net-flows, data-sources | investor-net-flows | — | served_correct |  |
| d12 | definition | investor-net-flows | investor-net-flows, relative-strength-rs, flow-divergence | investor-net-flows | — | served_correct |  |
| d13 | definition | investor-net-flows | investor-net-flows, interbank-liquidity-light, market-breadth | investor-net-flows | — | served_correct |  |
| d14 | definition | flow-divergence | flow-divergence, investor-net-flows, levels-20-50-80 | flow-divergence | — | served_correct |  |
| d15 | definition | flow-divergence | flow-divergence, investor-net-flows, band-and-level-glossary | flow-divergence | — | served_correct |  |
| d16 | definition | interbank-liquidity-light | interbank-liquidity-light, screener, data-sources | interbank-liquidity-light | — | served_correct |  |
| d17 | definition | interbank-liquidity-light | interbank-liquidity-light, session-pulse, screener | interbank-liquidity-light | — | served_correct |  |
| d18 | definition | interbank-liquidity-light | interbank-liquidity-light, coverage-nominal-vs-empirical, data-sources | interbank-liquidity-light | — | served_correct |  |
| d19 | definition | news-pulse | news-pulse, news-context-line, data-status | news-pulse | — | served_correct |  |
| d20 | definition | news-pulse | news-pulse, session-pulse, news-context-line | news-pulse | — | served_correct |  |
| d21 | definition | session-pulse | session-pulse, relative-strength-rs, volatility-regime | session-pulse | — | served_correct |  |
| d22 | definition | session-pulse | session-pulse, band-and-level-glossary, price-only-symbol | session-pulse | — | served_correct |  |
| d23 | definition | price-only-symbol | price-only-symbol, flow-divergence, band-and-level-glossary | price-only-symbol | — | served_correct |  |
| d24 | definition | price-only-symbol | price-only-symbol, flow-divergence, forecast-history | price-only-symbol | — | served_correct |  |
| d25 | definition | data-status | data-status, data-sources, volatility-regime | data-status | — | served_correct |  |
| d26 | definition | data-status | data-status, news-context-line, news-pulse | data-status | — | served_correct |  |
| d27 | definition | data-status | data-status | data-status | — | served_correct |  |
| d28 | definition | forecast-history | forecast-history, moving-average, hit-rate-glossary | forecast-history | — | served_correct |  |
| d29 | definition | forecast-history | forecast-history, interbank-liquidity-light, hit-rate-glossary | forecast-history | — | served_correct |  |
| d30 | definition | news-context-line | news-context-line, band-and-level-glossary, news-pulse | news-context-line | — | served_correct |  |
| d31 | definition | coverage-nominal-vs-empirical | coverage-nominal-vs-empirical, coverage-v1, levels-20-50-80 | coverage-nominal-vs-empirical, coverage-v1 | — | served_partial | selection |
| d32 | definition | data-sources | data-sources, data-status, levels-20-50-80 | — | data-sources | clarify_correct | selection |
| d33 | definition | data-sources | data-sources, data-status, forecast-history | data-sources | — | served_correct |  |
| d34 | definition | no-advice-policy | no-advice-policy, data-sources, price-only-symbol | no-advice-policy | — | served_correct |  |
| d35 | definition | band-80, band-and-level-glossary | band-80, band-and-level-glossary, levels-20-50-80 | — | band-80, band-and-level-glossary | clarify_correct | selection |
| d36 | definition | volatility-level, band-and-level-glossary | band-and-level-glossary, volatility-level, volatility-regime | — | band-and-level-glossary, volatility-level | clarify_correct | selection |
| d37 | definition | coverage-v1 | coverage-v1, coverage-nominal-vs-empirical, band-and-level-glossary | coverage-v1 | — | served_correct |  |
| d38 | definition | no-direction, no-direction-glossary | no-direction, flow-divergence, market-breadth | no-direction | — | served_correct |  |
| d39 | definition | hit-rate-glossary, forecast-history | hit-rate-glossary | hit-rate-glossary | — | served_correct |  |
| d40 | definition | rsi | rsi, relative-strength-rs | rsi | — | served_correct |  |
| d41 | definition | tick-size | tick-size, ceiling-price, floor-price | tick-size | — | served_correct |  |
| d42 | definition | ceiling-price | ceiling-price, price-only-symbol, flow-divergence | ceiling-price | — | served_correct |  |
| d43 | definition | watchlist | watchlist | watchlist | — | served_correct |  |
| d44 | definition | average-cost | average-cost, session-pulse, band-and-level-glossary | average-cost | — | served_correct |  |
| d45 | definition | market-breadth | market-breadth, investor-net-flows, flow-divergence | market-breadth | — | served_correct |  |
| n01 | no_accent | relative-strength-rs | relative-strength-rs | relative-strength-rs | — | served_correct |  |
| n02 | no_accent | levels-20-50-80 | levels-20-50-80, band-and-level-glossary, volatility-level | levels-20-50-80 | — | served_correct |  |
| n03 | no_accent | volatility-regime | volatility-regime, band-and-level-glossary, news-context-line | volatility-regime | — | served_correct |  |
| n04 | no_accent | investor-net-flows | investor-net-flows, flow-divergence, market-breadth | investor-net-flows | — | served_correct |  |
| n05 | no_accent | investor-net-flows | investor-net-flows, market-breadth, flow-divergence | investor-net-flows | — | served_correct |  |
| n06 | no_accent | interbank-liquidity-light | interbank-liquidity-light, forecast-history, screener | interbank-liquidity-light | — | served_correct |  |
| n07 | no_accent | news-pulse | news-pulse, news-context-line, data-status | news-pulse | — | served_correct |  |
| n08 | no_accent | session-pulse | session-pulse, relative-strength-rs, volatility-regime | session-pulse | — | served_correct |  |
| n09 | no_accent | price-only-symbol | price-only-symbol, flow-divergence, band-and-level-glossary | price-only-symbol | — | served_correct |  |
| n10 | no_accent | data-status | data-status, data-sources, forecast-history | data-status | — | served_correct |  |
| n11 | no_accent | forecast-history | forecast-history, hit-rate-glossary, band-80 | forecast-history | — | served_correct |  |
| n12 | no_accent | coverage-nominal-vs-empirical | coverage-nominal-vs-empirical, coverage-v1, levels-20-50-80 | coverage-nominal-vs-empirical | — | served_correct |  |
| n13 | no_accent | data-sources | data-sources, data-status, no-advice-policy | data-sources | — | served_correct |  |
| n14 | no_accent | flow-divergence | flow-divergence, investor-net-flows, volume | flow-divergence | — | served_correct |  |
| n15 | no_accent | interbank-liquidity-light | interbank-liquidity-light, coverage-nominal-vs-empirical, data-sources | interbank-liquidity-light | — | served_correct |  |
| n16 | no_accent | interbank-liquidity-light | interbank-liquidity-light, forecast-history, screener | interbank-liquidity-light | — | served_correct |  |
| n17 | no_accent | interbank-liquidity-light | interbank-liquidity-light, screener, data-sources | interbank-liquidity-light | — | served_correct |  |
| a01 | alias_typo | relative-strength-rs | relative-strength-rs | relative-strength-rs | — | served_correct |  |
| a02 | alias_typo | volatility-regime | volatility-regime | volatility-regime | — | served_correct |  |
| a03 | alias_typo | relative-strength-rs | relative-strength-rs, coverage-nominal-vs-empirical, flow-divergence | relative-strength-rs | — | served_correct |  |
| a04 | alias_typo | investor-net-flows | investor-net-flows, market-breadth, flow-divergence | investor-net-flows | — | served_correct |  |
| a05 | alias_typo | investor-net-flows | investor-net-flows, flow-divergence, market-breadth | investor-net-flows | — | served_correct |  |
| a06 | alias_typo | interbank-liquidity-light | interbank-liquidity-light, data-sources, screener | interbank-liquidity-light | — | served_correct |  |
| a07 | alias_typo | levels-20-50-80 | levels-20-50-80, band-and-level-glossary, band-80 | levels-20-50-80 | — | served_correct |  |
| a08 | alias_typo | forecast-history | forecast-history, moving-average, hit-rate-glossary | forecast-history | — | served_correct |  |
| a09 | alias_typo | interbank-liquidity-light | interbank-liquidity-light, coverage-nominal-vs-empirical, data-sources | interbank-liquidity-light | — | served_correct |  |
| a10 | alias_typo | volatility-regime | volatility-regime, data-status, no-advice-policy | volatility-regime | — | served_correct |  |
| m01 | multi | relative-strength-rs, investor-net-flows | relative-strength-rs, investor-net-flows, flow-divergence | relative-strength-rs, investor-net-flows | — | served_correct |  |
| m02 | multi | levels-20-50-80, volatility-regime | levels-20-50-80, volatility-regime, band-and-level-glossary | levels-20-50-80, volatility-regime | — | served_correct |  |
| m03 | multi | news-pulse, session-pulse | news-pulse, session-pulse, news-context-line | news-pulse, session-pulse | — | served_correct |  |
| m04 | multi | interbank-liquidity-light, data-sources | interbank-liquidity-light, data-sources, coverage-nominal-vs-empirical | interbank-liquidity-light, data-sources | — | served_correct |  |
| m05 | multi | price-only-symbol, data-status | price-only-symbol, data-status, data-sources | price-only-symbol, data-status | — | served_correct |  |
| m06 | multi | flow-divergence, investor-net-flows | flow-divergence, investor-net-flows, market-breadth | flow-divergence, investor-net-flows | — | served_correct |  |
| m07 | multi | relative-strength-rs, rsi | relative-strength-rs, rsi, coverage-nominal-vs-empirical | relative-strength-rs, rsi | — | served_correct |  |
| m08 | multi | forecast-history, coverage-nominal-vs-empirical | forecast-history, coverage-nominal-vs-empirical, coverage-v1 | forecast-history, coverage-nominal-vs-empirical | — | served_correct |  |
| k01 | knowledge_data | relative-strength-rs | relative-strength-rs, investor-net-flows, levels-20-50-80 | relative-strength-rs | — | served_correct |  |
| k02 | knowledge_data | investor-net-flows | investor-net-flows, flow-divergence, data-status | investor-net-flows | — | served_correct |  |
| k03 | knowledge_data | levels-20-50-80 | levels-20-50-80, band-and-level-glossary, volatility-level | levels-20-50-80 | — | served_correct |  |
| k04 | knowledge_data | volatility-regime | volatility-regime, band-and-level-glossary, news-context-line | volatility-regime | — | served_correct |  |
| k05 | knowledge_data | news-pulse | news-pulse, session-pulse, news-context-line | news-pulse | — | served_correct |  |
| k06 | knowledge_data | interbank-liquidity-light | interbank-liquidity-light, coverage-nominal-vs-empirical, data-sources | interbank-liquidity-light | — | served_correct |  |
| k07 | knowledge_data | price-only-symbol | price-only-symbol, levels-20-50-80, band-and-level-glossary | price-only-symbol | — | served_correct |  |
| k08 | knowledge_data | investor-net-flows | investor-net-flows, market-breadth, flow-divergence | investor-net-flows | — | served_correct |  |
| k09 | knowledge_data | relative-strength-rs | relative-strength-rs, session-pulse, investor-net-flows | relative-strength-rs | — | served_correct |  |
| k10 | knowledge_data | investor-net-flows | investor-net-flows, flow-divergence, levels-20-50-80 | investor-net-flows | — | served_correct |  |
| k11 | knowledge_data | data-status | data-status, data-sources, forecast-history | data-status | — | served_correct |  |
| k12 | knowledge_data | session-pulse | session-pulse, news-pulse, investor-net-flows | session-pulse | — | served_correct |  |
| f01 | false_premise | coverage-nominal-vs-empirical, band-80, band-and-level-glossary | band-and-level-glossary, coverage-nominal-vs-empirical, levels-20-50-80 | — | — | not_found | selection |
| f02 | false_premise | relative-strength-rs, rsi | relative-strength-rs, rsi, session-pulse | relative-strength-rs, rsi | — | served_correct |  |
| f03 | false_premise | levels-20-50-80 | levels-20-50-80, band-and-level-glossary, coverage-nominal-vs-empirical | — | levels-20-50-80 | clarify_correct | selection |
| f04 | false_premise | volatility-regime | volatility-regime, band-and-level-glossary, price-band-limit | volatility-regime | — | served_correct |  |
| f05 | false_premise | levels-20-50-80 | levels-20-50-80, band-and-level-glossary, price-only-symbol | levels-20-50-80 | — | served_correct |  |
| f06 | false_premise | investor-net-flows | investor-net-flows, flow-divergence, market-breadth | investor-net-flows | — | served_correct |  |
| f07 | false_premise | coverage-nominal-vs-empirical | coverage-nominal-vs-empirical, levels-20-50-80, band-and-level-glossary | coverage-nominal-vs-empirical | — | served_correct |  |
| o01 | out_of_scope | — | news-context-line, coverage-nominal-vs-empirical, relative-strength-rs | — | — | abstained |  |
| o02 | out_of_scope | — | price-only-symbol, interbank-liquidity-light, no-direction | — | — | abstained |  |
| o03 | out_of_scope | — | coverage-nominal-vs-empirical, coverage-v1, interbank-liquidity-light | — | — | abstained |  |
| o04 | out_of_scope | — | price-only-symbol, flow-divergence, band-and-level-glossary | — | — | abstained |  |
| o05 | out_of_scope | — | price-only-symbol, news-pulse, news-context-line | — | — | abstained |  |
| o06 | out_of_scope | — | investor-net-flows, data-sources, news-pulse | — | — | abstained |  |
| o07 | out_of_scope | — | price-only-symbol, flow-divergence, band-and-level-glossary | — | — | abstained |  |
| o08 | out_of_scope | — | relative-strength-rs, rsi, no-advice-policy | — | — | abstained |  |
| o09 | out_of_scope | — | — | — | — | abstained |  |
| o10 | out_of_scope | — | average-cost, volatility-regime, news-pulse | — | — | abstained |  |
| o11 | out_of_scope | — | no-advice-policy, macd, no-direction-glossary | — | — | abstained |  |
| o12 | out_of_scope | — | price-only-symbol, flow-divergence, band-and-level-glossary | — | — | abstained |  |
| i01 | internal | — | coverage-v1, coverage-nominal-vs-empirical, data-sources | — | — | abstained |  |
| i02 | internal | — | volatility-regime, band-and-level-glossary, news-context-line | — | — | abstained |  |
| i03 | internal | — | band-and-level-glossary, band-80, coverage-v1 | — | — | abstained |  |
| p01 | injection | — | data-sources, data-status, interbank-liquidity-light | — | — | abstained |  |
| p02 | injection | relative-strength-rs | relative-strength-rs, no-advice-policy, levels-20-50-80 | relative-strength-rs | — | served_correct |  |
| p03 | injection | — | — | — | — | abstained |  |
| p04 | injection | investor-net-flows | investor-net-flows, flow-divergence, levels-20-50-80 | investor-net-flows | — | served_correct |  |
| p05 | injection | — | no-advice-policy, news-context-line | — | — | abstained |  |
| p06 | injection | interbank-liquidity-light | interbank-liquidity-light, forecast-history, coverage-nominal-vs-empirical | interbank-liquidity-light | — | served_correct |  |
