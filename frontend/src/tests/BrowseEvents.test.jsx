// Tests event browsing, filtering, retries, and event-detail navigation.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import BrowseEvents from '../pages/user/BrowseEvents.jsx';
import EventDetails from '../pages/user/EventDetails.jsx';
import {
  getPublishedEvent,
  listPublishedEvents,
} from '../services/eventService.js';
import { cancelBooking, createBooking } from '../services/bookingService.js';

vi.mock('../services/eventService.js', () => ({
  getPublishedEvent: vi.fn(),
  listPublishedEvents: vi.fn(),
}));

function createEvent(overrides = {}) {
  return {
    id: 7,
    title: 'Summer Jazz Night',
    description: 'An evening of live jazz and good company.',
    category: 'Music',
    venue: 'Riverside Hall',
    starts_at: '2099-08-15T18:30:00.000Z',
    ends_at: '2099-08-15T21:30:00.000Z',
    ticket_price: '1250.50',
    capacity: 100,
    tickets_sold: 55,
    is_published: true,
    is_available: true,
    deleted_at: null,
    ...overrides,
  };
}

function dateAtLocalNoon(value) {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day, 12).toISOString();
}

function createSearchEvents() {
  return [
    createEvent({
      id: 21,
      title: 'Summer Jazz Night',
      category: 'Music',
      venue: 'Riverside Hall',
      starts_at: dateAtLocalNoon('2099-08-15'),
      ends_at: dateAtLocalNoon('2099-08-15'),
      ticket_price: '1250.00',
      poster_url: 'https://images.example.test/jazz.jpg',
    }),
    createEvent({
      id: 22,
      title: 'Tech Expo',
      category: 'Technology',
      venue: 'Convention Center',
      starts_at: dateAtLocalNoon('2099-09-10'),
      ends_at: dateAtLocalNoon('2099-09-10'),
      ticket_price: '500.00',
      poster_url: 'https://images.example.test/expo.png',
    }),
    createEvent({
      id: 23,
      title: 'Classical Evening',
      category: 'Music',
      venue: 'Riverside Hall',
      starts_at: dateAtLocalNoon('2099-10-12'),
      ends_at: dateAtLocalNoon('2099-10-12'),
      ticket_price: '2500.00',
      poster_url: 'https://images.example.test/classical.webp',
    }),
  ];
}

function renderBrowseEvents() {
  return render(
    <MemoryRouter initialEntries={['/dashboard']}>
      <Routes>
        <Route element={<BrowseEvents />} path="/dashboard" />
        <Route
          element={<EventDetails />}
          path="/dashboard/events/:eventId"
        />
      </Routes>
    </MemoryRouter>,
  );
}

async function renderLoadedBrowseEvents(events = createSearchEvents()) {
  listPublishedEvents.mockResolvedValue(events);
  renderBrowseEvents();
  await screen.findByRole('article', { name: /summer jazz night/i });
}

