// Tests Manage Events loading, filtering, empty/error states, and table actions.
import {
  act,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ManageEvents from '../pages/admin/ManageEvents.jsx';
import {
  addAdminEventSeats,
  deleteAdminEvent,
  listAdminEvents,
} from '../services/eventService.js';

vi.mock('../services/eventService.js', () => ({
  addAdminEventSeats: vi.fn(),
  deleteAdminEvent: vi.fn(),
  listAdminEvents: vi.fn(),
}));

const events = [
  {
    id: '12',
    title: 'Summer Sounds',
    venue: 'Riverside Park',
    category: 'Music',
    starts_at: '2030-07-01T10:00:00.000Z',
    ends_at: '2030-07-01T13:00:00.000Z',
    ticket_price: '45.00',
    capacity: 500,
    tickets_sold: 125,
    is_published: true,
    is_available: true,
  },
  {
    id: '23',
    title: 'Comedy Night',
    venue: 'Downtown Theatre',
    category: 'Comedy',
    starts_at: '2030-08-03T18:00:00.000Z',
    ends_at: '2030-08-03T20:00:00.000Z',
    ticket_price: '25.00',
    capacity: 160,
    tickets_sold: 160,
    is_published: false,
    is_available: false,
  },
];

function renderManageEvents(initialEntries = ['/admin/events']) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <ManageEvents />
    </MemoryRouter>,
  );
}

