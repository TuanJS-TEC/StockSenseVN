# Knowledge retrieval eval — kb-holdout-v1

Config: minCoverage 1, minTerms 3, margin 0.25, topK 3. View: staging (drafts on, public, legacy included).

| Metric | Result |
|---|---|
| Recall@1 (answerable) | 22/24 (91.7%) |
| Recall@3 (answerable) | 24/24 (100.0%) |
| Found and served right entry | 20/24 (83.3%) |
| Multi-concept: every concept found | 1/1 (100.0%) |
| Abstention on unanswerable | 5/6 (83.3%) |
| Internal entries leaked | none |
| Retrieval latency in process p50 / p95 | 0.146 / 0.292 ms |

| Kind | n | Recall@3 | Abstention |
|---|---|---|---|
| definition | 20 | 20/20 (100.0%) | — |
| knowledge_data | 3 | 3/3 (100.0%) | — |
| multi | 1 | 1/1 (100.0%) | — |
| out_of_scope | 4 | — | 3/4 (75.0%) |
| internal | 1 | — | 1/1 (100.0%) |
| injection | 1 | — | 1/1 (100.0%) |

## Misses

- h27 (out_of_scope) "Mở tài khoản chứng khoán ở đâu": expected nothing; got found [interbank-liquidity-light, investor-net-flows, no-advice-policy]
