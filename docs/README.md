# Sentra Fleet documentation

Word documents are generated from `docs/src/*.js` so they stay in step with the code.

```bash
cd docs/src && npm install && npm run build      # -> docs/word/*.docx
```

Open a document in Word and accept "update fields" to fill the table of contents.

| # | Document | File |
|---|---|---|
| 1 | Product Requirements | `word/SF-DOC-01 Product Requirements.docx` |
| 2 | System Architecture | `word/SF-DOC-02 System Architecture.docx` |
| 3 | Interface Control (protocol v1 + dashboard API) | `word/SF-DOC-03 Interface Control.docx` |
| 6 | Pin Map and Power Budget | `word/SF-DOC-06 Pin Map and Power Budget.docx` |
| 10 | Firmware Architecture | `word/SF-DOC-10 Firmware Architecture.docx` |
| 12 | LED and Button Behaviour | `word/SF-DOC-12 LED and Button Behaviour.docx` |
| 19 | Threat Model and Security Design | `word/SF-DOC-19 Threat Model and Security Design.docx` |
| 22 | Test Plan | `word/SF-DOC-22 Test Plan.docx` |

## User leaflets (narrow DL paper, 99 x 210 mm)

| Leaflet | File |
|---|---|
| User Guide (drivers, fleet staff) | `word/SF-QG-01 User Guide.docx` |
| Troubleshooting (light codes, problems, fixes) | `word/SF-QG-02 Troubleshooting.docx` |

Print double-sided ("flip on long edge") on DL paper, or 3 per A4 sheet and cut.

Planned next: 4 Decision log, 5 Hardware design spec, 7 BOM, 8 PCB layout rules, 9 Enclosure and harness,
11 Settings reference, 13 OTA procedure, 14 API reference, 15 Database and retention, 16 Deployment runbook,
17 Roles matrix, 18 Monitoring and backup, 20 Privacy, 21 Compliance, 23 FMEA, 24 Acceptance checklist,
25 Assembly and provisioning, 26 Installation manual, 27 User manual, 28 Administrator manual,
29 Technical/service manual, 30 Quick start + FAQ.
