// Provides a controlled and reusable event form for create and edit workflows.
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import './EventForm.css';

const EVENT_CATEGORIES = [
  'Music',
  'Comedy',
  'Sports',
  'Theatre',
  'Festival',
  'Skit',
  'Workshops',
  'Other',
];
const MAX_POSTER_BYTES = 5 * 1024 * 1024;
const POSTER_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

const EMPTY_VALUES = {
  eventCode: '',
  title: '',
  venue: '',
  category: '',
  description: '',
  startsAt: '',
  endsAt: '',
  ticketPrice: '',
  capacity: '',
};

function toLocalDateTime(value) {
  if (!value) {
    return '';
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}

function getClockSelection(value) {
  const [hourValue, minuteValue] = (value.split('T')[1] || '00:00').split(':');
  const hour24 = Number(hourValue);
  return {
    hour: hour24 % 12 || 12,
    minute: Number(minuteValue) || 0,
    period: hour24 >= 12 ? 'PM' : 'AM',
  };
}

function getLocalDate(value) {
  if (value) {
    return value.split('T')[0];
  }

  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
}

function DatePickerButton({ name, value, onChange }) {
  const dateInput = useRef(null);
  const openDatePicker = () => {
    if (typeof dateInput.current?.showPicker === 'function') {
      dateInput.current.showPicker();
    } else {
      dateInput.current?.click();
    }
  };

  return (
    <div className="event-form__calendar-picker">
      <input
        aria-hidden="true"
        onChange={(event) => {
          const date = event.target.value;
          const time = value.split('T')[1] || '00:00';
          onChange(date ? `${date}T${time}` : '');
        }}
        ref={dateInput}
        tabIndex={-1}
        type="date"
        value={value.split('T')[0] || ''}
      />
      <button
        aria-label={`Open ${name} date picker`}
        className="event-form__calendar-button"
        onClick={openDatePicker}
        type="button"
      >
        <svg
          aria-hidden="true"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          viewBox="0 0 24 24"
        >
          <rect height="16" rx="2" width="17" x="3.5" y="5" />
          <path d="M8 3v4m8-4v4M4 10h16" />
        </svg>
      </button>
    </div>
  );
}

function ClockTimePicker({ name, value, onChange }) {
  const [isOpen, setIsOpen] = useState(false);
  const [clockPart, setClockPart] = useState('hour');
  const [selection, setSelection] = useState(() => getClockSelection(value));
  const pickerRef = useRef(null);
  const pickerId = `clock-picker-${name}`;
  const options =
    clockPart === 'hour'
      ? Array.from({ length: 12 }, (_, index) => index + 1)
      : Array.from({ length: 12 }, (_, index) => index * 5);
  const handIndex =
    clockPart === 'hour'
      ? selection.hour % 12
      : Math.round(selection.minute / 5) % 12;

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    const closeOnOutsideClick = (event) => {
      if (!pickerRef.current?.contains(event.target)) {
        setIsOpen(false);
      }
    };
    window.addEventListener('pointerdown', closeOnOutsideClick);
    return () => window.removeEventListener('pointerdown', closeOnOutsideClick);
  }, [isOpen]);

  const openPicker = () => {
    if (isOpen) {
      setIsOpen(false);
      return;
    }
    setSelection(getClockSelection(value));
    setClockPart('hour');
    setIsOpen(true);
  };

  const applySelection = () => {
    const hour24 =
      (selection.hour % 12) + (selection.period === 'PM' ? 12 : 0);
    const date = getLocalDate(value);
    const hour = String(hour24).padStart(2, '0');
    const minute = String(selection.minute).padStart(2, '0');
    onChange(`${date}T${hour}:${minute}`);
    setIsOpen(false);
  };

  return (
    <div className="event-form__clock-picker" ref={pickerRef}>
      <button
        aria-controls={isOpen ? pickerId : undefined}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-label={`Open ${name} time picker`}
        className="event-form__clock-button"
        onClick={openPicker}
        type="button"
      >
        <svg
          aria-hidden="true"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          viewBox="0 0 24 24"
        >
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 7v5l3 2" />
        </svg>
      </button>

      {isOpen && (
        <section
          aria-labelledby={`${pickerId}-title`}
          className="event-form__clock-popover"
          id={pickerId}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              setIsOpen(false);
            }
          }}
          role="dialog"
        >
          <h3 id={`${pickerId}-title`}>Choose {name} time</h3>
          <div className="event-form__clock-readout">
            <button
              aria-label="Select hour"
              className={clockPart === 'hour' ? 'is-selected' : ''}
              onClick={() => setClockPart('hour')}
              type="button"
            >
              {String(selection.hour).padStart(2, '0')}
            </button>
            <span>:</span>
            <button
              aria-label="Select minute"
              className={clockPart === 'minute' ? 'is-selected' : ''}
              onClick={() => setClockPart('minute')}
              type="button"
            >
              {String(selection.minute).padStart(2, '0')}
            </button>
            <div className="event-form__clock-period">
              {['AM', 'PM'].map((period) => (
                <button
                  aria-pressed={selection.period === period}
                  className={selection.period === period ? 'is-selected' : ''}
                  key={period}
                  onClick={() =>
                    setSelection((current) => ({ ...current, period }))
                  }
                  type="button"
                >
                  {period}
                </button>
              ))}
            </div>
          </div>

          <div
            aria-label={`Select ${clockPart}`}
            className="event-form__clock-face"
            role="group"
          >
            <span
              aria-hidden="true"
              className="event-form__clock-hand"
              style={{ transform: `translateX(-50%) rotate(${handIndex * 30}deg)` }}
            />
            <span aria-hidden="true" className="event-form__clock-center" />
            {options.map((option, index) => {
              const label =
                clockPart === 'hour'
                  ? `${option} hours`
                  : `${String(option).padStart(2, '0')} minutes`;
              const isSelected =
                clockPart === 'hour'
                  ? selection.hour === option
                  : Math.round(selection.minute / 5) * 5 % 60 === option;
              const angle = (index * Math.PI) / 6;

              return (
                <button
                  aria-label={label}
                  aria-pressed={isSelected}
                  className={`event-form__clock-option${isSelected ? ' is-selected' : ''}`}
                  key={option}
                  onClick={() => {
                    if (clockPart === 'hour') {
                      setSelection((current) => ({ ...current, hour: option }));
                      setClockPart('minute');
                    } else {
                      setSelection((current) => ({
                        ...current,
                        minute: option,
                      }));
                    }
                  }}
                  style={{
                    left: `${50 + 39 * Math.sin(angle)}%`,
                    top: `${50 - 39 * Math.cos(angle)}%`,
                  }}
                  type="button"
                >
                  {clockPart === 'hour'
                    ? option
                    : String(option).padStart(2, '0')}
                </button>
              );
            })}
          </div>

          <div className="event-form__clock-actions">
            <button onClick={() => setIsOpen(false)} type="button">
              Cancel
            </button>
            <button
              className="is-primary"
              onClick={applySelection}
              type="button"
            >
              Done
            </button>
          </div>
        </section>
      )}
    </div>
  );
}

