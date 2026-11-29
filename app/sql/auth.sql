-- name: consume-oauth-transaction
DELETE FROM oauth_transactions WHERE state_hash=? AND expires_at>? RETURNING verifier,nonce

-- name: create-oauth-transaction
INSERT INTO oauth_transactions (state_hash,verifier,nonce,expires_at) VALUES (?,?,?,?)

-- name: create-session
INSERT INTO auth_sessions(token_hash,user_id,expires_at) VALUES (?,?,?)

-- name: delete-expired-oauth-transactions
DELETE FROM oauth_transactions WHERE expires_at<=?

-- name: delete-expired-or-replaced-sessions
DELETE FROM auth_sessions WHERE expires_at<=? OR token_hash=?

-- name: delete-session
DELETE FROM auth_sessions WHERE token_hash=?

-- name: find-session-user
SELECT s.user_id AS userId, p.display_name AS fullName
FROM auth_sessions AS s
JOIN profiles AS p ON p.user_id = s.user_id
WHERE s.token_hash = ? AND s.expires_at > ?
