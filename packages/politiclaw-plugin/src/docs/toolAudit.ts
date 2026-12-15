export type ToolVisibilityTier = "core" | "advanced" | "internal";

export type ToolDocsAction =
  | "lead-in-guides"
  | "follow-up-or-advanced-docs"
  | "generated-reference-only";

export type ToolAuditEntry = {
  name: string;
  tier: ToolVisibilityTier;
  docsAction: ToolDocsAction;
  rationale: string;
};

export const TOOL_AUDIT_ENTRIES: readonly ToolAuditEntry[] = [
  {
    name: "politiclaw_configure",
    tier: "core",
    docsAction: "lead-in-guides",
    rationale:
      "Best first-run and reconfiguration entry point because it folds address setup, rep bootstrap, issue-setup handoff, monitoring cadence, and API key persistence into one user-facing flow.",
  },
  {
    name: "politiclaw_record_stance_signal",
    tier: "internal",
    docsAction: "generated-reference-only",
    rationale: "Low-level preference telemetry for flows and monitoring, not a normal direct user action.",
  },
  {
    name: "politiclaw_issue_stances",
    tier: "core",
    docsAction: "lead-in-guides",
    rationale:
      "Single tool for setting, listing, and deleting declared issue stances. Directly expresses user priorities and powers bill and rep alignment.",
  },
  {
    name: "politiclaw_get_my_reps",
    tier: "core",
    docsAction: "lead-in-guides",
    rationale: "Directly answers a common question and is foundational to later rep-scoring workflows.",
  },
  {
    name: "politiclaw_score_representative",
    tier: "core",
    docsAction: "lead-in-guides",
    rationale: "One of the clearest user-value tools: how a rep's federal roll-call votes (House and Senate) line up with declared issues.",
  },
  {
    name: "politiclaw_rep_report",
    tier: "advanced",
    docsAction: "follow-up-or-advanced-docs",
    rationale: "Batch version of rep scoring, useful for digests and power users more than casual queries.",
  },
  {
    name: "politiclaw_search_bills",
    tier: "core",
    docsAction: "lead-in-guides",
    rationale: "Natural first step for bill exploration and a good front door to legislative tracking.",
  },
  {
    name: "politiclaw_get_bill_details",
    tier: "advanced",
    docsAction: "follow-up-or-advanced-docs",
    rationale: "Detailed inspection tool that is valuable after a bill has already been identified.",
  },
  {
    name: "politiclaw_score_bill",
    tier: "core",
    docsAction: "lead-in-guides",
    rationale: "Turns raw bill lookup into a user-relevant answer by mapping it to declared issues.",
  },
  {
    name: "politiclaw_ingest_votes",
    tier: "internal",
    docsAction: "generated-reference-only",
    rationale: "Data-ingestion plumbing that supports rep scoring but is not a user-facing civic task.",
  },
  {
    name: "politiclaw_get_my_ballot",
    tier: "internal",
    docsAction: "generated-reference-only",
    rationale: "Raw ballot snapshot is useful as plumbing, but politiclaw_election_brief is the better public entry point.",
  },
  {
    name: "politiclaw_election_brief",
    tier: "core",
    docsAction: "lead-in-guides",
    rationale: "Best ballot front door because it bundles setup checks, contest framing, and rep context in one readable guide.",
  },
  {
    name: "politiclaw_check_upcoming_votes",
    tier: "advanced",
    docsAction: "follow-up-or-advanced-docs",
    rationale: "Great for engaged monitoring, but more procedural than the core user journeys.",
  },
  {
    name: "politiclaw_mutes",
    tier: "advanced",
    docsAction: "follow-up-or-advanced-docs",
    rationale: "Single tool for adding, removing, and listing monitoring mutes — useful tuning control once monitoring is already in use.",
  },
  {
    name: "politiclaw_research_finance",
    tier: "core",
    docsAction: "lead-in-guides",
    rationale: "Directly maps to common election questions: per-candidate FEC finance lookup or side-by-side challenger comparison for stored reps.",
  },
  {
    name: "politiclaw_draft_outreach",
    tier: "core",
    docsAction: "lead-in-guides",
    rationale: "Clear outcome-oriented action that follows naturally from bills, reps, and issue stances. Single tool covering both letter and call-script formats.",
  },
  {
    name: "politiclaw_doctor",
    tier: "core",
    docsAction: "lead-in-guides",
    rationale: "Best recovery entry point when anything about setup, data, or monitoring looks broken.",
  },
  {
    name: "politiclaw_create_reminder",
    tier: "advanced",
    docsAction: "follow-up-or-advanced-docs",
    rationale: "Proactive bookmark tool used alongside monitoring; helpful for power users tracking a specific vote or election.",
  },
  {
    name: "politiclaw_action_moments",
    tier: "advanced",
    docsAction: "follow-up-or-advanced-docs",
    rationale: "Single tool for listing open offer packages and dismissing them with per-offer feedback (useful / not_now / stop) so users can tune action suggestions without muting entire targets.",
  },
  {
    name: "politiclaw_review_auto_ratings",
    tier: "advanced",
    docsAction: "follow-up-or-advanced-docs",
    rationale: "Surfaces bills the LLM directional classifier flagged as borderline, mixed, or unclassifiable so users can apply judgment where the AI's confidence wasn't high enough to count automatically. Only relevant once auto_direction_mode is set on.",
  },
  {
    name: "politiclaw_resolve_auto_rating",
    tier: "advanced",
    docsAction: "follow-up-or-advanced-docs",
    rationale: "Companion to politiclaw_review_auto_ratings: promote (accept the AI call), override (record your own direction), or skip (record a pass; scoring ignores skip signals). Records signals with source='review' for audit attribution.",
  },
] as const;
