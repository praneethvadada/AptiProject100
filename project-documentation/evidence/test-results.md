# Test results, 29 November 2026

Throwaway copy, Node 24.14, ./scripts/test-all.sh then the failed suites rerun. Console type check passed after a clean install.

| Suite | Checks passed |
|---|---|
| quizpractice unit | 60 |
| quizpractice e2e | 146 |
| analyticsprogress unit (files named; npm test fails on Node 24) | 64 |
| analyticsprogress e2e | 118 |
| content unit | 72 |
| content e2e | 95 |
| assessment unit | 114 |
| assessment e2e | 208 |
| author-editing unit | 59 |
| author-editing e2e | 61 |
| live-classroom unit | 8 |
| live-classroom e2e | 44 |
| auth e2e (after clean install in the copy) | 90 |
| gateway e2e | 27 |
| shared package | 58 |
| console unit | 8 |
| **Total** | **1232** |

First run: 13 suites passed, 3 failed. auth e2e and console types failed because the copy omitted `dist` folders inside node_modules (audit tooling error). analytics unit fails because `node --test test/` does not accept a folder on Node 24; the same 64 tests pass on Node 20 with that command.
