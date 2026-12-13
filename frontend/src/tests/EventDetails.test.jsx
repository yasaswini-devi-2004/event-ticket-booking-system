// Tests event details and the pre-booking ticket estimate.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import EventDetails from '../pages/user/EventDetails.jsx';
import { ApiError } from '../services/apiClient.js';
import { createBooking } from '../services/bookingService.js';
import { getPublishedEvent } from '../services/eventService.js';

vi.mock('../services/eventService.js', () => ({
  getPublishedEvent: vi.fn(),
}));

vi.mock('../services/bookingService.js', () => ({
  createBooking: vi.fn(),
}));

function eventData(overrides = {}) {
  return {
    id: '7',
    title: 'Summer Jazz Night',
    description: 'Live jazz at the riverside.',
    category: 'Music',
    venue: 'Riverside Hall',
    starts_at: '2099-08-15T18:30:00.000Z',
    ends_at: '2099-08-15T21:30:00.000Z',
    ticket_price: '1250.50',
    capacity: 100,
    tickets_sold: 97,
    is_available: true,
    poster_url: 'https://images.example.test/jazz.jpg',
    ...overrides,
  };
}

function renderDetails(eventId = '7') {
  render(
    <MemoryRouter initialEntries={[`/dashboard/events/${eventId}`]}>
      <Routes>
        <Route element={<EventDetails />} path="/dashboard/events/:eventId" />
        <Route element={<h1>Browse Events</h1>} path="/dashboard" />
      </Routes>
    </MemoryRouter>,
  );
}

function bookingData(overrides = {}) {
  return {
    id: '42',
    event_id: '7',
    quantity: 2,
    unit_price: '1240.00',
    total_price: '2480.00',
    created_at: '2098-01-02T10:00:00.000Z',
    ...overrides,
  };
}

