// Tests Manage Events loading, filtering, empty/error states, and table actions.
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ManageEvents from '../pages/admin/ManageEvents.jsx';
import { listAdminEvents } from '../services/eventService.js';

vi.mock('../services/eventService.js', () => ({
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

function renderManageEvents() {
  return render(
    <MemoryRouter>
      <ManageEvents />
    </MemoryRouter>,
  );
}

describe('ManageEvents', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listAdminEvents.mockResolvedValue(events);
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
      'Ticket Price',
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
    expect(eventRow).toHaveTextContent('45.00');
    expect(eventRow).toHaveTextContent('500');
    expect(eventRow).toHaveTextContent('375');
    expect(eventRow).toHaveTextContent(/published/i);
    expect(eventRow).toHaveTextContent(/available/i);
  });

  it('offers create and disabled future edit, delete, and seat actions', async () => {
    renderManageEvents();

    const eventRow = await screen.findByRole('row', { name: /summer sounds/i });
    expect(
      screen.getByRole('link', { name: /create event/i }),
    ).toHaveAttribute('href', '/admin/events/new');
    expect(
      within(eventRow).getByRole('button', { name: /edit summer sounds/i }),
    ).toBeDisabled();
    expect(
      within(eventRow).getByRole('button', { name: /delete summer sounds/i }),
    ).toBeDisabled();
    expect(
      within(eventRow).getByRole('button', { name: /add seats to summer sounds/i }),
    ).toBeDisabled();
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