describe('ManageEvents', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listAdminEvents.mockResolvedValue(events);
    deleteAdminEvent.mockResolvedValue(null);
    addAdminEventSeats.mockResolvedValue(null);
  });

  it('renders all event table columns and retrieved event details', async () => {
    renderManageEvents();

    const table = await screen.findByRole('table', {
      name: /manageable events/i,
    });
    for (const column of [
      'Event ID',
      'Event Code',
      'Event Name',
      'Venue',
      'Category',
      'Event Date and Time',
      'Ticket Price (₹)',
      'Total Seats',
      'Available Seats',
      'Availability',
      'Actions',
    ]) {
      expect(
        within(table).getByRole('columnheader', { name: column }),
      ).toBeInTheDocument();
    }

    const eventRow = within(table).getByRole('row', { name: /summer sounds/i });
    expect(eventRow).toHaveTextContent('EVT-000012');
    expect(eventRow).toHaveTextContent('Riverside Park');
    expect(eventRow).toHaveTextContent('Music');
    expect(eventRow).toHaveTextContent('₹45.00');
    expect(eventRow).toHaveTextContent('500');
    expect(eventRow).toHaveTextContent('375');
    expect(eventRow).toHaveTextContent(/published/i);
    expect(eventRow).toHaveTextContent(/available/i);
    expect(
      within(table).getByRole('row', { name: /comedy night/i }),
    ).not.toHaveTextContent(/\bdraft\b/i);
  });

  it('refreshes the admin list for changes made in another browser', async () => {
    vi.useFakeTimers();
    listAdminEvents
      .mockResolvedValueOnce(events)
      .mockResolvedValueOnce([{ ...events[0], capacity: 550, tickets_sold: 130 }]);
    const view = renderManageEvents();
    try {
      await act(async () => {});
      expect(screen.getByRole('row', { name: /summer sounds/i })).toHaveTextContent('375');
      await act(async () => { await vi.advanceTimersByTimeAsync(60001); });
      const updated = screen.getByRole('row', { name: /summer sounds/i });
      expect(updated).toHaveTextContent('550');
      expect(updated).toHaveTextContent('420');
      expect(listAdminEvents).toHaveBeenCalledTimes(2);
      view.unmount();
      await act(async () => { await vi.advanceTimersByTimeAsync(60000); });
      expect(listAdminEvents).toHaveBeenCalledTimes(2);
    } finally {
      view.unmount();
      vi.useRealTimers();
    }
  });

  it('coalesces admin refreshes and ignores an outdated response', async () => {
    vi.useFakeTimers();
    let resolvePending;
    listAdminEvents
      .mockResolvedValueOnce(events)
      .mockReturnValueOnce(new Promise((resolve) => { resolvePending = resolve; }))
      .mockResolvedValueOnce([{ ...events[0], capacity: 550 }]);
    const view = renderManageEvents();
    try {
      await act(async () => {});
      await act(async () => { await vi.advanceTimersByTimeAsync(60001); });
      fireEvent(window, new Event('event-data-changed'));
      await act(async () => { await vi.advanceTimersByTimeAsync(120000); });
      expect(listAdminEvents).toHaveBeenCalledTimes(2);
      await act(async () => { resolvePending([{ ...events[0], capacity: 510 }]); });
      expect(screen.getByRole('row', { name: /summer sounds/i })).toHaveTextContent('550');
      expect(listAdminEvents).toHaveBeenCalledTimes(3);
    } finally {
      view.unmount();
      vi.useRealTimers();
    }
  });

  it('recovers the admin list after a polling error', async () => {
    vi.useFakeTimers();
    listAdminEvents
      .mockResolvedValueOnce(events)
      .mockRejectedValueOnce(new Error('Network unavailable'))
      .mockResolvedValueOnce(events);
    const view = renderManageEvents();
    try {
      await act(async () => {});
      await act(async () => { await vi.advanceTimersByTimeAsync(60001); });
      expect(screen.getByRole('alert')).toHaveTextContent(/network unavailable/i);
      await act(async () => { await vi.advanceTimersByTimeAsync(60000); });
      expect(screen.getByRole('row', { name: /summer sounds/i })).toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    } finally {
      view.unmount();
      vi.useRealTimers();
    }
  });

  it('offers edit, delete, and add seats actions for each event', async () => {
    renderManageEvents();

    const eventRow = await screen.findByRole('row', { name: /summer sounds/i });
    expect(
      screen.getByRole('link', { name: /create event/i }),
    ).toHaveAttribute('href', '/admin/events/new');
    expect(
      screen.getByRole('link', { name: /create event/i }),
    ).toHaveClass('tw-admin-control');
    expect(
      within(eventRow).getByRole('link', { name: /edit summer sounds/i }),
    ).toHaveAttribute('href', '/admin/events/12/edit');
    expect(
      within(eventRow).getByRole('button', { name: /delete summer sounds/i }),
    ).toBeEnabled();
    expect(
      within(eventRow).getByRole('button', { name: /add seats to summer sounds/i }),
    ).toBeEnabled();
  });

  it('shows the seat summary and capacity preview, and allows cancellation', async () => {
    const user = userEvent.setup();
    renderManageEvents();
    const eventRow = await screen.findByRole('row', { name: /summer sounds/i });

    await user.click(
      within(eventRow).getByRole('button', { name: /add seats to summer sounds/i }),
    );

    const dialog = screen.getByRole('dialog', {
      name: /add seats to summer sounds/i,
    });
    expect(dialog).toHaveTextContent('Current total capacity500');
    expect(dialog).toHaveTextContent('Tickets sold125');
    expect(dialog).toHaveTextContent('Available seats375');
    const input = within(dialog).getByRole('spinbutton', {
      name: /additional seats/i,
    });
    await user.type(input, '50');
    expect(dialog).toHaveTextContent('New total capacity550');

    await user.click(within(dialog).getByRole('button', { name: /cancel/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(addAdminEventSeats).not.toHaveBeenCalled();
  });

  it('rejects invalid additional seat counts without calling the API', async () => {
    const user = userEvent.setup();
    renderManageEvents();
    const eventRow = await screen.findByRole('row', { name: /summer sounds/i });

    await user.click(
      within(eventRow).getByRole('button', { name: /add seats to summer sounds/i }),
    );
    const dialog = screen.getByRole('dialog', {
      name: /add seats to summer sounds/i,
    });
    await user.type(
      within(dialog).getByRole('spinbutton', { name: /additional seats/i }),
      '1.5',
    );
    await user.click(within(dialog).getByRole('button', { name: /^add seats$/i }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      /positive whole number/i,
    );
    expect(addAdminEventSeats).not.toHaveBeenCalled();
  });

  it('adds seats once, shows loading, and refreshes the event list', async () => {
    const user = userEvent.setup();
    let resolveAddSeats;
    const updatedEvent = { ...events[0], capacity: 550 };
    listAdminEvents
      .mockResolvedValueOnce(events)
      .mockResolvedValueOnce([updatedEvent, events[1]]);
    addAdminEventSeats.mockReturnValue(
      new Promise((resolve) => {
        resolveAddSeats = resolve;
      }),
    );
    renderManageEvents();
    const eventRow = await screen.findByRole('row', { name: /summer sounds/i });

    await user.click(
      within(eventRow).getByRole('button', { name: /add seats to summer sounds/i }),
    );
    const dialog = screen.getByRole('dialog', {
      name: /add seats to summer sounds/i,
    });
    await user.type(
      within(dialog).getByRole('spinbutton', { name: /additional seats/i }),
      '50',
    );
    const addButton = within(dialog).getByRole('button', {
      name: /^add seats$/i,
    });
    await user.click(addButton);
    await user.click(addButton);

    expect(addButton).toBeDisabled();
    expect(addButton).toHaveTextContent(/adding/i);
    expect(addAdminEventSeats).toHaveBeenCalledOnce();
    expect(addAdminEventSeats).toHaveBeenCalledWith('12', 50);

    fireEvent(window, new Event('event-data-changed'));
    resolveAddSeats({ event: updatedEvent });

    const successToast = await screen.findByText(
      /50 seats added to summer sounds successfully/i,
    );
    expect(successToast).toBeVisible();
    expect(successToast).toHaveClass('manage-events__toast');
    expect(
      await screen.findByRole('row', { name: /summer sounds/i }),
    ).toHaveTextContent('550');
    expect(listAdminEvents).toHaveBeenCalledTimes(2);
  });

  it('shows the returned seat availability while the refreshed list is loading', async () => {
    const user = userEvent.setup();
    const updatedEvent = { ...events[0], capacity: 550 };
    listAdminEvents
      .mockResolvedValueOnce(events)
      .mockReturnValueOnce(new Promise(() => {}));
    addAdminEventSeats.mockResolvedValueOnce({ event: updatedEvent });
    renderManageEvents();
    const eventRow = await screen.findByRole('row', { name: /summer sounds/i });

    await user.click(within(eventRow).getByRole('button', { name: /add seats to summer sounds/i }));
    const dialog = screen.getByRole('dialog', { name: /add seats to summer sounds/i });
    await user.type(within(dialog).getByRole('spinbutton', { name: /additional seats/i }), '50');
    await user.click(within(dialog).getByRole('button', { name: /^add seats$/i }));

    expect(await screen.findByRole('row', { name: /summer sounds/i })).toHaveTextContent('550');
    expect(listAdminEvents).toHaveBeenCalledTimes(2);
  });

  it('keeps the add seats dialog open and displays API errors', async () => {
    const user = userEvent.setup();
    addAdminEventSeats.mockRejectedValueOnce(new Error('Service unavailable'));
    renderManageEvents();
    const eventRow = await screen.findByRole('row', { name: /summer sounds/i });

    await user.click(
      within(eventRow).getByRole('button', { name: /add seats to summer sounds/i }),
    );
    const dialog = screen.getByRole('dialog', {
      name: /add seats to summer sounds/i,
    });
    await user.type(
      within(dialog).getByRole('spinbutton', { name: /additional seats/i }),
      '50',
    );
    await user.click(
      within(dialog).getByRole('button', { name: /^add seats$/i }),
    );

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      /service unavailable/i,
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(listAdminEvents).toHaveBeenCalledOnce();
  });

  it('offers re-login when the add seats request has an expired session', async () => {
    const user = userEvent.setup();
    const unauthorizedError = new Error('Unauthorized');
    unauthorizedError.status = 401;
    addAdminEventSeats.mockRejectedValueOnce(unauthorizedError);
    renderManageEvents();
    const eventRow = await screen.findByRole('row', { name: /summer sounds/i });

    await user.click(
      within(eventRow).getByRole('button', { name: /add seats to summer sounds/i }),
    );
    const dialog = screen.getByRole('dialog', {
      name: /add seats to summer sounds/i,
    });
    await user.type(
      within(dialog).getByRole('spinbutton', { name: /additional seats/i }),
      '50',
    );
    await user.click(
      within(dialog).getByRole('button', { name: /^add seats$/i }),
    );

    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent(/session.*log in again/i);
    expect(
      within(alert).getByRole('link', { name: /log in again/i }),
    ).toHaveAttribute('href', '/login');
  });

  it('shows an event-specific confirmation and does not delete when cancelled', async () => {
    const user = userEvent.setup();
    renderManageEvents();
    const eventRow = await screen.findByRole('row', { name: /summer sounds/i });

    await user.click(
      within(eventRow).getByRole('button', { name: /delete summer sounds/i }),
    );

    const dialog = screen.getByRole('dialog', { name: /delete event/i });
    expect(dialog).toHaveTextContent('Summer Sounds');
    expect(dialog).toHaveTextContent(/existing bookings will be kept/i);
    await user.click(within(dialog).getByRole('button', { name: /cancel/i }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(deleteAdminEvent).not.toHaveBeenCalled();
  });

  it('deletes after confirmation, prevents duplicate requests, and refreshes the list', async () => {
    const user = userEvent.setup();
    let resolveDelete;
    listAdminEvents
      .mockResolvedValueOnce(events)
      .mockResolvedValueOnce([events[1]]);
    deleteAdminEvent.mockReturnValue(
      new Promise((resolve) => {
        resolveDelete = resolve;
      }),
    );
    renderManageEvents();
    const eventRow = await screen.findByRole('row', { name: /summer sounds/i });

    await user.click(
      within(eventRow).getByRole('button', { name: /delete summer sounds/i }),
    );
    const confirmButton = within(
      screen.getByRole('dialog', { name: /delete event/i }),
    ).getByRole('button', { name: /confirm delete/i });
    await user.click(confirmButton);

    expect(confirmButton).toBeDisabled();
    expect(confirmButton).toHaveTextContent(/deleting/i);
    expect(deleteAdminEvent).toHaveBeenCalledOnce();
    expect(deleteAdminEvent).toHaveBeenCalledWith('12');

    resolveDelete();

    expect(
      await screen.findByText(/summer sounds was deleted successfully/i),
    ).toBeVisible();
    expect(await screen.findByRole('row', { name: /comedy night/i })).toBeVisible();
    expect(
      screen.queryByRole('row', { name: /summer sounds/i }),
    ).not.toBeInTheDocument();
    expect(listAdminEvents).toHaveBeenCalledTimes(2);
  });

  it('automatically dismisses delete success messages after seven seconds', async () => {
    vi.useFakeTimers();
    const view = renderManageEvents();

    try {
      await act(async () => {
        await Promise.resolve();
        await Promise.resolve();
      });

      fireEvent.click(
        screen.getByRole('button', { name: /delete summer sounds/i }),
      );
      fireEvent.click(
        screen.getByRole('button', { name: /confirm delete/i }),
      );

      await act(async () => {
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();
      });
      expect(
        screen.getByText('Summer Sounds was deleted successfully.'),
      ).toBeVisible();

      await act(async () => {
        vi.advanceTimersByTime(7000);
      });
      expect(
        screen.queryByText('Summer Sounds was deleted successfully.'),
      ).not.toBeInTheDocument();
    } finally {
      view.unmount();
      vi.useRealTimers();
    }
  });

  it('keeps the confirmation open and displays API errors', async () => {
    const user = userEvent.setup();
    deleteAdminEvent.mockRejectedValueOnce(new Error('Service unavailable'));
    renderManageEvents();
    const eventRow = await screen.findByRole('row', { name: /summer sounds/i });

    await user.click(
      within(eventRow).getByRole('button', { name: /delete summer sounds/i }),
    );
    const dialog = screen.getByRole('dialog', { name: /delete event/i });
    await user.click(
      within(dialog).getByRole('button', { name: /confirm delete/i }),
    );

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      /service unavailable/i,
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(listAdminEvents).toHaveBeenCalledOnce();
  });

  it('shows a loading state while retrieving events', () => {
    listAdminEvents.mockReturnValue(new Promise(() => {}));
    renderManageEvents();

    expect(screen.getByRole('status')).toHaveTextContent(/loading events/i);
  });

  it('shows an empty state when no events exist', async () => {
    listAdminEvents.mockResolvedValue([]);
    renderManageEvents();

    expect(await screen.findByText(/no events have been added yet/i)).toBeVisible();
    expect(
      screen.getByRole('link', { name: /create your first event/i }),
    ).toHaveAttribute('href', '/admin/events/new');
  });

  it('shows an API error and offers a retry', async () => {
    const user = userEvent.setup();
    listAdminEvents.mockRejectedValueOnce(new Error('Service unavailable'));
    renderManageEvents();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /service unavailable/i,
    );
    listAdminEvents.mockResolvedValueOnce(events);
    await user.click(screen.getByRole('button', { name: /retry/i }));

    expect(await screen.findByRole('table')).toBeInTheDocument();
  });

  it('automatically dismisses success messages after seven seconds', async () => {
    vi.useFakeTimers();
    const view = renderManageEvents([
      {
        pathname: '/admin/events',
        state: { success: 'Event updated successfully.' },
      },
    ]);

    try {
      expect(screen.getByText('Event updated successfully.')).toBeVisible();

      await act(async () => {
        vi.advanceTimersByTime(7000);
      });

      expect(
        screen.queryByText('Event updated successfully.'),
      ).not.toBeInTheDocument();
    } finally {
      view.unmount();
      vi.useRealTimers();
    }
  });

  it('shows event creation success in a bottom-right toast', () => {
    renderManageEvents([
      {
        pathname: '/admin/events',
        state: { success: 'Event created successfully.' },
      },
    ]);

    const toast = screen.getByText('Event created successfully.');
    expect(toast).toHaveTextContent('Event created successfully.');
    expect(toast).toHaveClass('manage-events__toast');
  });

  it('searches by event name or event code', async () => {
    const user = userEvent.setup();
    renderManageEvents();

    await screen.findByRole('table');
    const search = screen.getByRole('searchbox', { name: /search events/i });

    await user.type(search, 'Summer');
    expect(screen.getByRole('row', { name: /summer sounds/i })).toBeVisible();
    expect(
      screen.queryByRole('row', { name: /comedy night/i }),
    ).not.toBeInTheDocument();

    await user.clear(search);
    await user.type(search, 'EVT-000023');
    expect(screen.getByRole('row', { name: /comedy night/i })).toBeVisible();
    expect(
      screen.queryByRole('row', { name: /summer sounds/i }),
    ).not.toBeInTheDocument();
  });

  it('filters events by category', async () => {
    const user = userEvent.setup();
    renderManageEvents();

    await screen.findByRole('table');
    await user.selectOptions(screen.getByLabelText(/category/i), 'Music');

    expect(screen.getByRole('row', { name: /summer sounds/i })).toBeVisible();
    expect(
      screen.queryByRole('row', { name: /comedy night/i }),
    ).not.toBeInTheDocument();
  });

  it('uses the uncategorized fallback when the API has no category field', async () => {
    const user = userEvent.setup();
    listAdminEvents.mockResolvedValueOnce([
      { ...events[0], category: undefined },
    ]);
    renderManageEvents();

    await screen.findByRole('table');
    expect(screen.getByRole('row', { name: /summer sounds/i })).toHaveTextContent(
      'Uncategorized',
    );
    await user.selectOptions(screen.getByLabelText(/category/i), 'Uncategorized');
    expect(screen.getByRole('row', { name: /summer sounds/i })).toBeVisible();
  });

  it('shows a no-results state when search and category filters have no match', async () => {
    const user = userEvent.setup();
    renderManageEvents();

    await screen.findByRole('table');
    await user.type(
      screen.getByRole('searchbox', { name: /search events/i }),
      'No matching event',
    );

    expect(await screen.findByText(/no events match your filters/i)).toBeVisible();
  });
});
