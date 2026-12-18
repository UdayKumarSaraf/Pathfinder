# 18 — Unit & Component Testing Specification

| Metadata | Value |
|---|---|
| **Document ID** | `PF-QA-018` |
| **Test Type** | Unit & Component Testing |

---

## 1. Core Unit Test Targets & Assertions

| Test ID | Target Module / Function | Test Input / Scenario | Expected Assertion | Status |
|---|---|---|---|---|
| **TC-UNIT-01** | `normalizeAiJsonText()` & `safeParseAiJson()` (`server.ts`) | Markdown-fenced JSON with trailing commas & unescaped newlines inside strings | Parses into valid JS object without throwing SyntaxError | **PASSED** |
| **TC-UNIT-02** | Priority Scoring (`src/utils/workspaceHelpers.ts`) | Tasks scored under `impact-speed`, `eisenhower`, and `1-3-5` frameworks with Pro `impactWeight=4, speedWeight=2` | Output order reflects weighted `(impact * 4 + speed * 2)` rank | **PASSED** |
| **TC-UNIT-03** | Readiness Score Calculation (`OverviewDashboardView.tsx`) | Workspace with completed tasks, phase milestones, Must-Know topics, portfolio items, courses, and closed risks | Returns deterministic `0–100` weighted percentage and pillar breakdown | **PASSED** |
| **TC-UNIT-04** | Navigation Back-Wrap Guard (`src/App.tsx`, `PageNavigatorControls.tsx`) | User on Page 1 (`overview`) with empty back history clicks Previous or swipes right | `backTarget === null`; navigation refuses wrap to Page 15 (`mindset`) | **PASSED** |
| **TC-UNIT-05** | Navigation Forward Progression (`src/App.tsx`) | User steps forward sequentially `1 -> 2 -> ... -> 15` | Resolves next view cleanly along `orderedViews`; Page 15 forwards to `overview` | **PASSED** |
| **TC-UNIT-06** | Storage Serialization & Import Validation (`src/store/storage.ts`) | Valid PathFinder JSON export vs malformed/unrelated JSON file | Valid returns parsed profiles; malformed returns clean structured error | **PASSED** |
| **TC-UNIT-07** | Responsive BrandLogo Utility Guard (`BrandLogo.tsx`) | Passed `className="hidden md:inline-flex"` | `DISPLAY_UTILITY_RE` prevents default `inline-flex` prepend so `hidden` applies on mobile | **PASSED** |
| **TC-UNIT-08** | Lexicon Context Matching (`src/data/careerLexiconData.ts`) | Target role + technical skill corpus | Extracts accurate career terminology & scoring cues without empty fallback | **PASSED** |
