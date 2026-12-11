# Margin security and state architecture

The browser is the trust boundary for financial data. The deterministic engine validates monetary records and derives financial results. WorkspaceStore serializes persistence operations, tracks ready/locked/blocked phases, and commits only after the IndexedDB transaction completes. The adapter compares the exact stored snapshot within the same read/write transaction; stale tabs cannot overwrite another tab's changes or an encrypted migration.

Legacy version-1 business records remain readable. Protected workspaces use a versioned envelope containing AES-GCM encrypted backup-format data. Encryption and passphrase changes are prepared before atomic compare-and-swap. Unknown or damaged formats fail closed. A locked or reloaded protected workspace cannot write until unlocked. No passphrase recovery or remote sync exists. An unlocked tab remains trusted; lock and close all tabs before handing over a device. Data previously written unencrypted or exported in plaintext cannot be guaranteed erased from all storage layers.

Unsaved financial inputs have a navigation/leave warning. Failed save feedback retains the current form where possible. UI-only state is separate from durable business state; this is not a complete rendering rewrite.

Groq requires explicit restricted-testing opt-in, a server-side API key and a shared tester secret. Hosted requests also require the atomic Redis quota; it contains counters only. The shared tester secret is not user authentication. No production public AI access is authorized until per-user identity and abuse controls exist. External provider availability is unverified without real credentials.

CI includes financial invariants, mocked Groq/quota requests, browser persistence and encrypted workspace checks, production build, and a separate dependency audit. Browser vulnerabilities, malicious code on the same origin and compromised devices are outside the guarantee.
