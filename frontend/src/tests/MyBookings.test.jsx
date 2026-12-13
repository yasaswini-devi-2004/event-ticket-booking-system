// Tests the authenticated user's visual booking history.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuth } from '../context/useAuth.js';
import MyBookings from '../pages/user/MyBookings.jsx';
import { cancelBooking, listMyBookings } from '../services/bookingService.js';

vi.mock('../context/useAuth.js', () => ({ useAuth: vi.fn() }));
vi.mock('../services/bookingService.js', () => ({
  listMyBookings: vi.fn(),
  cancelBooking: vi.fn(),
}));

function booking(overrides = {}) {
  return {
    id: '42',
    event_id: '7',
    title: 'Summer Jazz Night',
    category: 'Music',
    venue: 'Riverside Hall',
    starts_at: '2099-08-15T18:30:00.000Z',
    poster_url: 'https://images.example.test/jazz.jpg',
    quantity: 2,
    total_price: '2501.00',
    created_at: '2026-01-02T10:00:00.000Z',
    status: 'CONFIRMED',
    can_view_event: true,
    ...overrides,
  };
}

function renderPage() {
  return render(<MemoryRouter><MyBookings /></MemoryRouter>);
}

describe('MyBookings', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    useAuth.mockReturnValue({ user: { id: '7' } });
  });

  it('loads bookings and renders ticket details with the associated poster', async () => {
    const item = booking();
    listMyBookings.mockResolvedValue([item]);
    renderPage();

    const card = await screen.findByRole('article', { name: /summer jazz night/i });
    expect(listMyBookings).toHaveBeenCalledWith();
    expect(within(card).getByRole('img', { name: /summer jazz night poster/i })).toHaveAttribute('src', item.poster_url);
    expect(within(card).getByText('Music')).toBeVisible();
    expect(within(card).getByText('Riverside Hall')).toBeVisible();
    expect(within(card).getByText('42')).toBeVisible();
    expect(within(card).getByText('2', { selector: 'dd' })).toBeVisible();
    expect(within(card).getByText('₹2,501.00')).toBeVisible();
    expect(within(card).getByText('CONFIRMED')).toBeVisible();
    expect(within(card).getAllByRole('time')[0]).toHaveAttribute('dateTime', item.starts_at);
    expect(within(card).getAllByRole('time')[1]).toHaveAttribute('dateTime', item.created_at);
    expect(within(card).getByRole('link', { name: /view event details/i })).toHaveAttribute(
      'href',
      '/dashboard/events/7',
    );
    expect(within(screen.getByRole('region', { name: /upcoming bookings/i })).getByRole('article')).toBe(card);
  });

  it('shows missing and broken poster fallbacks for the correct bookings', async () => {
    listMyBookings.mockResolvedValue([
      booking({ poster_url: null }),
      booking({ id: '43', event_id: '8', title: 'Film Night', poster_url: 'https://images.example.test/broken.jpg' }),
    ]);
    renderPage();

    const first = await screen.findByRole('article', { name: /summer jazz night/i });
    const second = screen.getByRole('article', { name: /film night/i });
    expect(within(first).getByRole('img', { name: /poster unavailable for summer jazz night/i })).toBeVisible();
    fireEvent.error(within(second).getByRole('img', { name: /film night poster/i }));
    expect(within(second).getByRole('img', { name: /poster unavailable for film night/i })).toBeVisible();
  });

  it('organizes upcoming and past bookings while hiding cancelled bookings', async () => {
    listMyBookings.mockResolvedValue([
      booking(),
      booking({ id: '43', title: 'Past Event', starts_at: '2000-01-01T10:00:00.000Z' }),
      booking({ id: '44', title: 'Cancelled Event', status: 'CANCELLED', starts_at: '2000-01-01T10:00:00.000Z', can_view_event: false }),
    ]);
    renderPage();

    await screen.findByRole('article', { name: /summer jazz night/i });
    expect(within(screen.getByRole('region', { name: /past bookings/i })).getByText('Past Event')).toBeVisible();
    expect(screen.queryByRole('article', { name: /cancelled event/i })).not.toBeInTheDocument();
  });

  it('does not round large stored totals', async () => {
    listMyBookings.mockResolvedValue([booking({ total_price: '9007199254740993.99' })]);
    renderPage();

    expect(await screen.findByText('₹9,00,71,99,25,47,40,993.99')).toBeVisible();
  });

  it('shows loading skeletons and then an empty state', async () => {
    let resolve;
    listMyBookings.mockReturnValue(new Promise((done) => { resolve = done; }));
    renderPage();
    expect(screen.getByRole('status')).toHaveTextContent(/loading.*bookings/i);

    resolve([]);
    expect(await screen.findByText(/your bookings will appear here/i)).toBeVisible();
    expect(screen.getByRole('link', { name: /browse events/i })).toHaveAttribute('href', '/dashboard');
  });

  it('displays errors and retries the history request', async () => {
    const user = userEvent.setup();
    listMyBookings
      .mockRejectedValueOnce(new Error('Service unavailable'))
      .mockResolvedValueOnce([booking()]);
    renderPage();

    expect(await screen.findByRole('alert')).toHaveTextContent(/service unavailable/i);
    await user.click(screen.getByRole('button', { name: /retry/i }));
    expect(await screen.findByRole('article', { name: /summer jazz night/i })).toBeVisible();
    expect(listMyBookings).toHaveBeenCalledTimes(2);
  });

  it('offers sign-in when the session has expired', async () => {
    const error = new Error('Unauthorized');
    error.status = 401;
    listMyBookings.mockRejectedValue(error);
    renderPage();

    expect(await screen.findByRole('alert')).toHaveTextContent(/session.*expired/i);
    expect(screen.getByRole('link', { name: /sign in/i })).toHaveAttribute('href', '/login');
  });

  it('does not present an unknown status as confirmed', async () => {
    listMyBookings.mockResolvedValue([booking({ status: 'PENDING' })]);
    renderPage();

    const card = await screen.findByRole('article', { name: /summer jazz night/i });
    expect(within(card).getByText('STATUS UNAVAILABLE')).toBeVisible();
    expect(within(screen.getByRole('region', { name: /other bookings/i })).getByRole('article')).toBe(card);
  });

  it('only offers cancellation for confirmed bookings before their event starts', async () => {
    listMyBookings.mockResolvedValue([
      booking(),
      booking({ id: '43', title: 'Past Event', starts_at: '2000-01-01T10:00:00.000Z' }),
      booking({ id: '44', title: 'Cancelled Event', status: 'CANCELLED' }),
    ]);
    renderPage();

    const upcoming = await screen.findByRole('article', { name: /summer jazz night/i });
    const past = screen.getByRole('article', { name: /past event/i });
    expect(within(upcoming).getByRole('button', { name: /cancel booking/i })).toBeVisible();
    expect(within(past).queryByRole('button', { name: /cancel booking/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('article', { name: /cancelled event/i })).not.toBeInTheDocument();
  });

  it('asks for confirmation before cancellation and allows backing out', async () => {
    const user = userEvent.setup();
    listMyBookings.mockResolvedValue([booking()]);
    renderPage();
    const card = await screen.findByRole('article', { name: /summer jazz night/i });

    await user.click(within(card).getByRole('button', { name: /cancel booking/i }));
    const dialog = screen.getByRole('dialog', { name: /cancel booking/i });
    expect(within(dialog).getByText(/summer jazz night/i)).toBeVisible();
    expect(cancelBooking).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: /keep booking/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(cancelBooking).not.toHaveBeenCalled();
  });

  it('prevents duplicate requests, refreshes history, and retains the poster after cancellation', async () => {
    const user = userEvent.setup();
    let resolveCancellation;
    const item = booking();
    listMyBookings
      .mockResolvedValueOnce([item])
      .mockResolvedValueOnce([{ ...item, status: 'CANCELLED' }]);
    cancelBooking.mockReturnValue(new Promise((resolve) => { resolveCancellation = resolve; }));
    renderPage();
    const card = await screen.findByRole('article', { name: /summer jazz night/i });
    await user.click(within(card).getByRole('button', { name: /cancel booking/i }));
    const dialog = screen.getByRole('dialog', { name: /cancel booking/i });
    const confirm = within(dialog).getByRole('button', { name: /confirm cancellation/i });

    await user.click(confirm);
    expect(within(dialog).getByRole('status')).toHaveTextContent(/cancelling/i);
    expect(confirm).toBeDisabled();
    expect(within(dialog).getByRole('button', { name: /keep booking/i })).toBeDisabled();
    await user.click(confirm);
    expect(cancelBooking).toHaveBeenCalledOnce();
    expect(cancelBooking).toHaveBeenCalledWith('42');

    await act(async () => resolveCancellation({ id: '42', status: 'CANCELLED' }));
    expect(await screen.findByRole('status')).toHaveTextContent(/booking.*cancelled/i);
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
    expect(screen.getByText(/your bookings will appear here/i)).toBeVisible();
    expect(listMyBookings).toHaveBeenCalledTimes(2);
  });

  it('shows cancellation errors without claiming success', async () => {
    const user = userEvent.setup();
    const error = new Error('This event has already started');
    error.status = 409;
    listMyBookings.mockResolvedValue([booking()]);
    cancelBooking.mockRejectedValue(error);
    renderPage();
    await user.click(within(await screen.findByRole('article')).getByRole('button', { name: /cancel booking/i }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /confirm cancellation/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/already started/i);
    expect(screen.queryByText(/booking successfully cancelled/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /refresh.*history/i })).toBeVisible();
  });

  it('requires a history refresh after an uncertain cancellation outcome', async () => {
    const user = userEvent.setup();
    const item = booking();
    listMyBookings.mockResolvedValueOnce([item]).mockResolvedValueOnce([{ ...item, status: 'CANCELLED' }]);
    cancelBooking.mockRejectedValue(new TypeError('Network unavailable'));
    renderPage();
    await user.click(within(await screen.findByRole('article')).getByRole('button', { name: /cancel booking/i }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /confirm cancellation/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/could not confirm.*refresh/i);
    expect(screen.getByRole('button', { name: /confirm cancellation/i })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: /refresh.*history/i }));
    expect(await screen.findByText(/booking is cancelled/i)).toBeVisible();
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
    expect(cancelBooking).toHaveBeenCalledOnce();
  });

  it('retains the cancelled status and offers a retry if refreshing history fails', async () => {
    const user = userEvent.setup();
    const item = booking();
    listMyBookings
      .mockResolvedValueOnce([item])
      .mockRejectedValueOnce(new Error('History unavailable'))
      .mockResolvedValueOnce([{ ...item, status: 'CANCELLED' }]);
    cancelBooking.mockResolvedValue({ id: '42', status: 'CANCELLED' });
    renderPage();
    await user.click(within(await screen.findByRole('article')).getByRole('button', { name: /cancel booking/i }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /confirm cancellation/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/cancelled.*history.*refresh/i);
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /retry.*refresh/i }));
    expect(await screen.findByText(/your bookings will appear here/i)).toBeVisible();
    expect(listMyBookings).toHaveBeenCalledTimes(3);
  });

  it('disables confirmation if the event starts while the dialog is open', async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2099-08-15T18:29:59.000Z'));
      listMyBookings.mockResolvedValue([booking()]);
      renderPage();
      await act(async () => {});
      fireEvent.click(screen.getByRole('button', { name: /cancel booking/i }));
      const confirm = screen.getByRole('button', { name: /confirm cancellation/i });
      expect(confirm).toBeEnabled();

      await act(async () => { vi.advanceTimersByTime(1000); });
      expect(confirm).toBeDisabled();
      expect(screen.getByText(/event has already started/i)).toBeVisible();
      expect(cancelBooking).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('removes the cancel button as soon as the event starts', async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2099-08-15T18:29:59.000Z'));
      listMyBookings.mockResolvedValue([booking()]);
      renderPage();
      await act(async () => {});
      expect(screen.getByRole('button', { name: /cancel booking/i })).toBeVisible();
      await act(async () => { vi.advanceTimersByTime(1000); });
      expect(screen.queryByRole('button', { name: /cancel booking/i })).not.toBeInTheDocument();
      expect(cancelBooking).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not refresh or reveal a previous user’s cancellation after an account switch', async () => {
    const user = userEvent.setup();
    let resolveCancellation;
    listMyBookings.mockResolvedValueOnce([booking()]).mockReturnValueOnce(new Promise(() => {}));
    cancelBooking.mockReturnValue(new Promise((resolve) => { resolveCancellation = resolve; }));
    const view = renderPage();
    await user.click(within(await screen.findByRole('article')).getByRole('button', { name: /cancel booking/i }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /confirm cancellation/i }));

    useAuth.mockReturnValue({ user: { id: '8' } });
    view.rerender(<MemoryRouter><MyBookings /></MemoryRouter>);
    await act(async () => resolveCancellation({ id: '42', status: 'CANCELLED' }));

    expect(screen.queryByText(/booking successfully cancelled/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
    expect(listMyBookings).toHaveBeenCalledTimes(2);
  });

  it('does not display the previous user’s bookings after the authenticated user changes', async () => {
    listMyBookings.mockResolvedValueOnce([booking()]).mockReturnValueOnce(new Promise(() => {}));
    const view = renderPage();
    expect(await screen.findByRole('article', { name: /summer jazz night/i })).toBeVisible();

    useAuth.mockReturnValue({ user: { id: '8' } });
    view.rerender(<MemoryRouter><MyBookings /></MemoryRouter>);

    expect(screen.queryByRole('article')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(/loading.*bookings/i);
  });
});