function getInitialValues(initialValues) {
  return {
    ...EMPTY_VALUES,
    eventCode: initialValues.eventCode ?? initialValues.event_code ?? '',
    title: initialValues.title ?? '',
    venue: initialValues.venue ?? '',
    category: initialValues.category ?? '',
    description: initialValues.description ?? '',
    startsAt: toLocalDateTime(
      initialValues.startsAt ?? initialValues.starts_at,
    ),
    endsAt: toLocalDateTime(initialValues.endsAt ?? initialValues.ends_at),
    ticketPrice:
      initialValues.ticketPrice ?? initialValues.ticket_price ?? '',
    capacity: initialValues.capacity ?? '',
  };
}

function validate(values) {
  const errors = {};

  if (!values.eventCode.trim()) {
    errors.eventCode = 'Event code is required.';
  }
  if (!values.title.trim()) {
    errors.title = 'Event name is required.';
  }
  if (!values.venue.trim()) {
    errors.venue = 'Venue is required.';
  }
  if (!values.category) {
    errors.category = 'Category is required.';
  } else if (!EVENT_CATEGORIES.includes(values.category)) {
    errors.category = 'Select a valid event category.';
  }
  if (!values.startsAt) {
    errors.startsAt = 'Event start date and time are required.';
  } else {
    const startsAt = new Date(values.startsAt);
    if (Number.isNaN(startsAt.getTime())) {
      errors.startsAt = 'Enter a valid event start date and time.';
    } else if (startsAt.getTime() <= Date.now()) {
      errors.startsAt = 'Event start must be in the future.';
    }
  }
  if (!values.endsAt) {
    errors.endsAt = 'Event end date and time are required.';
  } else {
    const endsAt = new Date(values.endsAt);
    if (Number.isNaN(endsAt.getTime())) {
      errors.endsAt = 'Enter a valid event end date and time.';
    } else if (
      values.startsAt &&
      new Date(values.startsAt).getTime() >= endsAt.getTime()
    ) {
      errors.endsAt = 'Event end must be after the event start.';
    }
  }

  if (values.ticketPrice === '') {
    errors.ticketPrice = 'Ticket price is required.';
  } else {
    const ticketPrice = Number(values.ticketPrice);
    if (!Number.isFinite(ticketPrice) || ticketPrice < 0) {
      errors.ticketPrice = 'Ticket price must be zero or greater.';
    } else if (
      ticketPrice > 99999999.99 ||
      Number(ticketPrice.toFixed(2)) !== ticketPrice
    ) {
      errors.ticketPrice = 'Enter a price with no more than two decimals.';
    }
  }

  const capacity = Number(values.capacity);
  if (
    values.capacity === '' ||
    !Number.isInteger(capacity) ||
    capacity < 1
  ) {
    errors.capacity = 'Seat count must be a positive whole number.';
  }

  return errors;
}

