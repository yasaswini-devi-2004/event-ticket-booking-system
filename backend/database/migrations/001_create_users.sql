
-- Defines user accounts, permitted roles, and case-insensitive email uniqueness.
CREATE TABLE users (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY, // Unique identifier for each user
    name VARCHAR(100) NOT NULL,
    email VARCHAR(255) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'USER',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,//Timestamp aware of the time zone

    CONSTRAINT valid_user_role
        CHECK (role IN ('USER', 'ADMIN'))
);

CREATE UNIQUE INDEX unique_users_email
ON users (LOWER(email));//allows a unique mail address to be stored in a case-insensitive manner, preventing duplicates regardless of letter casing and index allows for faster lookups when querying by email.
