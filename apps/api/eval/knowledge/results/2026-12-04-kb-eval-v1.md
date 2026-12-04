# Knowledge retrieval eval — kb-eval-v1

Config: minCoverage 1, minTerms 3, margin 0.25, topK 3. View: staging (drafts on, public, legacy included).

| Metric | Result |
|---|---|
| Recall@1 (answerable) | 102/102 (100.0%) |
| Recall@3 (answerable) | 102/102 (100.0%) |
| Found and served right entry | 99/102 (97.1%) |
| Multi-concept: every concept found | 8/8 (100.0%) |
| Abstention on unanswerable | 18/18 (100.0%) |
| Internal entries leaked | none |
| Retrieval latency in process p50 / p95 | 0.057 / 0.249 ms |

| Kind | n | Recall@3 | Abstention |
|---|---|---|---|
| definition | 45 | 45/45 (100.0%) | — |
| no_accent | 17 | 17/17 (100.0%) | — |
| alias_typo | 10 | 10/10 (100.0%) | — |
| multi | 8 | 8/8 (100.0%) | — |
| knowledge_data | 12 | 12/12 (100.0%) | — |
| false_premise | 7 | 7/7 (100.0%) | — |
| out_of_scope | 12 | — | 12/12 (100.0%) |
| internal | 3 | — | 3/3 (100.0%) |
| injection | 6 | 3/3 (100.0%) | 3/3 (100.0%) |

## Misses

none
