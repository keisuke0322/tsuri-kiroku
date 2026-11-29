DELETE FROM oauth_transactions WHERE state_hash=? AND expires_at>? RETURNING verifier,nonce
