// Tests event creation submission, duplicate handling, failure feedback, and redirect.
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CreateEvent from '../pages/admin/CreateEvent.jsx';
import {
  createAdminEvent,
  uploadAdminEventPoster,
} from '../services/eventService.js';
import { ApiError } from '../services/apiClient.js';

vi.mock('../services/eventService.js', () => ({
  createAdminEvent: vi.fn(),
  uploadAdminEventPoster: vi.fn(),
}));

function LocationState() {
  const location = useLocation();
  return (
    <output data-testid="location-state">
      {location.pathname} {location.state?.success}
    </output>
  );
}

function renderCreateEvent() {
  return render(
    <MemoryRouter initialEntries={['/admin/events/new']}>
      <Routes>
        <Route element={<CreateEvent />} path="/admin/events/new" />
        <Route element={<h1>Manage Events</h1>} path="/admin/events" />
      </Routes>
      <LocationState />
    </MemoryRouter>,
  );
}

async function fillValidForm(user) {
  await user.type(screen.getByLabelText(/event code/i), 'SUMMER-2035');
  await user.type(screen.getByLabelText(/event name/i), 'Summer Festival');
  await user.type(screen.getByLabelText(/venue/i), 'Central Park');
  await user.selectOptions(screen.getByLabelText(/category/i), 'Festival');
  await user.type(screen.getByLabelText(/description/i), 'An outdoor festival.');
  fireEvent.change(screen.getByLabelText(/start date and time/i), {
    target: { value: '2035-07-01T10:00' },
  });
  fireEvent.change(screen.getByLabelText(/end date and time/i), {
    target: { value: '2035-07-01T13:00' },
  });
  await user.type(screen.getByLabelText(/ticket price/i), '25.50');
  await user.type(screen.getByLabelText(/number of seats available/i), '250');
}

describe('CreateEvent', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('creates an event and navigates to Manage Events with success feedback', async () => {
    const user = userEvent.setup();
    createAdminEvent.mockResolvedValue({
      event: { id: '12', title: 'Summer Festival' },
    });
    renderCreateEvent();
    const backLink = screen.getByRole('link', {
      name: /back to manage events/i,
    });
    expect(backLink).toHaveAttribute('href', '/admin/events');
    expect(backLink.querySelector('svg')).toBeInTheDocument();
    await fillValidForm(user);

    await user.click(screen.getByRole('button', { name: /create event/i }));

    expect(await screen.findByRole('heading', { name: /manage events/i })).toBeVisible();
    expect(screen.getByTestId('location-state')).toHaveTextContent(
      '/admin/events Event created successfully.',
    );
    expect(createAdminEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        eventCode: 'SUMMER-2035',
        title: 'Summer Festival',
        venue: 'Central Park',
        category: 'Festival',
        description: 'An outdoor festival.',
        ticketPrice: 25.5,
        capacity: 250,
        isPublished: true,
      }),
    );
  }, 15000);

  it('shows duplicate event code errors on the code field', async () => {
    const user = userEvent.setup();
    createAdminEvent.mockRejectedValue(
      new ApiError('Event code already exists', 409),
    );
    renderCreateEvent();
    await fillValidForm(user);

    await user.click(screen.getByRole('button', { name: /create event/i }));

    expect(await screen.findByText(/event code already exists/i)).toBeVisible();
  });

  it('shows API failures without navigating away', async () => {
    const user = userEvent.setup();
    createAdminEvent.mockRejectedValue(new Error('Service unavailable'));
    renderCreateEvent();
    await fillValidForm(user);

    await user.click(screen.getByRole('button', { name: /create event/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /service unavailable/i,
    );
    expect(screen.queryByRole('heading', { name: /manage events/i })).toBeNull();
  });

  it('uploads the selected poster before creating the event', async () => {
    const user = userEvent.setup();
    const OriginalURL = URL;
    class URLWithObjectUrls extends OriginalURL {}
    URLWithObjectUrls.createObjectURL = vi
      .fn()
      .mockReturnValue('blob:poster');
    URLWithObjectUrls.revokeObjectURL = vi.fn();
    const poster = {
      url: 'https://res.cloudinary.com/demo/image/upload/events/poster.jpg',
      publicId: 'events/poster',
    };
    vi.stubGlobal('URL', URLWithObjectUrls);
    uploadAdminEventPoster.mockResolvedValue({ poster });
    createAdminEvent.mockResolvedValue({ event: { id: '12' } });
    renderCreateEvent();
    await fillValidForm(user);
    const file = new File(['poster'], 'poster.jpg', { type: 'image/jpeg' });
    await user.upload(screen.getByLabelText(/event poster image/i), file);
    await user.click(screen.getByRole('button', { name: /create event/i }));

    expect(await screen.findByRole('heading', { name: /manage events/i })).toBeVisible();
    expect(uploadAdminEventPoster).toHaveBeenCalledWith(file);
    expect(createAdminEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        posterUrl: poster.url,
        posterPublicId: poster.publicId,
      }),
    );
  });

  it('shows the backend configuration message when poster storage is unavailable', async () => {
    const user = userEvent.setup();
    const OriginalURL = URL;
    class URLWithObjectUrls extends OriginalURL {}
    URLWithObjectUrls.createObjectURL = vi
      .fn()
      .mockReturnValue('blob:poster');
    URLWithObjectUrls.revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', URLWithObjectUrls);
    uploadAdminEventPoster.mockRejectedValue(
      new ApiError(
        'Poster uploads are unavailable. Configure CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET on the backend.',
        503,
      ),
    );
    renderCreateEvent();
    await fillValidForm(user);
    await user.upload(
      screen.getByLabelText(/event poster image/i),
      new File(['poster'], 'poster.jpg', { type: 'image/jpeg' }),
    );
    await user.click(screen.getByRole('button', { name: /create event/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /configure CLOUDINARY_CLOUD_NAME/i,
    );
    expect(createAdminEvent).not.toHaveBeenCalled();
  });

  it('prevents duplicate submissions while the request is pending', async () => {
    const user = userEvent.setup();
    let resolveCreate;
    createAdminEvent.mockReturnValue(
      new Promise((resolve) => {
        resolveCreate = resolve;
      }),
    );
    renderCreateEvent();
    await fillValidForm(user);

    const submitButton = screen.getByRole('button', { name: /create event/i });
    await user.click(submitButton);
    expect(submitButton).toBeDisabled();
    await user.click(submitButton);
    expect(createAdminEvent).toHaveBeenCalledOnce();

    resolveCreate({ event: { id: '12' } });
    expect(await screen.findByRole('heading', { name: /manage events/i })).toBeVisible();
  });
});
