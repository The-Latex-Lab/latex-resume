// SPDX-License-Identifier: AGPL-3.0-only
// The engine's optional BLAKE3 speed-up does not bundle for browsers.
// Disabling it makes the engine use its built-in fallback hash (documented by the engine).
throw new Error('BLAKE3 acceleration disabled in this build');
export function hash() {}
