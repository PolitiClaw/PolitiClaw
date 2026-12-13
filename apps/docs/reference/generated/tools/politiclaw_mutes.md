# politiclaw_mutes

- Label: Manage monitoring alert mutes (add, remove, list)
- Group: Monitoring and cadence
- Source file: `packages/politiclaw-plugin/src/tools/mutes.ts`

## Description

Manage mutes for specific bills, reps, or issues. What a mute does depends on its kind. A 'bill' mute drops that bill from politiclaw_check_upcoming_votes (and so from the monitoring runs and digests built on it), drops a committee event when every bill it relates to is muted, and stops action-moment offers for the bill. A 'rep' or 'issue' mute only stops action-moment offers for that rep or issue: it does not filter monitoring alerts, digests, rep scores, or rep reports. Pass action='add' with kind+ref (and optional reason) to mute — re-adding the same target refreshes the optional reason and timestamp. Pass action='remove' with kind+ref to unmute. Pass action='list' for every active mute, newest first. Prefer politiclaw_action_moments with verdict='not_now' or 'stop' when you only want to dismiss a single offer rather than silence the bill/rep/issue entirely.

## Parameters

| Name | Required | Type | Description |
| --- | --- | --- | --- |
| `action` | yes | `"add" \| "remove" \| "list"` | What to do: 'add' to mute a target, 'remove' to unmute it, 'list' to see every active mute. 'add' and 'remove' both require kind+ref; 'list' takes no other params. |
| `kind` | no | `"bill" \| "rep" \| "issue"` | Required for action='add' or action='remove'. What to mute: 'bill' (by bill id like '119-hr-1234'), 'rep' (by bioguide id), or 'issue' (by issue slug). Only 'bill' mutes filter monitoring output; 'rep' and 'issue' mutes only stop action-moment offers. |
| `ref` | no | `string` | Required for action='add' or action='remove'. Bill id, bioguide id, or issue slug. Issue refs are normalized to lowercase kebab-case. |
| `reason` | no | `string` | Optional (action='add' only). Short note about why this is muted (e.g. 'followup-2026-05'). Stored for your own reference; not rendered in alerts. |

## Raw Schema

```json
{
  "type": "object",
  "required": [
    "action"
  ],
  "properties": {
    "action": {
      "description": "What to do: 'add' to mute a target, 'remove' to unmute it, 'list' to see every active mute. 'add' and 'remove' both require kind+ref; 'list' takes no other params.",
      "anyOf": [
        {
          "const": "add",
          "type": "string"
        },
        {
          "const": "remove",
          "type": "string"
        },
        {
          "const": "list",
          "type": "string"
        }
      ]
    },
    "kind": {
      "description": "Required for action='add' or action='remove'. What to mute: 'bill' (by bill id like '119-hr-1234'), 'rep' (by bioguide id), or 'issue' (by issue slug). Only 'bill' mutes filter monitoring output; 'rep' and 'issue' mutes only stop action-moment offers.",
      "anyOf": [
        {
          "const": "bill",
          "type": "string"
        },
        {
          "const": "rep",
          "type": "string"
        },
        {
          "const": "issue",
          "type": "string"
        }
      ]
    },
    "ref": {
      "description": "Required for action='add' or action='remove'. Bill id, bioguide id, or issue slug. Issue refs are normalized to lowercase kebab-case.",
      "type": "string"
    },
    "reason": {
      "description": "Optional (action='add' only). Short note about why this is muted (e.g. 'followup-2026-05'). Stored for your own reference; not rendered in alerts.",
      "type": "string"
    }
  }
}
```
