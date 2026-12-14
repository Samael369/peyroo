-- Peyroo Mentorship Platform: Mentor Applications & Admin Vetting Workflow

CREATE TABLE IF NOT EXISTS mentor_applications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL UNIQUE REFERENCES user_accounts(id) ON DELETE RESTRICT,
    tracking_code VARCHAR(32) NOT NULL UNIQUE,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    full_name VARCHAR(100) NOT NULL,
    email VARCHAR(255) NOT NULL,
    phone VARCHAR(30) NOT NULL DEFAULT '',
    province VARCHAR(80) NOT NULL DEFAULT '',
    city VARCHAR(100) NOT NULL DEFAULT '',
    motivations TEXT[] NOT NULL DEFAULT '{}',
    headline VARCHAR(150) NOT NULL,
    experience_years VARCHAR(20) NOT NULL DEFAULT '',
    company_select VARCHAR(80) NOT NULL DEFAULT '',
    company_detail VARCHAR(150) NOT NULL DEFAULT '',
    linkedin_url VARCHAR(500) NOT NULL DEFAULT '',
    github_url VARCHAR(500) NOT NULL DEFAULT '',
    blog_url VARCHAR(500) NOT NULL DEFAULT '',
    biography TEXT NOT NULL,
    expertise_tags TEXT[] NOT NULL,
    custom_topic VARCHAR(200) NOT NULL DEFAULT '',
    default_duration_minutes INTEGER NOT NULL DEFAULT 45,
    base_session_rate INTEGER NOT NULL DEFAULT 0,
    currency VARCHAR(10) NOT NULL DEFAULT 'IRR',
    default_meeting_url VARCHAR(500) NOT NULL,
    weekly_sessions INTEGER NOT NULL DEFAULT 3,
    offer_sprint BOOLEAN NOT NULL DEFAULT TRUE,
    admin_notes TEXT,
    reviewed_by UUID REFERENCES user_accounts(id),
    reviewed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_mentor_app_status CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
    CONSTRAINT chk_mentor_app_bio_length CHECK (LENGTH(biography) >= 20),
    CONSTRAINT chk_mentor_app_rate_non_negative CHECK (base_session_rate >= 0),
    CONSTRAINT chk_mentor_app_meeting_url_https CHECK (default_meeting_url ~* '^https://.*$')
);

CREATE INDEX IF NOT EXISTS idx_mentor_applications_status_created
    ON mentor_applications (status, created_at DESC);
