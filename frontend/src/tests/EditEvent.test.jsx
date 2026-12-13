// Tests loading and updating an existing event through the reusable form.
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import EditEvent from '../pages/admin/EditEvent.jsx';
import ManageEvents from '../pages/admin/ManageEvents.jsx';
import {
  listAdminEvents,
  uploadAdminEventPoster,
  updateAdminEvent,
} from '../services/eventService.js';
import { ApiError } from '../services/apiClient.js';

vi.mock('../services/eventService.js', () => ({
  listAdminEvents: vi.fn(),
  uploadAdminEventPoster: vi.fn(),
  updateAdminEvent: vi.fn(),
}));

const event = {
  id: '12',
  event_code: 'SUMMER-2035',
  title: 'Summer Festival',
  venue: 'Central Park',
  category: 'Festival',
  description: 'An outdoor festival.',
  starts_at: '2035-07-01T10:00:00.000Z',
  ends_at: '2035-07-01T13:00:00.000Z',
  ticket_price: '25.50',
  capacity: 250,
  tickets_sold: 100,
};

function LocationState() {
  const location = useLocation();
  return (
    <output data-testid="location-state">
      {location.pathname} {location.state?.success}
    </output>
  );
}

function renderEditEvent() {
  return render(
    <MemoryRouter initialEntries={['/admin/events/12/edit']}>
      <Routes>
        <Route element={<EditEvent />} path="/admin/events/:eventId/edit" />
        <Route element={<ManageEvents />} path="/admin/events" />
      </Routes>
      <LocationState />
    </MemoryRouter>,
  );
}

