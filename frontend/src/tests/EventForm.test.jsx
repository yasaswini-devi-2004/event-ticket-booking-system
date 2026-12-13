// Tests event form rendering, client validation, and server duplicate-code errors.
import {
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import EventForm from '../components/admin/EventForm.jsx';
import { ApiError } from '../services/apiClient.js';

function renderForm(onSubmit = vi.fn()) {
  render(
    <MemoryRouter>
      <EventForm onSubmit={onSubmit} />
    </MemoryRouter>,
  );
  return onSubmit;
}

async function fillValidForm(user) {
  await user.type(screen.getByLabelText(/event code/i), 'SUMMER-2035');
  await user.type(screen.getByLabelText(/event name/i), 'Summer Festival');
  await user.type(screen.getByLabelText(/venue/i), 'Central Park');
  await user.selectOptions(screen.getByLabelText(/category/i), 'Festival');
  fireEvent.change(screen.getByLabelText(/start date and time/i), {
    target: { value: '2035-07-01T10:00' },
  });
  fireEvent.change(screen.getByLabelText(/end date and time/i), {
    target: { value: '2035-07-01T13:00' },
  });
  await user.type(screen.getByLabelText(/ticket price/i), '25.50');
  await user.type(screen.getByLabelText(/number of seats available/i), '250');
}

describe('EventForm', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders all schema-backed fields and category options', () => {
    renderForm();

    expect(screen.getByRole('form', { name: /create event/i })).toHaveClass(
      'tw-admin-surface',
    );
    expect(
      screen.getByRole('button', { name: /create event/i }),
    ).toHaveClass('tw-admin-control');

    for (const label of [
      /event code/i,
      /event name/i,
      /venue/i,
      /category/i,
      /description/i,
      /start date and time/i,
      /end date and time/i,
      /ticket price/i,
      /number of seats available/i,
    ]) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
    expect(
      screen.getByRole('option', { name: 'Festival' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Skit' })).toBeInTheDocument();
    expect(
      screen.getByRole('option', { name: 'Workshops' }),
    ).toBeInTheDocument();
  });

  it('opens an analog clock and applies a selected time', async () => {
    const user = userEvent.setup();
    renderForm();
    const startInput = screen.getByLabelText(/start date and time/i);

    await user.click(screen.getByRole('button', { name: /open start time picker/i }));

    const clock = screen.getByRole('dialog', { name: /choose start time/i });
    expect(within(clock).getByRole('group', { name: /select hour/i })).toBeVisible();
    await user.click(within(clock).getByRole('button', { name: '10 hours' }));
    await user.click(within(clock).getByRole('button', { name: '30 minutes' }));
    await user.click(within(clock).getByRole('button', { name: 'PM' }));
    await user.click(within(clock).getByRole('button', { name: /done/i }));

    expect(startInput.value).toMatch(/T22:30$/);
  });

  it('shows field-specific errors for missing required fields', async () => {
    const user = userEvent.setup();
    const onSubmit = renderForm();

    await user.click(screen.getByRole('button', { name: /create event/i }));

    expect(await screen.findByText(/event code is required/i)).toBeVisible();
    expect(screen.getByText(/event name is required/i)).toBeVisible();
    expect(screen.getByText(/venue is required/i)).toBeVisible();
    expect(screen.getByText(/category is required/i)).toBeVisible();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('rejects a negative ticket price', async () => {
    const user = userEvent.setup();
    renderForm();
    await fillValidForm(user);
    fireEvent.change(screen.getByLabelText(/ticket price/i), {
      target: { value: '-1' },
    });

    await user.click(screen.getByRole('button', { name: /create event/i }));

    expect(
      await screen.findByText(/ticket price must be zero or greater/i),
    ).toBeVisible();
  });

  it('rejects a non-positive or fractional seat count', async () => {
    const user = userEvent.setup();
    renderForm();
    await fillValidForm(user);
    fireEvent.change(screen.getByLabelText(/number of seats available/i), {
      target: { value: '2.5' },
    });

    await user.click(screen.getByRole('button', { name: /create event/i }));

    expect(
      await screen.findByText(/seat count must be a positive whole number/i),
    ).toBeVisible();
  });

  it('rejects an event start date in the past', async () => {
    const user = userEvent.setup();
    renderForm();
    await fillValidForm(user);
    fireEvent.change(screen.getByLabelText(/start date and time/i), {
      target: { value: '2000-01-01T10:00' },
    });

    await user.click(screen.getByRole('button', { name: /create event/i }));

    expect(
      await screen.findByText(/event start must be in the future/i),
    ).toBeVisible();
  });

  it('shows duplicate event code errors on the event code field', async () => {
    const user = userEvent.setup();
    const onSubmit = vi
      .fn()
      .mockRejectedValue(new ApiError('Event code already exists', 409));
    renderForm(onSubmit);
    await fillValidForm(user);

    await user.click(screen.getByRole('button', { name: /create event/i }));

    expect(await screen.findByText(/event code already exists/i)).toBeVisible();
    expect(screen.getByLabelText(/event code/i)).toHaveAttribute(
      'aria-invalid',
      'true',
    );
  });

  it('previews, replaces, and removes a selected poster image', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('URL', {
      ...URL,
      createObjectURL: vi
        .fn()
        .mockReturnValueOnce('blob:first-poster')
        .mockReturnValueOnce('blob:replacement-poster'),
      revokeObjectURL: vi.fn(),
    });
    const onSubmit = renderForm();
    const imageInput = screen.getByLabelText(/event poster image/i);
    const firstPoster = new File(['first'], 'first.webp', {
      type: 'image/webp',
    });
    const replacementPoster = new File(['replacement'], 'replacement.png', {
      type: 'image/png',
    });

    await user.upload(imageInput, firstPoster);
    expect(screen.getByRole('img', { name: /poster preview/i })).toHaveAttribute(
      'src',
      'blob:first-poster',
    );

    await user.upload(imageInput, replacementPoster);
    expect(screen.getByRole('img', { name: /poster preview/i })).toHaveAttribute(
      'src',
      'blob:replacement-poster',
    );

    await user.click(screen.getByRole('button', { name: /remove poster/i }));
    expect(screen.queryByRole('img', { name: /poster preview/i })).toBeNull();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('rejects unsupported poster formats', async () => {
    const user = userEvent.setup();
    renderForm();

    await user.upload(
      screen.getByLabelText(/event poster image/i),
      new File(['animation'], 'poster.gif', { type: 'image/gif' }),
    );

    expect(
      await screen.findByText(/jpg, jpeg, png, or webp/i),
    ).toBeVisible();
    await user.click(screen.getByRole('button', { name: /create event/i }));
    expect(screen.getByText(/jpg, jpeg, png, or webp/i)).toBeVisible();
    expect(screen.queryByRole('img', { name: /poster preview/i })).toBeNull();
  });

  it('rejects poster files larger than 5 MB', async () => {
    const user = userEvent.setup();
    renderForm();

    await user.upload(
      screen.getByLabelText(/event poster image/i),
      new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'poster.jpg', {
        type: 'image/jpeg',
      }),
    );

    expect(await screen.findByText(/5 MB or smaller/i)).toBeVisible();
    expect(screen.queryByRole('img', { name: /poster preview/i })).toBeNull();
  });

  it('shows the existing poster while editing and passes its removal request', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(
      <MemoryRouter>
        <EventForm
          initialValues={{
            poster_url: 'https://res.cloudinary.com/demo/poster.jpg',
            poster_public_id: 'events/poster',
          }}
          onSubmit={onSubmit}
        />
      </MemoryRouter>,
    );

    expect(screen.getByRole('img', { name: /poster preview/i })).toHaveAttribute(
      'src',
      'https://res.cloudinary.com/demo/poster.jpg',
    );
    await user.click(screen.getByRole('button', { name: /remove poster/i }));
    await fillValidForm(user);
    await user.click(screen.getByRole('button', { name: /create event/i }));

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ removePoster: true }),
    );
  });

  it('preserves the current poster when no replacement or removal is selected', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(
      <MemoryRouter>
        <EventForm
          initialValues={{
            poster_url: 'https://res.cloudinary.com/demo/image/upload/events/poster.jpg',
            poster_public_id: 'events/poster',
          }}
          onSubmit={onSubmit}
        />
      </MemoryRouter>,
    );

    await fillValidForm(user);
    await user.click(screen.getByRole('button', { name: /create event/i }));

    expect(onSubmit).toHaveBeenCalledWith(
      expect.not.objectContaining({
        posterFile: expect.anything(),
        removePoster: true,
      }),
    );
  });
});
