# Changelog

All notable changes to the `@politiclaw/politiclaw` plugin are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Fixed
- `politiclaw_search_bills`, `politiclaw_ingest_votes`, and `politiclaw_check_upcoming_votes` now default to the Congress in session on the day they run. The default was fixed at the 119th, so once the 120th began on January 3, 2027, a call without a `congress` argument would have kept asking for the previous Congress. Passing `congress` still overrides the default.
- `/politiclaw-doctor` now reads cron job state from the gateway, as the `politiclaw_doctor` tool does. The "Monitoring cron jobs" check used to report `warn` on every run, so the command could never report better than WARN overall.
- Dashboard: saving a monitoring mode now reconciles the cron jobs to it (installs or re-enables the jobs the mode includes, pauses the rest), the same step `politiclaw_configure` runs. Before, the new mode was saved but the jobs kept running on the old one. If the jobs cannot be updated, the mode is still saved and the dashboard shows the error, with a count of the jobs that were updated before it. The mode field has a hint that saving a mode turns paused jobs back on, and it resets to "(unchanged)" after a save so a later edit does not re-apply the mode.
- Dashboard: "Resume all" re-enables only the jobs the saved monitoring mode includes. It used to re-enable every installed job, including ones the mode keeps paused.
- Rep-score coverage hint no longer says `politiclaw_check_upcoming_votes` creates bill-alignment rows. Only `politiclaw_score_bill` saves them.
- `politiclaw_create_reminder` description and the outreach skill no longer say monitoring jobs surface reminders within 48 hours. Reminders are saved and nothing reads them back.
- `politiclaw_mutes` description and the monitoring skill now say that only `bill` mutes filter monitoring output; `rep` and `issue` mutes only stop action-moment offers.
- Cron job descriptions for the 6-hour and 12-hour watches now match their prompts: a quiet run posts a one-line note, not nothing. Existing jobs pick up the new description the next time monitoring is reconciled.
- The weekly summary is no longer labelled a "Sunday" digest in the dashboard, `politiclaw_configure`, or the onboarding skill. It runs every 7 days from when monitoring was set up.
- Quiet watch is no longer described as "silent" in `politiclaw_configure`, the monitoring contract, the dashboard, or the monitoring skill. Its checks post a one-line note when nothing changed.
- Monitoring contract caveat for a missing Google Civic key: the election date itself comes from Google Civic, so without the key the daily election check only reports the missing key.
- `politiclaw_resolve_auto_rating` no longer says `skip` excludes a bill from rep scoring. Scoring ignores skip signals; `skip` only records that you passed on the bill.
- `docs:check` manifest error no longer cites an `AGENTS.md` file that is not in the repository.

### Added
- `CHANGELOG.md` and `SECURITY.md` at the repository root.
- `packages/politiclaw-plugin/CLAWSCAN_NOTE.md` — source-of-truth disclosure note for ClawHub publishes.

### Fixed
- Plugin activation on OpenClaw 2026.9.6 and later. `callGatewayTool` moved from `openclaw/plugin-sdk/agent-harness` to `openclaw/plugin-sdk/agent-harness-runtime`; a static import of the old name aborted install with `does not provide an export named 'callGatewayTool'`. Hosts that still export it from the original module keep working.

### Changed
- `peerDependencies.openclaw` raised from `>=2026.4.15` to `>=2026.4.21` to match the declared `openclaw.compat.pluginApi`.

## [0.0.15] — 2026-05-09

### Added
- Auto-rated bill direction: LLM-derived alignment ratings of bills against declared stances, with the AI involvement disclosed inline on every output.
- `politiclaw_review_auto_ratings` and `politiclaw_resolve_auto_rating` tools so users can audit and override LLM-derived ratings.
- `legislation_review_model` preference and host-LLM adapter for the rating pipeline.
- Per-stance scoping for `stance_signals` so promotion does not leak across issues.

### Changed
- Rep alignment scoring honors the new `auto_direction_mode` preference.
- Bill direction results cached by stance snapshot and amendment date.

## [0.0.14] — 2026-05-02

### Added
- `CONTRIBUTING.md` documenting the auto-generated docs workflow and contributor guardrails.

### Changed
- Widened Senate vote ingest lookback to reduce missed votes near the buffer edge.
- Dropped the dead issue-only stance-signal code path.

## [0.0.13] — 2026-05-01

### Fixed
- Suppressed contradictory no-signal hint in rep-score diagnostics.
- Clarified rep-scoring prerequisite messaging.

### Changed
- Trimmed rep-score coverage diagnostics for readability.
- Realigned prose docs with current plugin reality.

## [0.0.12] — 2026-04-30

### Added
- Skill overrides surfaced via `/politiclaw-doctor`, with prose docs for the override workflow.
- Resumable setup after gateway restarts.

### Changed
- Polished the onboarding quiz prompts.
- Closed a cron-reconcile gap during onboarding.

## [0.0.4 – 0.0.11]

Internal version bumps during the npm-release automation work and the LoC-aligned issue-taxonomy refactor. See the git history for granular changes; these versions were not tagged for public release.

## [0.0.3] — 2026-04-23

### Changed
- Iterations on the initial plugin scaffolding and tool registration.

## [0.0.2] — 2026-04-23

### Changed
- Patch on top of the initial publish.

## [0.0.1] — 2026-04-21

### Added
- Initial public release of `@politiclaw/politiclaw`: local-first OpenClaw plugin for federal legislation tracking, representative alignment scoring, ballot mapping, and stance-based outreach drafting.

[Unreleased]: https://github.com/PolitiClaw/PolitiClaw/compare/v0.0.15...HEAD
[0.0.15]: https://github.com/PolitiClaw/PolitiClaw/compare/v0.0.14...v0.0.15
[0.0.14]: https://github.com/PolitiClaw/PolitiClaw/compare/v0.0.13...v0.0.14
[0.0.13]: https://github.com/PolitiClaw/PolitiClaw/compare/v0.0.12...v0.0.13
[0.0.12]: https://github.com/PolitiClaw/PolitiClaw/compare/v0.0.3...v0.0.12
[0.0.3]: https://github.com/PolitiClaw/PolitiClaw/compare/v0.0.2...v0.0.3
[0.0.2]: https://github.com/PolitiClaw/PolitiClaw/compare/v0.0.1...v0.0.2
[0.0.1]: https://github.com/PolitiClaw/PolitiClaw/releases/tag/v0.0.1
