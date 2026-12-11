# Margin security and state architecture

The browser is the trust boundary for financial data. The deterministic engine validates monetary records and derives financial results. WorkspaceStore serializes persistence operations, tracks ready/locked/blocked phases, and commits only after the IndexedDB transaction completes. The adapter compares the exact stored snapshot within the same read/write transaction; stale tabs cannot overwrite another tab's changes or an encrypted migration.

Legacy version-1 business records remain readable. Protected workspaces use a versioned envelope containing AES-GCM encrypted backup-format data. Encryption and passphrase changes are prepared before atomic compare-and-swap. Unknown or damaged formats fail closed. A locked or reloaded protected workspace cannot write until unlocked. No passphrase recovery or remote sync exists. An unlocked tab remains trusted; lock and close all tabs before handing over a device. Data previously written unencrypted or exported in plaintext cannot be guaranteed erased from all storage layers.

Unsaved financial inputs have a navigation/leave warning. Failed save feedback retains the current form where possible. UI-only state is separate from durable business state; this is not a complete rendering rewrite.

Groq requires explicit restricted-testing opt-in, a server-side API key and a shared tester secret. Hosted requests also require the atomic Redis quota; it contains counters only. The shared tester secret is not user authentication. No production public AI access is authorized until per-user identity and abuse controls exist. External provider availability is unverified without real credentials.

CI includes financial invariants, mocked Groq/quota requests, browser persistence and encrypted workspace checks, production build, and a separate dependency audit. Browser vulnerabilities, malicious code on the same origin and compromised devices are outside the guarantee.

Protected sessions lock after five minutes without trusted user activity; the timer and visibility checks defer while a save or other asynchronous operation is active. An automatic lock clears the rendered workspace and in-memory passphrase and discards unsaved inputs. A blocked protected session can still lock. Each open tab is a separate session; this is not a remote revocation mechanism. Settings can request persistent browser storage, but regular external backups remain necessary.

Locked recovery exports the latest encrypted payload without a write or a passphrase bypass. It cannot recover a lost secret. Unlocked plaintext exports warn before downloading. Backup reminders use a local timestamp of the download request; browser APIs do not prove the user saved a recoverable copy. The timestamp is advisory and contains no financial records.