describe('EditEvent', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listAdminEvents.mockResolvedValue([event]);
    updateAdminEvent.mockResolvedValue({ event });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('loads the selected event into the reusable form and saves changes', async () => {
    const user = userEvent.setup();
    const updatedEvent = {
      ...event,
      title: 'Summer Music Fest',
      venue: 'Lakeside Stage',
      category: 'Music',
      description: 'Live music outdoors.',
      starts_at: new Date('2035-07-02T10:00').toISOString(),
      ends_at: new Date('2035-07-02T13:00').toISOString(),
      ticket_price: '30.75',
      capacity: 300,
    };
    listAdminEvents
      .mockResolvedValueOnce([event])
      .mockResolvedValueOnce([updatedEvent]);
    updateAdminEvent.mockResolvedValueOnce({ event: updatedEvent });
    renderEditEvent();

    expect(await screen.findByDisplayValue('Summer Festival')).toBeVisible();
    expect(screen.getByDisplayValue('SUMMER-2035')).toBeVisible();
    expect(screen.getByDisplayValue('An outdoor festival.')).toBeVisible();
    expect(screen.getByDisplayValue('Central Park')).toBeVisible();
    expect(screen.getByDisplayValue('25.50')).toBeVisible();
    expect(screen.getByDisplayValue('250')).toBeVisible();

    await user.clear(screen.getByLabelText(/event name/i));
    await user.type(screen.getByLabelText(/event name/i), 'Summer Music Fest');
    await user.clear(screen.getByLabelText(/venue/i));
    await user.type(screen.getByLabelText(/venue/i), 'Lakeside Stage');
    await user.selectOptions(screen.getByLabelText(/category/i), 'Music');
    await user.clear(screen.getByLabelText(/description/i));
    await user.type(screen.getByLabelText(/description/i), 'Live music outdoors.');
    fireEvent.change(screen.getByLabelText(/start date and time/i), {
      target: { value: '2035-07-02T10:00' },
    });
    fireEvent.change(screen.getByLabelText(/end date and time/i), {
      target: { value: '2035-07-02T13:00' },
    });
    await user.clear(screen.getByLabelText(/ticket price/i));
    await user.type(screen.getByLabelText(/ticket price/i), '30.75');
    await user.clear(screen.getByLabelText(/number of seats available/i));
    await user.type(screen.getByLabelText(/number of seats available/i), '300');
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    expect(updateAdminEvent).toHaveBeenCalledWith(
      '12',
      expect.objectContaining({
        eventCode: 'SUMMER-2035',
        title: 'Summer Music Fest',
        venue: 'Lakeside Stage',
        category: 'Music',
        description: 'Live music outdoors.',
        startsAt: new Date('2035-07-02T10:00').toISOString(),
        endsAt: new Date('2035-07-02T13:00').toISOString(),
        ticketPrice: 30.75,
        capacity: 300,
      }),
    );
    const updatedRow = await screen.findByRole('row', {
      name: /summer music fest/i,
    });
    expect(updatedRow).toHaveTextContent('Lakeside Stage');
    expect(updatedRow).toHaveTextContent('Music');
    expect(updatedRow).toHaveTextContent('₹30.75');
    expect(updatedRow).toHaveTextContent('300');
    expect(screen.getByTestId('location-state')).toHaveTextContent(
      '/admin/events Event updated successfully.',
    );
    expect(listAdminEvents).toHaveBeenCalledTimes(2);
  }, 15000);

  it('shows loading and handles event loading failures', async () => {
    listAdminEvents.mockRejectedValueOnce(new Error('Service unavailable'));
    renderEditEvent();

    expect(screen.getByText(/loading event/i)).toBeVisible();
    expect(await screen.findByRole('alert')).toHaveTextContent(/service unavailable/i);
  });

  it('uploads a replacement poster and saves its Cloudinary reference', async () => {
    const user = userEvent.setup();
    const OriginalURL = URL;
    class URLWithObjectUrls extends OriginalURL {}
    URLWithObjectUrls.createObjectURL = vi
      .fn()
      .mockReturnValue('blob:replacement-poster');
    URLWithObjectUrls.revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', URLWithObjectUrls);
    const currentPoster = {
      ...event,
      poster_url: 'https://res.cloudinary.com/demo/image/upload/events/old.jpg',
      poster_public_id: 'events/old',
    };
    const replacement = {
      url: 'https://res.cloudinary.com/demo/image/upload/events/new.jpg',
      publicId: 'events/new',
    };
    listAdminEvents.mockResolvedValueOnce([currentPoster]);
    uploadAdminEventPoster.mockResolvedValue({ poster: replacement });
    updateAdminEvent.mockResolvedValue({ event: currentPoster });
    renderEditEvent();

    await screen.findByDisplayValue('Summer Festival');
    expect(screen.getByRole('img', { name: /poster preview/i })).toHaveAttribute(
      'src',
      currentPoster.poster_url,
    );
    const file = new File(['replacement'], 'new.webp', {
      type: 'image/webp',
    });
    await user.upload(screen.getByLabelText(/event poster image/i), file);
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    expect(uploadAdminEventPoster).toHaveBeenCalledWith(file);
    expect(updateAdminEvent).toHaveBeenCalledWith(
      '12',
      expect.objectContaining({
        posterUrl: replacement.url,
        posterPublicId: replacement.publicId,
      }),
    );
  });

  it('clears the stored poster reference when removing the current image', async () => {
    const user = userEvent.setup();
    const currentPoster = {
      ...event,
      poster_url: 'https://res.cloudinary.com/demo/image/upload/events/old.jpg',
      poster_public_id: 'events/old',
    };
    listAdminEvents.mockResolvedValueOnce([currentPoster]);
    renderEditEvent();

    await screen.findByDisplayValue('Summer Festival');
    await user.click(screen.getByRole('button', { name: /remove poster/i }));
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    expect(updateAdminEvent).toHaveBeenCalledWith(
      '12',
      expect.objectContaining({ posterUrl: null, posterPublicId: null }),
    );
  });

  it('shows frontend validation errors and does not submit invalid values', async () => {
    const user = userEvent.setup();
    renderEditEvent();
    await screen.findByDisplayValue('Summer Festival');
    await user.clear(screen.getByLabelText(/number of seats available/i));
    await user.type(screen.getByLabelText(/number of seats available/i), '0');
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    expect(await screen.findByText(/seat count must be a positive whole number/i)).toBeVisible();
    expect(updateAdminEvent).not.toHaveBeenCalled();
  });

  it('surfaces capacity conflicts and other update API failures', async () => {
    const user = userEvent.setup();
    updateAdminEvent.mockRejectedValueOnce(
      new ApiError('Capacity cannot be lower than tickets already sold', 409),
    );
    renderEditEvent();
    await screen.findByDisplayValue('Summer Festival');
    await user.clear(screen.getByLabelText(/number of seats available/i));
    await user.type(screen.getByLabelText(/number of seats available/i), '50');
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /capacity cannot be lower than tickets already sold/i,
    );
    expect(screen.queryByRole('heading', { name: /manage events/i })).toBeNull();
  });
});
