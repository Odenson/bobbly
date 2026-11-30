# Test traceability

Which tests cover which requirements, and how. The testing lead keeps this current
at build time. A requirement with no test must say why.

Test names refer to cases in `test/test-rules.js` by sender and subject. "CI" means a workflow in `.github/workflows/`.

| Requirement | Covered by | How |
|---|---|---|
| REQ-001 | none (gap) | Code review only. No Gmail stub yet. |
| REQ-002, 003, 004 | none (gap) | Need a Gmail stub for `sort_`, `undo_`, `preview_`. |
| REQ-005 | none (gap) | `doGet` not yet exercised. |
| REQ-006, 007 | none (gap) | Electron main process not tested. |
| REQ-008 | none | Checked by review; secret is a placeholder in `Code.gs`. |
| REQ-010 | `Boss sbs.com.au` starred | `classify` returns keep. |
| REQ-011 | `Bob … replied` | `classify` returns keep. |
| REQ-012 | iiNet invoice, AGL bill, CBA, Google security, Dan Murphys code, PayPal, CEX, NT gov, Whittlesea council, Friend | `classify` returns keep. |
| REQ-013 | AGL promo, AGL overdue | junk, keep. |
| REQ-014 | Booking message, Genius deals, unclear | keep, junk, review. |
| REQ-015 | Medibank rewards promo, T&Cs update, unclear with promo tab | junk, keep, review. |
| REQ-016 | Amazon shipped, Amazon deals, Amazon Music | orders, junk, junk. |
| REQ-017 | Temu orders, AusPost | orders. |
| REQ-018 | SSAA, Medium, Google Alerts, World Vision stories and account | subs, review. |
| REQ-019 | Temu, Woolworths, Uber, LinkedIn, SBS, Dan's News, PayPal news, Gemini | junk. |
| REQ-020 | unknown shop with promo; Medibank with promo | junk, review. |
| REQ-021 | News bulk; Bob personal; Calendar agenda | review, keep, review. |
| REQ-022 | all `t()` cases print the rule | Output shows rule; not asserted. |
| REQ-023 | none (gap) | `scan_` not tested. |
| REQ-030 to 039 | none (gap) | UI is checked by hand. |
| REQ-050 | none (gap) | Works only in the installed app. |
| REQ-051 | CI `release.yml` | `build` needs `test-rules`. |
| REQ-052 | CI `test.yml` | Runs `node test/test-rules.js`. |

Gaps are known and accepted until a ticket closes them.
