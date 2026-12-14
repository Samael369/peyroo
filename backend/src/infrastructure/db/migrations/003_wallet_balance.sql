-- Peyroo Mentorship Platform: Persistent User Wallet Balance

ALTER TABLE user_accounts
    ADD COLUMN IF NOT EXISTS wallet_balance INTEGER NOT NULL DEFAULT 0;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_user_wallet_non_negative'
    ) THEN
        ALTER TABLE user_accounts
            ADD CONSTRAINT chk_user_wallet_non_negative CHECK (wallet_balance >= 0);
    END IF;
END $$;