describe('EventDetails', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('fetches the selected event and displays its poster and details', async () => {
    const event = eventData();
    getPublishedEvent.mockResolvedValue(event);
    renderDetails();

    expect(await screen.findByRole('heading', { name: event.title })).toBeVisible();
    expect(getPublishedEvent).toHaveBeenCalledWith('7');
    expect(screen.getByRole('img', { name: /summer jazz night poster/i })).toHaveAttribute(
      'src',
      event.poster_url,
    );
    expect(screen.getByText(event.description)).toBeVisible();
    expect(screen.getByText(event.category)).toBeVisible();
    expect(screen.getByText(event.venue)).toBeVisible();
    expect(screen.getByText('₹1,250.50', { selector: 'dd' })).toBeVisible();
    expect(screen.getByText('3', { selector: 'dd' })).toBeVisible();
    expect(screen.getAllByRole('time')[0]).toHaveAttribute('dateTime', event.starts_at);
    expect(screen.getAllByRole('time')[1]).toHaveAttribute('dateTime', event.ends_at);
    expect(screen.getByRole('link', { name: /back to browse events/i })).toHaveAttribute(
      'href',
      '/dashboard',
    );
  });

  it('shows the shared fallback for missing and broken posters', async () => {
    getPublishedEvent.mockResolvedValue(eventData({ poster_url: null }));
    renderDetails();

    expect(
      await screen.findByRole('img', { name: /poster unavailable for summer jazz night/i }),
    ).toBeInTheDocument();
  });

  it('shows the fallback if the poster URL fails to load', async () => {
    getPublishedEvent.mockResolvedValue(eventData());
    renderDetails();
    const poster = await screen.findByRole('img', { name: /summer jazz night poster/i });

    fireEvent.error(poster);

    expect(
      screen.getByRole('img', { name: /poster unavailable for summer jazz night/i }),
    ).toBeInTheDocument();
  });

  it('limits ticket quantity to available seats and updates the estimated total', async () => {
    const user = userEvent.setup();
    getPublishedEvent.mockResolvedValue(eventData());
    renderDetails();
    await screen.findByRole('heading', { name: /summer jazz night/i });

    const quantity = screen.getByRole('group', { name: /ticket quantity/i });
    const decrease = within(quantity).getByRole('button', { name: /decrease/i });
    const increase = within(quantity).getByRole('button', { name: /increase/i });
    expect(decrease).toBeDisabled();
    expect(within(quantity).getByText('1')).toBeVisible();
    expect(screen.getByText('₹1,250.50', { selector: 'strong' })).toBeVisible();

    await user.click(increase);
    expect(within(quantity).getByText('2')).toBeVisible();
    expect(screen.getByText('₹2,501.00')).toBeVisible();
    await user.click(increase);
    expect(within(quantity).getByText('3')).toBeVisible();
    expect(screen.getByText('₹3,751.50')).toBeVisible();
    expect(increase).toBeDisabled();
    await user.click(decrease);
    expect(within(quantity).getByText('2')).toBeVisible();
  });

  it('calculates decimal ticket totals without floating-point rounding errors', async () => {
    const user = userEvent.setup();
    getPublishedEvent.mockResolvedValue(eventData({ ticket_price: '0.10' }));
    renderDetails();
    await screen.findByRole('heading', { name: /summer jazz night/i });

    await user.click(screen.getByRole('button', { name: /increase ticket quantity/i }));
    await user.click(screen.getByRole('button', { name: /increase ticket quantity/i }));

    expect(screen.getByText('₹0.30')).toBeVisible();
  });

  it('keeps the quantity at one when only one seat remains', async () => {
    getPublishedEvent.mockResolvedValue(eventData({ tickets_sold: 99 }));
    renderDetails();
    await screen.findByRole('heading', { name: /summer jazz night/i });

    expect(screen.getByRole('button', { name: /decrease ticket quantity/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /increase ticket quantity/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /book tickets/i })).toBeEnabled();
  });

  it('disables booking for sold-out and already-started events', async () => {
    getPublishedEvent.mockResolvedValueOnce(eventData({ tickets_sold: 100 }));
    renderDetails();
    expect(await screen.findByText(/sold out/i)).toBeVisible();
    expect(screen.getByRole('button', { name: /book tickets/i })).toBeDisabled();
  });

  it('disables booking for an event that has already started', async () => {
    getPublishedEvent.mockResolvedValue(eventData({ starts_at: '2000-01-01T00:00:00Z' }));
    renderDetails();
    expect(await screen.findByText(/event has already started/i)).toBeVisible();
    expect(screen.getByRole('button', { name: /book tickets/i })).toBeDisabled();
  });

  it('does not offer booking when an event is unavailable', async () => {
    getPublishedEvent.mockResolvedValue(eventData({ is_available: false }));
    renderDetails();
    expect(await screen.findByText(/booking is currently unavailable/i)).toBeVisible();
    expect(screen.getByRole('button', { name: /book tickets/i })).toBeDisabled();
  });

  it('disables booking when a viewed event reaches its start time', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2035-01-01T12:00:00Z'));
    getPublishedEvent.mockResolvedValue(
      eventData({ starts_at: '2035-01-01T12:00:02Z' }),
    );
    renderDetails();
    await act(async () => {});

    expect(screen.getByRole('button', { name: /book tickets/i })).toBeEnabled();
    await act(async () => {
      vi.advanceTimersByTime(2000);
    });
    expect(screen.getByRole('button', { name: /book tickets/i })).toBeDisabled();
    expect(screen.getByText(/event has already started/i)).toBeVisible();
  });

  it('confirms the selected tickets before booking and displays the saved booking', async () => {
    const user = userEvent.setup();
    const event = eventData();
    getPublishedEvent.mockResolvedValue(event);
    createBooking.mockResolvedValue(bookingData());
    renderDetails();
    await screen.findByRole('heading', { name: /summer jazz night/i });

    await user.click(screen.getByRole('button', { name: /increase ticket quantity/i }));
    await user.click(screen.getByRole('button', { name: /book tickets/i }));

    const dialog = screen.getByRole('dialog', { name: /confirm booking/i });
    expect(within(dialog).getByText(/summer jazz night/i)).toBeVisible();
    expect(within(dialog).getByText(/2 tickets/i)).toBeVisible();
    expect(within(dialog).getByText(/₹2,501\.00/)).toBeVisible();
    expect(createBooking).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole('button', { name: /confirm booking/i }));

    const confirmation = await screen.findByRole('dialog', { name: /booking confirmed/i });
    expect(createBooking).toHaveBeenCalledWith({ eventId: '7', quantity: 2 });
    expect(within(confirmation).getByText('42')).toBeVisible();
    expect(within(confirmation).getByText('Summer Jazz Night')).toBeVisible();
    expect(within(confirmation).getByRole('img', { name: /summer jazz night poster/i })).toHaveAttribute(
      'src',
      event.poster_url,
    );
    expect(within(confirmation).getByText('2', { selector: 'dd' })).toBeVisible();
    expect(within(confirmation).getByText('₹2,480.00')).toBeVisible();
    expect(within(confirmation).getByText('Confirmed')).toBeVisible();
    expect(within(confirmation).getByText(/no payment was processed/i)).toBeVisible();
    expect(within(confirmation).getByRole('time')).toHaveAttribute(
      'dateTime',
      '2098-01-02T10:00:00.000Z',
    );
    await user.click(within(confirmation).getByRole('button', { name: /close/i }));
    await user.click(screen.getByRole('button', { name: /view booking confirmation/i }));
    expect(screen.getByRole('dialog', { name: /booking confirmed/i })).toBeVisible();
    expect(createBooking).toHaveBeenCalledOnce();
  });

  it('prevents duplicate submissions while the request is pending', async () => {
    const user = userEvent.setup();
    let resolveBooking;
    getPublishedEvent.mockResolvedValue(eventData());
    createBooking.mockReturnValue(
      new Promise((resolve) => {
        resolveBooking = resolve;
      }),
    );
    renderDetails();
    await screen.findByRole('heading', { name: /summer jazz night/i });
    await user.click(screen.getByRole('button', { name: /book tickets/i }));
    const dialog = screen.getByRole('dialog', { name: /confirm booking/i });
    const confirmButton = within(dialog).getByRole('button', { name: /confirm booking/i });

    await user.click(confirmButton);
    expect(within(dialog).getByRole('status')).toHaveTextContent(/booking/i);
    expect(confirmButton).toBeDisabled();
    expect(within(dialog).getByRole('button', { name: /cancel/i })).toBeDisabled();
    await user.click(confirmButton);
    expect(createBooking).toHaveBeenCalledOnce();

    await act(async () => resolveBooking(bookingData({ quantity: 1, total_price: '1240.00' })));
    expect(await screen.findByRole('dialog', { name: /booking confirmed/i })).toBeVisible();
  });

  it('cancels the confirmation without submitting', async () => {
    const user = userEvent.setup();
    getPublishedEvent.mockResolvedValue(eventData());
    renderDetails();
    await screen.findByRole('heading', { name: /summer jazz night/i });
    await user.click(screen.getByRole('button', { name: /book tickets/i }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /cancel/i }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(createBooking).not.toHaveBeenCalled();
  });

  it('shows seat conflicts and allows returning to review the event', async () => {
    const user = userEvent.setup();
    getPublishedEvent
      .mockResolvedValueOnce(eventData())
      .mockResolvedValueOnce(eventData({ tickets_sold: 100 }));
    createBooking.mockRejectedValue(new ApiError('Not enough tickets are available', 409));
    renderDetails();
    await screen.findByRole('heading', { name: /summer jazz night/i });
    await user.click(screen.getByRole('button', { name: /book tickets/i }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /confirm booking/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/not enough tickets/i);
    expect(screen.queryByRole('heading', { name: /booking confirmed/i })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /refresh event details/i }));
    expect(await screen.findByText(/this event is sold out/i)).toBeVisible();
    expect(screen.getByRole('button', { name: /book tickets/i })).toBeDisabled();
    expect(createBooking).toHaveBeenCalledOnce();
  });

  it('uses the poster fallback in a booking confirmation', async () => {
    const user = userEvent.setup();
    getPublishedEvent.mockResolvedValue(eventData({ poster_url: null }));
    createBooking.mockResolvedValue(bookingData({ quantity: 1, total_price: '1240.00' }));
    renderDetails();
    await screen.findByRole('heading', { name: /summer jazz night/i });
    await user.click(screen.getByRole('button', { name: /book tickets/i }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /confirm booking/i }));

    const confirmation = await screen.findByRole('dialog', { name: /booking confirmed/i });
    expect(within(confirmation).getByRole('img', { name: /poster unavailable for summer jazz night/i })).toBeVisible();
  });

  it('directs expired sessions to sign in again', async () => {
    const user = userEvent.setup();
    getPublishedEvent.mockResolvedValue(eventData());
    createBooking.mockRejectedValue(new ApiError('Unauthorized', 401));
    renderDetails();
    await screen.findByRole('heading', { name: /summer jazz night/i });
    await user.click(screen.getByRole('button', { name: /book tickets/i }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /confirm booking/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/sign in/i);
    expect(screen.getByRole('link', { name: /sign in/i })).toHaveAttribute('href', '/login');
  });

  it.each([
    [400, 'quantity must be a positive whole number', /quantity must be a positive whole number/i],
    [403, 'Invalid CSRF token', /invalid csrf token/i],
    [404, 'Event not found', /event not found/i],
  ])('displays a useful message for a %s response', async (status, message, expected) => {
    const user = userEvent.setup();
    getPublishedEvent.mockResolvedValue(eventData());
    createBooking.mockRejectedValue(new ApiError(message, status));
    renderDetails();
    await screen.findByRole('heading', { name: /summer jazz night/i });
    await user.click(screen.getByRole('button', { name: /book tickets/i }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /confirm booking/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(expected);
  });

  it('treats a server error as an uncertain booking outcome', async () => {
    const user = userEvent.setup();
    getPublishedEvent.mockResolvedValue(eventData());
    createBooking.mockRejectedValue(new ApiError('Internal server error', 500));
    renderDetails();
    await screen.findByRole('heading', { name: /summer jazz night/i });
    await user.click(screen.getByRole('button', { name: /book tickets/i }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /confirm booking/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/could not confirm.*check/i);
    expect(screen.getByRole('button', { name: /confirm booking/i })).toBeDisabled();
  });

  it('does not allow resubmission when a network error leaves the booking outcome unknown', async () => {
    const user = userEvent.setup();
    getPublishedEvent.mockResolvedValue(eventData());
    createBooking.mockRejectedValue(new TypeError('Network error'));
    renderDetails();
    await screen.findByRole('heading', { name: /summer jazz night/i });
    await user.click(screen.getByRole('button', { name: /book tickets/i }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /confirm booking/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/could not confirm.*check/i);
    expect(screen.getByRole('button', { name: /confirm booking/i })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: /cancel/i }));
    expect(screen.getByRole('button', { name: /book tickets/i })).toBeDisabled();
    expect(screen.getByRole('alert')).toHaveTextContent(/could not confirm.*check/i);
    expect(createBooking).toHaveBeenCalledOnce();
  });

  it('shows a loading state and a clear message when the event is missing', async () => {
    getPublishedEvent.mockRejectedValue(new ApiError('Event not found', 404));
    renderDetails('999');

    expect(screen.getByRole('status')).toHaveTextContent(/loading event details/i);
    expect(await screen.findByRole('alert')).toHaveTextContent(/event not found/i);
    expect(getPublishedEvent).toHaveBeenCalledWith('999');
    expect(screen.getByRole('link', { name: /back to browse events/i })).toBeVisible();
  });

  it('shows API errors and retries loading', async () => {
    const user = userEvent.setup();
    getPublishedEvent
      .mockRejectedValueOnce(new Error('Network unavailable'))
      .mockResolvedValueOnce(eventData());
    renderDetails();

    expect(await screen.findByRole('alert')).toHaveTextContent(/network unavailable/i);
    await user.click(screen.getByRole('button', { name: /retry/i }));
    expect(await screen.findByRole('heading', { name: /summer jazz night/i })).toBeVisible();
    expect(getPublishedEvent).toHaveBeenCalledTimes(2);
  });
});
