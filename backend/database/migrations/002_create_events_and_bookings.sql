    -- Defines event inventory and bookings with capacity, date, and ownership constraints.
    CREATE TABLE events (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        title VARCHAR(150) NOT NULL,
        description TEXT,
        venue VARCHAR(255) NOT NULL,
        starts_at TIMESTAMPTZ NOT NULL,
        ends_at TIMESTAMPTZ NOT NULL,
        ticket_price NUMERIC(10, 2) NOT NULL,
        capacity INTEGER NOT NULL,
        tickets_sold INTEGER NOT NULL DEFAULT 0,
        is_published BOOLEAN NOT NULL DEFAULT FALSE,
        is_available BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        deleted_at TIMESTAMPTZ,

        CONSTRAINT events_dates_order CHECK (ends_at > starts_at),
        CONSTRAINT events_ticket_price_nonnegative CHECK (ticket_price >= 0),
        CONSTRAINT events_capacity_positive CHECK (capacity > 0),
        CONSTRAINT events_tickets_sold_nonnegative CHECK (tickets_sold >= 0),
        CONSTRAINT events_sold_within_capacity CHECK (tickets_sold <= capacity)
    );

    CREATE INDEX published_events_by_start
    ON events (starts_at)
    WHERE is_published = TRUE AND deleted_at IS NULL;

    CREATE TABLE bookings (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        event_id BIGINT NOT NULL REFERENCES events(id) ON DELETE RESTRICT,
        quantity INTEGER NOT NULL,
        unit_price NUMERIC(10, 2) NOT NULL,
        total_price NUMERIC(20, 2) NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

        CONSTRAINT bookings_quantity_positive CHECK (quantity > 0),
        CONSTRAINT bookings_unit_price_nonnegative CHECK (unit_price >= 0),
        CONSTRAINT bookings_total_price_nonnegative CHECK (total_price >= 0)
    );

    CREATE INDEX bookings_by_user_created
    ON bookings (user_id, created_at DESC);

    CREATE INDEX bookings_by_event
    ON bookings (event_id);
