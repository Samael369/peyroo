-- Peyroo Mentorship Platform: Initial PostgreSQL Relational Schema
-- Derived strictly from docs/design/DATABASE_DESIGN.md

CREATE EXTENSION IF NOT EXISTS btree_gist SCHEMA public;

CREATE TABLE IF NOT EXISTS user_accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(100) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    is_mentee_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    is_mentor_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    is_admin BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_user_status CHECK (status IN ('ACTIVE', 'SUSPENDED')),
    CONSTRAINT chk_email_format CHECK (email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$')
);

CREATE INDEX IF NOT EXISTS idx_users_email ON user_accounts (email);
CREATE INDEX IF NOT EXISTS idx_users_status ON user_accounts (status);

CREATE TABLE IF NOT EXISTS mentor_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL UNIQUE REFERENCES user_accounts(id) ON DELETE RESTRICT,
    headline VARCHAR(150) NOT NULL,
    biography TEXT NOT NULL,
    expertise_tags TEXT[] NOT NULL,
    base_session_rate INTEGER NOT NULL DEFAULT 0,
    currency VARCHAR(10) NOT NULL DEFAULT 'IRR',
    default_meeting_url VARCHAR(500) NOT NULL,
    average_rating NUMERIC(3, 2) NOT NULL DEFAULT 0.00,
    total_reviews_count INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_bio_length CHECK (LENGTH(biography) >= 20),
    CONSTRAINT chk_base_rate_non_negative CHECK (base_session_rate >= 0),
    CONSTRAINT chk_meeting_url_https CHECK (default_meeting_url ~* '^https://.*$'),
    CONSTRAINT chk_avg_rating_range CHECK (average_rating >= 0.00 AND average_rating <= 5.00)
);

CREATE INDEX IF NOT EXISTS idx_mentor_profiles_user_id ON mentor_profiles (user_id);
CREATE INDEX IF NOT EXISTS idx_mentor_profiles_tags ON mentor_profiles USING GIN (expertise_tags);

CREATE TABLE IF NOT EXISTS availability_slots (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    mentor_id UUID NOT NULL REFERENCES mentor_profiles(id) ON DELETE RESTRICT,
    start_time TIMESTAMPTZ NOT NULL,
    end_time TIMESTAMPTZ NOT NULL,
    duration_minutes INTEGER NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'OPEN',
    session_rate INTEGER NOT NULL,
    currency VARCHAR(10) NOT NULL DEFAULT 'IRR',
    meeting_url VARCHAR(500) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_slot_duration CHECK (duration_minutes IN (30, 45, 60)),
    CONSTRAINT chk_slot_time_order CHECK (end_time > start_time),
    CONSTRAINT chk_slot_status CHECK (status IN ('OPEN', 'HELD', 'BOOKED', 'CANCELLED')),
    CONSTRAINT chk_slot_rate_non_negative CHECK (session_rate >= 0),
    CONSTRAINT chk_slot_meeting_url_https CHECK (meeting_url ~* '^https://.*$'),
    CONSTRAINT no_overlapping_slots_per_mentor EXCLUDE USING gist (
        mentor_id WITH =,
        tstzrange(start_time, end_time) WITH &&
    ) WHERE (status != 'CANCELLED')
);

CREATE INDEX IF NOT EXISTS idx_slots_mentor_time ON availability_slots (mentor_id, start_time, end_time);
CREATE INDEX IF NOT EXISTS idx_slots_status_start ON availability_slots (status, start_time);

