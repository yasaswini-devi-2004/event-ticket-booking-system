// Provides a controlled and reusable event form for create and edit workflows.
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import './EventForm.css';

const EVENT_CATEGORIES = [
  'Music',
  'Comedy',
  'Sports',
  'Theatre',
  'Festival',
  'Other',
];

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
  const submitting = useRef(false);

  const handleChange = (event) => {
    const { name, value } = event.target;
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

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting.current) {
      return;
    }

    const validationErrors = validate(values);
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
      className="event-form"
      noValidate
      onSubmit={handleSubmit}
    >
      {submitError && (
        <p className="event-form__submit-error" role="alert">
          {submitError}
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

        <label className="event-form__field" htmlFor="event-starts-at">
          <span>Start Date and Time</span>
          <input
            aria-describedby={errors.startsAt ? 'startsAt-error' : undefined}
            aria-invalid={Boolean(errors.startsAt)}
            id="event-starts-at"
            name="startsAt"
            onChange={handleChange}
            required
            type="datetime-local"
            value={values.startsAt}
          />
          {fieldError('startsAt')}
        </label>

        <label className="event-form__field" htmlFor="event-ends-at">
          <span>End Date and Time</span>
          <input
            aria-describedby={errors.endsAt ? 'endsAt-error' : undefined}
            aria-invalid={Boolean(errors.endsAt)}
            id="event-ends-at"
            name="endsAt"
            onChange={handleChange}
            required
            type="datetime-local"
            value={values.endsAt}
          />
          {fieldError('endsAt')}
        </label>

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
        <Link className="event-form__cancel" to="/admin/events">
          Cancel
        </Link>
        <button
          className="event-form__submit"
          disabled={isSubmitting}
          type="submit"
        >
          {isSubmitting ? 'Saving…' : submitLabel}
        </button>
      </div>
    </form>
  );
}
