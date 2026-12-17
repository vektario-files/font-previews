<!-- LOVABLE:BEGIN -->

> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

<!-- LOVABLE:END -->

- Keep account identity and access state centralized in `AuthProvider` and the existing managed auth client; do not create a parallel profile or auth subsystem, because all current tools share this session.
- Resolve administrative UI access through AuthProvider and the database role helper; administrative server functions and transactional database functions independently verify authorization, so hidden controls are never the security boundary.
- Keep administrative mutations, audit records and selected notification destinations in one retry-deduplicated database transaction, so failed operations cannot partially notify users.
- Keep auth dialog open/close on a cheap paint path: no `scale` in the shared dialog keyframes, and nothing inside the panel may animate or transition longer than the panel's own exit, because Radix keeps the dialog mounted until the longest animation ends and that read as a freeze.
- Keep Vector AI threads database-backed and route-addressable at `/vector-ai/$chatId`; `/vector-ai` must remain a clean new-chat start screen.
- Keep Vector AI browser streaming as newline-delimited typed events so partial text and terminal errors share one ordered, abortable response.
- Keep Vector AI's composer inside its fixed chat shell and size that shell against the visual viewport, because mobile keyboards may resize the visual viewport without resizing the layout viewport.

- Vector AI messages in state must always belong to the chat id they were loaded for; switching chats clears and refetches by id, because reusing in-memory messages showed the wrong chat.
- Vector AI's server route must forward provider failures captured in streamText onError as a terminal error event, because textStream otherwise ends silently and looks like an empty reply.
- Vector AI calls Gemini server-side only (GEMINI_API_KEY secret, model overridable via GEMINI_MODEL), because the key must never reach the browser.
- Keep Vector AI assistant output as ordered typed response parts persisted beside plain-text content, because prompts need semantic streaming UI while legacy history remains readable.
- Keep both calculator modes on the shared pricing formula; only their analysis inputs and result presentation differ, so rates and multipliers cannot drift.
- Place signed-in administration under the managed `_authenticated` layout and authorize every admin RPC independently; the public `/auth` page opens the existing account dialog, not a separate login system.
- Load published designer resources through the shared public catalog query and keep attachment access in existing private storage policies; approval must expose the same resource without copying its files.

- Keep dashboard typography and entry motion scoped to administration, and retain authorization checks while preloading menu links for responsive navigation.
- Bind resource likes and saves to the managed auth user ID in visitor_id; expose published resource totals only through resource_interaction_counts so public counts never reveal individual interaction records. Legacy device IDs remain unclaimed historical data because browser storage cannot prove ownership.
- Community posts, interactions, follows, profiles and their images are readable only by signed-in users; the public library signs previews and owner avatars server-side for published resources only, because private storage must not grant anonymous reads.
