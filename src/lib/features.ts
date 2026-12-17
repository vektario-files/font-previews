/**
 * Feature switches.
 *
 * The designer community is built and stays in the code, but it must not be
 * reachable by anyone until it is launched (owner's call, 2026-12-17: keep it
 * in the code, let nobody reach it, open it later). Everything community-facing
 * reads this one flag:
 *   - the route guards in `routes/community.tsx` and `routes/activity.tsx`
 *   - the community link on the activity page
 *
 * To launch it: set this to `true` and deploy. Nothing else changes.
 */
export const COMMUNITY_ENABLED = false;