function getServerField(message) {
  const fieldPatterns = [
    ['eventCode', /eventcode|event code/i],
    ['title', /title|event name/i],
    ['venue', /venue/i],
    ['category', /category/i],
    ['startsAt', /startsat|start date/i],
    ['endsAt', /endsat|end date/i],
    ['ticketPrice', /ticketprice|ticket price/i],
    ['capacity', /capacity|seat count/i],
  ];
  return fieldPatterns.find(([, pattern]) => pattern.test(message))?.[0];
}

export default function EventForm({
  initialValues = {},
  onSubmit,
  submitLabel = 'Create Event',
}) {
  const [values, setValues] = useState(() => getInitialValues(initialValues));
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [posterFile, setPosterFile] = useState(null);
  const [posterPreview, setPosterPreview] = useState(
    initialValues.posterUrl ?? initialValues.poster_url ?? '',
  );
  const [removeExistingPoster, setRemoveExistingPoster] = useState(false);
  const submitting = useRef(false);

  useEffect(
    () => () => {
      if (posterPreview.startsWith('blob:')) {
        URL.revokeObjectURL(posterPreview);
      }
    },
    [posterPreview],
  );

  const updateField = (name, value) => {
    setValues((current) => ({ ...current, [name]: value }));
    setErrors((current) => {
      if (!current[name]) {
        return current;
      }
      const next = { ...current };
      delete next[name];
      return next;
    });
    setSubmitError('');
  };

  const handleChange = (event) => {
    updateField(event.target.name, event.target.value);
  };

  const handlePosterChange = (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }

    if (!POSTER_TYPES.has(file.type)) {
      setErrors((current) => ({
        ...current,
        poster: 'Only JPG, JPEG, PNG, or WebP images are supported.',
      }));
      return;
    }
    if (file.size > MAX_POSTER_BYTES) {
      setErrors((current) => ({
        ...current,
        poster: 'Poster image must be 5 MB or smaller.',
      }));
      return;
    }

    setPosterFile(file);
    setPosterPreview(URL.createObjectURL(file));
    setRemoveExistingPoster(false);
    setErrors((current) => {
      if (!current.poster) {
        return current;
      }
      const next = { ...current };
      delete next.poster;
      return next;
    });
    setSubmitError('');
  };

  const removePoster = () => {
    setPosterFile(null);
    setPosterPreview('');
    setRemoveExistingPoster(true);
    setErrors((current) => {
      if (!current.poster) {
        return current;
      }
      const next = { ...current };
      delete next.poster;
      return next;
    });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting.current) {
      return;
    }

    const validationErrors = validate(values);
    if (errors.poster) {
      validationErrors.poster = errors.poster;
    }
    setErrors(validationErrors);
    setSubmitError('');
    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    submitting.current = true;
    setIsSubmitting(true);
    const payload = {
      eventCode: values.eventCode.trim().toUpperCase(),
      title: values.title.trim(),
      venue: values.venue.trim(),
      category: values.category,
      description: values.description.trim() || null,
      startsAt: new Date(values.startsAt).toISOString(),
      endsAt: new Date(values.endsAt).toISOString(),
      ticketPrice: Number(values.ticketPrice),
      capacity: Number(values.capacity),
    };
    if (posterFile) {
      payload.posterFile = posterFile;
    }
    if (removeExistingPoster) {
      payload.removePoster = true;
    }

    try {
      await onSubmit(payload);
    } catch (error) {
      const message =
        error instanceof Error && error.message
          ? error.message
          : 'Unable to save the event. Please try again.';
      if (error?.status === 409 || (error?.status === 400 && getServerField(message))) {
        const field = getServerField(message) || 'eventCode';
        setErrors((current) => ({ ...current, [field]: message }));
      } else {
        setSubmitError(message);
      }
    } finally {
      submitting.current = false;
      setIsSubmitting(false);
    }
  };

  const fieldError = (name) =>
    errors[name] ? (
      <span className="event-form__error" id={`${name}-error`} role="alert">
        {errors[name]}
      </span>
    ) : null;

  return (
    <form
      aria-label={submitLabel}
      className="event-form tw-admin-surface"
      noValidate
      onSubmit={handleSubmit}
    >
      {submitError && (
        <p className="event-form__submit-error" role="alert">
          {submitError}
        </p>
      )}

      {isSubmitting && (
        <p className="event-form__upload-status" role="status">
          {posterFile ? 'Uploading poster and saving event…' : 'Saving event…'}
        </p>
      )}

      <div className="event-form__grid">
        <label className="event-form__field" htmlFor="event-code">
          <span>Event Code</span>
          <input
            aria-describedby={errors.eventCode ? 'eventCode-error' : undefined}
            aria-invalid={Boolean(errors.eventCode)}
            autoComplete="off"
            id="event-code"
            maxLength={50}
            name="eventCode"
            onChange={handleChange}
            required
            value={values.eventCode}
          />
          {fieldError('eventCode')}
        </label>

        <label className="event-form__field" htmlFor="event-name">
          <span>Event Name</span>
          <input
            aria-describedby={errors.title ? 'title-error' : undefined}
            aria-invalid={Boolean(errors.title)}
            id="event-name"
            maxLength={150}
            name="title"
            onChange={handleChange}
            required
            value={values.title}
          />
          {fieldError('title')}
        </label>

        <label className="event-form__field" htmlFor="event-venue">
          <span>Venue</span>
          <input
            aria-describedby={errors.venue ? 'venue-error' : undefined}
            aria-invalid={Boolean(errors.venue)}
            id="event-venue"
            maxLength={255}
            name="venue"
            onChange={handleChange}
            required
            value={values.venue}
          />
          {fieldError('venue')}
        </label>

        <label className="event-form__field" htmlFor="event-category">
          <span>Category</span>
          <select
            aria-describedby={errors.category ? 'category-error' : undefined}
            aria-invalid={Boolean(errors.category)}
            id="event-category"
            name="category"
            onChange={handleChange}
            required
            value={values.category}
          >
            <option value="">Select a category</option>
            {EVENT_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
          {fieldError('category')}
        </label>

        <label className="event-form__field event-form__field--full" htmlFor="event-description">
          <span>Description <small>(optional)</small></span>
          <textarea
            id="event-description"
            maxLength={5000}
            name="description"
            onChange={handleChange}
            rows={4}
            value={values.description}
          />
        </label>

        <div className="event-form__field event-form__field--full">
          <label htmlFor="event-poster">
            Event poster image <small>(optional; JPG, JPEG, PNG, or WebP, up to 5 MB)</small>
          </label>
          <input
            accept="image/jpeg,image/png,image/webp"
            aria-describedby={errors.poster ? 'poster-error' : undefined}
            aria-invalid={Boolean(errors.poster)}
            id="event-poster"
            name="poster"
            onChange={handlePosterChange}
            type="file"
          />
          {fieldError('poster')}
          {posterPreview && (
            <div className="event-form__poster-preview">
              <img alt="Poster preview" src={posterPreview} />
              <button onClick={removePoster} type="button">
                Remove poster
              </button>
            </div>
          )}
        </div>

        <div className="event-form__field">
          <label htmlFor="event-starts-at">Start Date and Time</label>
          <div className="event-form__datetime-control">
            <input
              aria-describedby={errors.startsAt ? 'startsAt-error' : undefined}
              aria-invalid={Boolean(errors.startsAt)}
              id="event-starts-at"
              onChange={(event) =>
                updateField('startsAt', event.target.value.replace(' ', 'T'))
              }
              readOnly
              value={values.startsAt}
            />
            <DatePickerButton
              name="start"
              onChange={(value) => updateField('startsAt', value)}
              value={values.startsAt}
            />
            <ClockTimePicker
              name="start"
              onChange={(value) => updateField('startsAt', value)}
              value={values.startsAt}
            />
          </div>
          {fieldError('startsAt')}
        </div>

        <div className="event-form__field">
          <label htmlFor="event-ends-at">End Date and Time</label>
          <div className="event-form__datetime-control">
            <input
              aria-describedby={errors.endsAt ? 'endsAt-error' : undefined}
              aria-invalid={Boolean(errors.endsAt)}
              id="event-ends-at"
              onChange={(event) =>
                updateField('endsAt', event.target.value.replace(' ', 'T'))
              }
              readOnly
              value={values.endsAt}
            />
            <DatePickerButton
              name="end"
              onChange={(value) => updateField('endsAt', value)}
              value={values.endsAt}
            />
            <ClockTimePicker
              name="end"
              onChange={(value) => updateField('endsAt', value)}
              value={values.endsAt}
            />
          </div>
          {fieldError('endsAt')}
        </div>

        <label className="event-form__field" htmlFor="event-ticket-price">
          <span>Ticket Price</span>
          <input
            aria-describedby={
              errors.ticketPrice ? 'ticketPrice-error' : undefined
            }
            aria-invalid={Boolean(errors.ticketPrice)}
            id="event-ticket-price"
            max="99999999.99"
            min="0"
            name="ticketPrice"
            onChange={handleChange}
            required
            step="0.01"
            type="number"
            value={values.ticketPrice}
          />
          {fieldError('ticketPrice')}
        </label>

        <label className="event-form__field" htmlFor="event-capacity">
          <span>Number of Seats Available</span>
          <input
            aria-describedby={errors.capacity ? 'capacity-error' : undefined}
            aria-invalid={Boolean(errors.capacity)}
            id="event-capacity"
            min="1"
            name="capacity"
            onChange={handleChange}
            required
            step="1"
            type="number"
            value={values.capacity}
          />
          {fieldError('capacity')}
        </label>
      </div>

      <div className="event-form__actions">
        <Link
          className="event-form__cancel tw-admin-control hover:-translate-y-0.5 hover:shadow-md"
          to="/admin/events"
        >
          Cancel
        </Link>
        <button
          className="event-form__submit tw-admin-control shadow-md transition-transform hover:-translate-y-0.5 hover:shadow-lg"
          disabled={isSubmitting}
          type="submit"
        >
          {isSubmitting ? 'Saving…' : submitLabel}
        </button>
      </div>
    </form>
  );
}