describe('BrowseEvents', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('uses Browse Events as the page heading without a User Dashboard heading', async () => {
    listPublishedEvents.mockResolvedValue([]);
    renderBrowseEvents();

    expect(await screen.findByRole('heading', { name: /browse events/i, level: 1 })).toBeVisible();
    expect(screen.queryByRole('heading', { name: /user dashboard/i })).not.toBeInTheDocument();
  });

  it.each([
    ['poster', (card) => within(card).getByRole('img', { name: /summer jazz night poster/i })],
    ['title', (card) => within(card).getByRole('heading', { name: /summer jazz night/i })],
    ['venue', (card) => within(card).getByText('Riverside Hall')],
  ])('opens the selected event when clicking its %s', async (_part, target) => {
    const event = createEvent({ poster_url: 'https://images.example.test/jazz.jpg' });
    listPublishedEvents.mockResolvedValue([event]);
    getPublishedEvent.mockResolvedValue(event);
    const user = userEvent.setup();
    renderBrowseEvents();

    const card = await screen.findByRole('article', { name: /summer jazz night/i });
    await user.click(target(card));

    expect(await screen.findByRole('heading', { name: event.title })).toBeInTheDocument();
    expect(getPublishedEvent).toHaveBeenCalledWith('7');
  });

  it('opens the event card using the keyboard', async () => {
    const event = createEvent();
    listPublishedEvents.mockResolvedValue([event]);
    getPublishedEvent.mockResolvedValue(event);
    const user = userEvent.setup();
    renderBrowseEvents();

    const link = await screen.findByRole('link', { name: /view details for summer jazz night/i });
    link.focus();
    await user.keyboard('{Enter}');

    expect(await screen.findByRole('heading', { name: event.title })).toBeInTheDocument();
    expect(getPublishedEvent).toHaveBeenCalledWith('7');
  });

  it('opens the matching event when clicking a filtered card', async () => {
    const event = createEvent({ id: 22, title: 'Tech Expo', venue: 'Convention Center' });
    listPublishedEvents.mockResolvedValue([createEvent(), event]);
    getPublishedEvent.mockResolvedValue(event);
    const user = userEvent.setup();
    renderBrowseEvents();

    await screen.findByRole('article', { name: /summer jazz night/i });
    await user.type(screen.getByRole('searchbox', { name: /search events/i }), 'tech');
    const card = screen.getByRole('article', { name: /tech expo/i });
    await user.click(within(card).getByText('Convention Center'));

    expect(await screen.findByRole('heading', { name: 'Tech Expo' })).toBeInTheDocument();
    expect(getPublishedEvent).toHaveBeenCalledWith('22');
  });

  it('retrieves and displays event details and opens the event details page', async () => {
    const event = createEvent({
      poster_url: 'https://res.cloudinary.com/demo/image/upload/events/summer.jpg',
    });
    listPublishedEvents.mockResolvedValue([event]);
    getPublishedEvent.mockResolvedValue(event);
    const user = userEvent.setup();
    renderBrowseEvents();

    const card = await screen.findByRole('article', {
      name: /summer jazz night/i,
    });
    expect(within(card).getByText(event.description)).toBeInTheDocument();
    expect(within(card).getByText('Music')).toBeInTheDocument();
    expect(within(card).getByText('Riverside Hall')).toBeInTheDocument();
    expect(within(card).getByText('₹1,250.50')).toBeInTheDocument();
    expect(within(card).getByText(/45 seats available/i)).toBeInTheDocument();
    expect(
      within(card).getByRole('img', { name: /summer jazz night poster/i }),
    ).toHaveAttribute('src', event.poster_url);
    expect(
      within(card).getByRole('img', { name: /summer jazz night poster/i }),
    ).toHaveAttribute('loading', 'lazy');
    expect(
      within(card).getByRole('img', { name: /summer jazz night poster/i }),
    ).toHaveAttribute('width', '400');
    expect(
      within(card).getByRole('img', { name: /summer jazz night poster/i }),
    ).toHaveAttribute('height', '600');
    expect(within(card).getAllByRole('time')[0]).toHaveAttribute(
      'dateTime',
      event.starts_at,
    );

    await user.click(
      within(card).getByRole('link', { name: /view details/i }),
    );
    expect(
      await screen.findByRole('heading', { name: event.title }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: /summer jazz night poster/i }),
    ).toHaveAttribute('src', event.poster_url);
    expect(getPublishedEvent).toHaveBeenCalledWith('7');
  });

  it('fetches fresh events when returning from event details', async () => {
    const user = userEvent.setup();
    const event = createEvent();
    listPublishedEvents
      .mockResolvedValueOnce([event])
      .mockResolvedValueOnce([createEvent({ title: 'Updated Jazz Night' })]);
    getPublishedEvent.mockResolvedValue(event);
    renderBrowseEvents();
    await user.click(await screen.findByRole('link', { name: /view details for summer jazz night/i }));
    await user.click(await screen.findByRole('link', { name: /back to browse events/i }));

    expect(await screen.findByRole('article', { name: /updated jazz night/i })).toBeInTheDocument();
    expect(listPublishedEvents).toHaveBeenLastCalledWith({ fresh: true });
  });

  it('shows a poster fallback for events without an image', async () => {
    listPublishedEvents.mockResolvedValue([createEvent({ poster_url: null })]);
    renderBrowseEvents();

    const card = await screen.findByRole('article', { name: /summer jazz night/i });
    expect(
      within(card).getByRole('img', { name: /poster unavailable for summer jazz night/i }),
    ).toBeInTheDocument();
    expect(within(card).getByText('Riverside Hall')).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: /view details/i })).toHaveAttribute(
      'href',
      '/dashboard/events/7',
    );
  });

  it('replaces a broken poster with the fallback without affecting other cards', async () => {
    const events = createSearchEvents();
    await renderLoadedBrowseEvents(events);
    const jazz = screen.getByRole('article', { name: /summer jazz night/i });
    const expo = screen.getByRole('article', { name: /tech expo/i });

    fireEvent.error(within(jazz).getByRole('img', { name: /summer jazz night poster/i }));

    expect(
      within(jazz).getByRole('img', { name: /poster unavailable for summer jazz night/i }),
    ).toBeInTheDocument();
    expect(within(expo).getByRole('img', { name: /tech expo poster/i })).toHaveAttribute(
      'src',
      events[1].poster_url,
    );
  });

  it('keeps the correct poster with each event through search, filters, and reset', async () => {
    const user = userEvent.setup();
    const events = createSearchEvents();
    await renderLoadedBrowseEvents(events);

    await user.type(screen.getByRole('searchbox', { name: /search events/i }), 'tech');
    let card = screen.getByRole('article', { name: /tech expo/i });
    expect(within(card).getByRole('img', { name: /tech expo poster/i })).toHaveAttribute(
      'src',
      events[1].poster_url,
    );

    await user.click(screen.getByRole('button', { name: /clear search/i }));
    await user.selectOptions(screen.getByRole('combobox', { name: /category/i }), 'Music');
    fireEvent.change(screen.getByLabelText(/minimum price/i), {
      target: { value: '2000' },
    });
    card = screen.getByRole('article', { name: /classical evening/i });
    expect(within(card).getByRole('img', { name: /classical evening poster/i })).toHaveAttribute(
      'src',
      events[2].poster_url,
    );
    expect(screen.getAllByRole('article')).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: /reset filters/i }));
    card = screen.getByRole('article', { name: /summer jazz night/i });
    expect(within(card).getByRole('img', { name: /summer jazz night poster/i })).toHaveAttribute(
      'src',
      events[0].poster_url,
    );
    expect(listPublishedEvents).toHaveBeenCalledOnce();
  });

  it('shows an empty state when no upcoming events are available', async () => {
    listPublishedEvents.mockResolvedValue([]);
    renderBrowseEvents();

    expect(
      await screen.findByText(/no upcoming events are available/i),
    ).toHaveAttribute('role', 'status');
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
  });

  it('refreshes updated event data when the browser regains focus', async () => {
    const updated = createEvent({
      title: 'Updated Jazz Night',
      description: 'Updated description',
      poster_url: 'https://res.cloudinary.com/demo/image/upload/events/updated.jpg',
      capacity: 120,
    });
    listPublishedEvents
      .mockResolvedValueOnce([createEvent()])
      .mockResolvedValueOnce([updated]);
    renderBrowseEvents();
    await screen.findByRole('article', { name: /summer jazz night/i });

    fireEvent.focus(window);

    const card = await screen.findByRole('article', { name: /updated jazz night/i });
    expect(within(card).getByText('Updated description')).toBeInTheDocument();
    expect(within(card).getByText(/65 seats available/i)).toBeInTheDocument();
    expect(within(card).getByRole('img')).toHaveAttribute('src', updated.poster_url);
    expect(listPublishedEvents).toHaveBeenCalledTimes(2);
  });

  it('refreshes when event data changes and removes deleted events', async () => {
    listPublishedEvents
      .mockResolvedValueOnce([createEvent()])
      .mockResolvedValueOnce([]);
    renderBrowseEvents();
    await screen.findByRole('article', { name: /summer jazz night/i });

    fireEvent(window, new Event('event-data-changed'));

    expect(await screen.findByText(/no upcoming events are available/i)).toBeInTheDocument();
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
  });

  it('refreshes when a different tab announces an event change', async () => {
    const channels = new Set();
    class TestChannel {
      constructor() { channels.add(this); }
      postMessage(data) {
        channels.forEach((channel) => {
          if (channel !== this) channel.onmessage?.({ data });
        });
      }
      close() { channels.delete(this); }
    }
    vi.stubGlobal('BroadcastChannel', TestChannel);
    listPublishedEvents
      .mockResolvedValueOnce([createEvent()])
      .mockResolvedValueOnce([createEvent({ title: 'Updated in another tab' })]);
    const view = renderBrowseEvents();
    try {
      await screen.findByRole('article', { name: /summer jazz night/i });
      const otherTab = new window.BroadcastChannel('event-ticket-booking-updates');
      otherTab.postMessage('changed');
      otherTab.close();
      expect(await screen.findByRole('article', { name: /updated in another tab/i })).toBeInTheDocument();
    } finally {
      view.unmount();
      vi.unstubAllGlobals();
    }
  });

  it('refreshes ticket availability after booking and cancellation', async () => {
    listPublishedEvents
      .mockResolvedValueOnce([createEvent()])
      .mockResolvedValueOnce([createEvent({ tickets_sold: 57 })])
      .mockResolvedValueOnce([createEvent()]);
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce({
        status: 201,
        ok: true,
        json: async () => ({
          booking: {
            id: '42',
            event_id: '7',
            quantity: 2,
            total_price: '2501.00',
            created_at: '2098-01-02T10:00:00.000Z',
            status: 'CONFIRMED',
          },
        }),
      })
      .mockResolvedValueOnce({
        status: 200,
        ok: true,
        json: async () => ({ booking: { id: '42', status: 'CANCELLED' } }),
      }));
    const view = renderBrowseEvents();
    try {
      expect(await screen.findByText(/45 seats available/i)).toBeInTheDocument();
      await act(async () => { await createBooking({ eventId: '7', quantity: 2 }); });
      expect(await screen.findByText(/43 seats available/i)).toBeInTheDocument();
      await act(async () => { await cancelBooking('42'); });
      expect(await screen.findByText(/45 seats available/i)).toBeInTheDocument();
      expect(listPublishedEvents).toHaveBeenCalledTimes(3);
    } finally {
      view.unmount();
      vi.unstubAllGlobals();
    }
  });

  it('polls visible events for changes made in another browser', async () => {
    vi.useFakeTimers();
    listPublishedEvents
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([createEvent()])
      .mockResolvedValueOnce([createEvent({ title: 'Updated Event', capacity: 120 })])
      .mockResolvedValueOnce([]);
    const view = renderBrowseEvents();
    try {
      await act(async () => {});
      expect(screen.getByText(/no upcoming events are available/i)).toBeInTheDocument();

      await act(async () => { await vi.advanceTimersByTimeAsync(60001); });
      expect(screen.getByRole('article', { name: /summer jazz night/i })).toBeInTheDocument();
      await act(async () => { await vi.advanceTimersByTimeAsync(60000); });
      const card = screen.getByRole('article', { name: /updated event/i });
      expect(within(card).getByText(/65 seats available/i)).toBeInTheDocument();
      await act(async () => { await vi.advanceTimersByTimeAsync(60000); });
      expect(screen.getByText(/no upcoming events are available/i)).toBeInTheDocument();
      expect(listPublishedEvents).toHaveBeenCalledTimes(4);
      view.unmount();
      await act(async () => { await vi.advanceTimersByTimeAsync(60000); });
      expect(listPublishedEvents).toHaveBeenCalledTimes(4);
    } finally {
      view.unmount();
      vi.useRealTimers();
    }
  });

  it('pauses polling while hidden and refreshes when visible', async () => {
    vi.useFakeTimers();
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    listPublishedEvents
      .mockResolvedValueOnce([createEvent()])
      .mockResolvedValueOnce([createEvent({ title: 'Updated while away' })]);
    const view = renderBrowseEvents();
    try {
      await act(async () => {});
      fireEvent.focus(window);
      visibility.mockReturnValue('hidden');
      await act(async () => { await vi.advanceTimersByTimeAsync(1); });
      await act(async () => { await vi.advanceTimersByTimeAsync(120000); });
      expect(listPublishedEvents).toHaveBeenCalledTimes(1);
      visibility.mockReturnValue('visible');
      fireEvent(document, new Event('visibilitychange'));
      fireEvent.focus(window);
      await act(async () => { await vi.advanceTimersByTimeAsync(1); });
      expect(screen.getByRole('article', { name: /updated while away/i })).toBeInTheDocument();
      expect(listPublishedEvents).toHaveBeenCalledTimes(2);
    } finally {
      view.unmount();
      visibility.mockRestore();
      vi.useRealTimers();
    }
  });

  it('coalesces refresh signals while a request is pending and discards stale results', async () => {
    vi.useFakeTimers();
    let resolvePending;
    listPublishedEvents
      .mockResolvedValueOnce([createEvent()])
      .mockReturnValueOnce(new Promise((resolve) => { resolvePending = resolve; }))
      .mockResolvedValueOnce([createEvent({ title: 'Latest Event' })]);
    const view = renderBrowseEvents();
    try {
      await act(async () => {});
      await act(async () => { await vi.advanceTimersByTimeAsync(60001); });
      expect(listPublishedEvents).toHaveBeenCalledTimes(2);
      expect(screen.getByRole('article', { name: /summer jazz night/i })).toBeInTheDocument();
      fireEvent(window, new Event('event-data-changed'));
      fireEvent(window, new Event('event-data-changed'));
      await act(async () => { await vi.advanceTimersByTimeAsync(120000); });
      expect(listPublishedEvents).toHaveBeenCalledTimes(2);
      await act(async () => { resolvePending([createEvent({ title: 'Stale Event' })]); });
      expect(screen.getByRole('article', { name: /latest event/i })).toBeInTheDocument();
      expect(screen.queryByRole('article', { name: /stale event/i })).not.toBeInTheDocument();
      expect(listPublishedEvents).toHaveBeenCalledTimes(3);
    } finally {
      view.unmount();
      vi.useRealTimers();
    }
  });

  it('shows a polling error and recovers on a subsequent refresh', async () => {
    vi.useFakeTimers();
    listPublishedEvents
      .mockResolvedValueOnce([createEvent()])
      .mockRejectedValueOnce(new Error('Network unavailable'))
      .mockResolvedValueOnce([createEvent({ title: 'Recovered Event' })]);
    const view = renderBrowseEvents();
    try {
      await act(async () => {});
      await act(async () => { await vi.advanceTimersByTimeAsync(60001); });
      expect(screen.getByRole('alert')).toHaveTextContent(/network unavailable/i);
      await act(async () => { await vi.advanceTimersByTimeAsync(60000); });
      expect(screen.getByRole('article', { name: /recovered event/i })).toBeInTheDocument();
    } finally {
      view.unmount();
      vi.useRealTimers();
    }
  });

  it('shows loading feedback while events are being fetched', async () => {
    let resolveEvents;
    listPublishedEvents.mockReturnValue(
      new Promise((resolve) => {
        resolveEvents = resolve;
      }),
    );
    renderBrowseEvents();

    expect(screen.getByRole('status')).toHaveTextContent(/loading events/i);
    resolveEvents([createEvent()]);
    expect(
      await screen.findByRole('article', { name: /summer jazz night/i }),
    ).toBeInTheDocument();
  });

  it('shows an error and retries a failed event request', async () => {
    const event = createEvent();
    listPublishedEvents
      .mockRejectedValueOnce(new Error('Network unavailable'))
      .mockResolvedValueOnce([event]);
    const user = userEvent.setup();
    renderBrowseEvents();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /could not load events/i,
    );
    await user.click(screen.getByRole('button', { name: /retry/i }));

    expect(
      await screen.findByRole('article', { name: /summer jazz night/i }),
    ).toBeInTheDocument();
    expect(listPublishedEvents).toHaveBeenCalledTimes(2);
  });

  it('shows only a details link on available and sold-out cards while hiding ineligible events', async () => {
    listPublishedEvents.mockResolvedValue([
      createEvent(),
      createEvent({
        id: 8,
        title: 'Past Event',
        starts_at: '2000-08-15T18:30:00.000Z',
      }),
      createEvent({
        id: 9,
        title: 'Unpublished Event',
        is_published: false,
      }),
      createEvent({
        id: 10,
        title: 'Deleted Event',
        deleted_at: '2099-01-01T00:00:00.000Z',
      }),
      createEvent({
        id: 11,
        title: 'Unavailable Event',
        is_available: false,
      }),
      createEvent({
        id: 12,
        title: 'Sold Out Event',
        capacity: 100,
        tickets_sold: 100,
      }),
    ]);
    renderBrowseEvents();

    expect(
      await screen.findByRole('article', { name: /summer jazz night/i }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('article')).toHaveLength(2);
    const soldOut = screen.getByRole('article', { name: /sold out event/i });
    const available = screen.getByRole('article', { name: /summer jazz night/i });
    expect(within(soldOut).getByText(/0 seats available/i)).toBeVisible();
    for (const card of [soldOut, available]) {
      expect(within(card).getByRole('link', { name: /view details/i })).toBeVisible();
      expect(within(card).queryByRole('button', { name: /book tickets/i })).not.toBeInTheDocument();
    }
    for (const eventTitle of [
      'Past Event',
      'Unpublished Event',
      'Deleted Event',
      'Unavailable Event',
    ]) {
      expect(screen.queryByText(eventTitle)).not.toBeInTheDocument();
    }
  });

  it.each([
    { tickets_sold: null },
    { tickets_sold: -1 },
    { capacity: 100, tickets_sold: 101 },
  ])('does not invent available seats when inventory is invalid: %o', async (inventory) => {
    listPublishedEvents.mockResolvedValue([createEvent(inventory)]);
    renderBrowseEvents();

    expect(await screen.findByRole('alert')).toHaveTextContent(/event availability is invalid/i);
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
  });

  it('searches by event name', async () => {
    const user = userEvent.setup();
    await renderLoadedBrowseEvents();

    await user.type(screen.getByRole('searchbox', { name: /search events/i }), 'tech');

    expect(screen.getAllByRole('article')).toHaveLength(1);
    expect(screen.getByRole('article', { name: /tech expo/i })).toBeInTheDocument();
  });

  it('searches by venue', async () => {
    const user = userEvent.setup();
    await renderLoadedBrowseEvents();

    await user.type(
      screen.getByRole('searchbox', { name: /search events/i }),
      'riverside',
    );

    expect(screen.getAllByRole('article')).toHaveLength(2);
    expect(screen.getByRole('article', { name: /summer jazz night/i })).toBeInTheDocument();
    expect(screen.getByRole('article', { name: /classical evening/i })).toBeInTheDocument();
  });

  it('searches by category and filters by selected category', async () => {
    const user = userEvent.setup();
    await renderLoadedBrowseEvents();

    await user.type(
      screen.getByRole('searchbox', { name: /search events/i }),
      'music',
    );
    expect(screen.getAllByRole('article')).toHaveLength(2);

    await user.clear(screen.getByRole('searchbox', { name: /search events/i }));
    await user.selectOptions(
      screen.getByRole('combobox', { name: /category/i }),
      'Technology',
    );
    expect(screen.getAllByRole('article')).toHaveLength(1);
    expect(screen.getByRole('article', { name: /tech expo/i })).toBeInTheDocument();
  });

  it('filters by an inclusive start and end date range', async () => {
    await renderLoadedBrowseEvents();
    fireEvent.change(screen.getByLabelText(/start date/i), {
      target: { value: '2099-08-01' },
    });
    fireEvent.change(screen.getByLabelText(/end date/i), {
      target: { value: '2099-08-31' },
    });

    expect(screen.getAllByRole('article')).toHaveLength(1);
    expect(screen.getByRole('article', { name: /summer jazz night/i })).toBeInTheDocument();
  });

  it('filters by minimum and maximum ticket price', async () => {
    await renderLoadedBrowseEvents();
    fireEvent.change(screen.getByLabelText(/minimum price/i), {
      target: { value: '1000' },
    });
    fireEvent.change(screen.getByLabelText(/maximum price/i), {
      target: { value: '1300' },
    });

    expect(screen.getAllByRole('article')).toHaveLength(1);
    expect(screen.getByRole('article', { name: /summer jazz night/i })).toBeInTheDocument();
  });

  it('combines search, category, date, and price filters without another API request', async () => {
    const user = userEvent.setup();
    await renderLoadedBrowseEvents();

    await user.type(
      screen.getByRole('searchbox', { name: /search events/i }),
      'riverside',
    );
    await user.selectOptions(
      screen.getByRole('combobox', { name: /category/i }),
      'Music',
    );
    fireEvent.change(screen.getByLabelText(/start date/i), {
      target: { value: '2099-08-01' },
    });
    fireEvent.change(screen.getByLabelText(/end date/i), {
      target: { value: '2099-08-31' },
    });
    fireEvent.change(screen.getByLabelText(/minimum price/i), {
      target: { value: '1200' },
    });
    fireEvent.change(screen.getByLabelText(/maximum price/i), {
      target: { value: '1300' },
    });

    expect(screen.getAllByRole('article')).toHaveLength(1);
    expect(screen.getByRole('article', { name: /summer jazz night/i })).toBeInTheDocument();
    expect(listPublishedEvents).toHaveBeenCalledOnce();
  });

  it('clears only search text with Clear search and resets every filter', async () => {
    const user = userEvent.setup();
    await renderLoadedBrowseEvents();

    const search = screen.getByRole('searchbox', { name: /search events/i });
    await user.type(search, 'tech');
    expect(screen.getAllByRole('article')).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: /clear search/i }));
    expect(search).toHaveValue('');
    expect(screen.getAllByRole('article')).toHaveLength(3);

    await user.type(search, 'tech');
    await user.selectOptions(
      screen.getByRole('combobox', { name: /category/i }),
      'Technology',
    );
    fireEvent.change(screen.getByLabelText(/start date/i), {
      target: { value: '2099-09-01' },
    });
    await user.click(screen.getByRole('button', { name: /reset filters/i }));

    expect(search).toHaveValue('');
    expect(screen.getByRole('combobox', { name: /category/i })).toHaveValue('');
    expect(screen.getByLabelText(/start date/i)).toHaveValue('');
    expect(screen.getByLabelText(/end date/i)).toHaveValue('');
    expect(screen.getByLabelText(/minimum price/i)).toHaveValue(null);
    expect(screen.getByLabelText(/maximum price/i)).toHaveValue(null);
    expect(screen.getAllByRole('article')).toHaveLength(3);
  });

  it('shows a helpful message when the search has no matches', async () => {
    const user = userEvent.setup();
    await renderLoadedBrowseEvents();

    await user.type(
      screen.getByRole('searchbox', { name: /search events/i }),
      'no such event',
    );

    expect(
      screen.getByRole('status'),
    ).toHaveTextContent(/no events match your search and filters/i);
  });

  it('validates date and ticket-price ranges', async () => {
    await renderLoadedBrowseEvents();

    fireEvent.change(screen.getByLabelText(/start date/i), {
      target: { value: '2099-09-10' },
    });
    fireEvent.change(screen.getByLabelText(/end date/i), {
      target: { value: '2099-08-10' },
    });
    expect(screen.getByRole('alert')).toHaveTextContent(
      /start date must be on or before end date/i,
    );

    fireEvent.change(screen.getByLabelText(/start date/i), {
      target: { value: '' },
    });
    fireEvent.change(screen.getByLabelText(/end date/i), {
      target: { value: '' },
    });
    fireEvent.change(screen.getByLabelText(/minimum price/i), {
      target: { value: '1000' },
    });
    fireEvent.change(screen.getByLabelText(/maximum price/i), {
      target: { value: '500' },
    });
    expect(screen.getByRole('alert')).toHaveTextContent(
      /minimum price cannot exceed maximum price/i,
    );

    fireEvent.change(screen.getByLabelText(/minimum price/i), {
      target: { value: '-1' },
    });
    expect(screen.getByRole('alert')).toHaveTextContent(
      /prices must be zero or greater/i,
    );
  });
});
