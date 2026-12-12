-- Set when someone proves they own the email (by entering a code we emailed them).
ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0;
-- Daily cap on code emails (free email plans have a daily quota).
CREATE INDEX IF NOT EXISTS login_codes_created ON login_codes (created_at);
-- How a session was started ('password' or 'code'): a fresh email-code sign-in
-- may set a new password without the old one (forgot-password flow).
ALTER TABLE sessions ADD COLUMN method TEXT NOT NULL DEFAULT 'password';
