import rules from "@/constants/communityRules.json";

/**
 * The community rules members agree to before posting in chat (Google Play's user-generated content
 * policy). The text and version come from privacy-site/build.py; the backend checks the same version
 * (CommunityRulesService.CURRENT_VERSION), so raise both together.
 */
export const COMMUNITY_RULES_VERSION: number = rules.version;

/** The chat error code (send error queue, photo upload refusal) that means "agree to the rules first". */
export const RULES_REQUIRED_CODE = "COMMUNITY_RULES_REQUIRED";

/** GET/POST /api/users/me/community-rules. */
export interface CommunityRulesStatus {
  acceptedVersion: number | null;
  currentVersion: number;
  accepted: boolean;
}

/** Whether a member who agreed to `version` (null/undefined: never) may post under this app's rules. */
export function hasAcceptedRules(version: number | null | undefined): boolean {
  return typeof version === "number" && version >= COMMUNITY_RULES_VERSION;
}