CREATE TABLE IF NOT EXISTS bookings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slot_id UUID NOT NULL REFERENCES availability_slots(id) ON DELETE RESTRICT,
    mentee_id UUID NOT NULL REFERENCES user_accounts(id) ON DELETE RESTRICT,
    status VARCHAR(30) NOT NULL DEFAULT 'INITIATED',
    expires_at TIMESTAMPTZ,
    confirmed_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_booking_status CHECK (
        status IN (
            'INITIATED',
            'PENDING_PAYMENT',
            'CONFIRMED',
            'PAYMENT_FAILED',
            'EXPIRED',
            'CANCELLED_REFUNDED',
            'CANCELLED_NO_REFUND',
            'CANCELLED_BY_MENTOR',
            'COMPLETED'
        )
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_active_booking_per_slot ON bookings (slot_id)
WHERE status IN ('INITIATED', 'PENDING_PAYMENT', 'CONFIRMED');

CREATE INDEX IF NOT EXISTS idx_bookings_mentee ON bookings (mentee_id);
CREATE INDEX IF NOT EXISTS idx_bookings_slot ON bookings (slot_id);
CREATE INDEX IF NOT EXISTS idx_bookings_status_expires ON bookings (status, expires_at);

CREATE TABLE IF NOT EXISTS session_agendas (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id UUID NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,
    topic_objective TEXT NOT NULL,
    specific_questions TEXT NOT NULL,
    portfolio_repo_url VARCHAR(500),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_topic_length CHECK (LENGTH(topic_objective) >= 10),
    CONSTRAINT chk_questions_length CHECK (LENGTH(specific_questions) >= 15)
);

CREATE INDEX IF NOT EXISTS idx_agendas_booking_id ON session_agendas (booking_id);

CREATE TABLE IF NOT EXISTS payment_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE RESTRICT,
    parent_transaction_id UUID REFERENCES payment_transactions(id) ON DELETE RESTRICT,
    external_tx_ref VARCHAR(100) UNIQUE,
    idempotency_key VARCHAR(100) UNIQUE,
    transaction_type VARCHAR(30) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    mentor_fee INTEGER NOT NULL,
    platform_commission INTEGER NOT NULL,
    total_amount INTEGER NOT NULL,
    currency VARCHAR(10) NOT NULL DEFAULT 'IRR',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_tx_type CHECK (transaction_type IN ('SESSION_PAYMENT', 'CANCELLATION_REFUND')),
    CONSTRAINT chk_tx_status CHECK (status IN ('PENDING', 'COMPLETED', 'FAILED', 'REFUNDED')),
    CONSTRAINT chk_tx_amounts CHECK (mentor_fee >= 0 AND platform_commission >= 0 AND total_amount = mentor_fee + platform_commission),
    CONSTRAINT chk_refund_parent CHECK (
        (transaction_type = 'CANCELLATION_REFUND' AND parent_transaction_id IS NOT NULL) OR
        (transaction_type = 'SESSION_PAYMENT')
    )
);

CREATE INDEX IF NOT EXISTS idx_transactions_booking_id ON payment_transactions (booking_id);
CREATE INDEX IF NOT EXISTS idx_transactions_parent ON payment_transactions (parent_transaction_id);
CREATE INDEX IF NOT EXISTS idx_transactions_status ON payment_transactions (status);
CREATE INDEX IF NOT EXISTS idx_transactions_external_ref ON payment_transactions (external_tx_ref);
CREATE INDEX IF NOT EXISTS idx_transactions_idempotency ON payment_transactions (idempotency_key);

CREATE TABLE IF NOT EXISTS reviews (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id UUID NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE RESTRICT,
    mentor_id UUID NOT NULL REFERENCES mentor_profiles(id) ON DELETE RESTRICT,
    mentee_id UUID NOT NULL REFERENCES user_accounts(id) ON DELETE RESTRICT,
    star_rating INTEGER NOT NULL,
    comment_text TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_star_rating CHECK (star_rating >= 1 AND star_rating <= 5),
    CONSTRAINT chk_comment_length CHECK (comment_text IS NULL OR LENGTH(comment_text) <= 1000)
);

CREATE INDEX IF NOT EXISTS idx_reviews_mentor_id ON reviews (mentor_id);
CREATE INDEX IF NOT EXISTS idx_reviews_booking_id ON reviews (booking_id);
