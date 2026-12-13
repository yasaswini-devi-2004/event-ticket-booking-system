// Validates and applies the User Dashboard event search and filters.
function dateBoundary(value, endOfDay = false) {
  if (!value) {
    return null;
  }

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    return Number.NaN;
  }

  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const date = new Date(
    year,
    month - 1,
    day,
    endOfDay ? 23 : 0,
    endOfDay ? 59 : 0,
    endOfDay ? 59 : 0,
    endOfDay ? 999 : 0,
  );

  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return Number.NaN;
  }

  return date.getTime();
}

function priceValue(value) {
  if (value === '') {
    return null;
  }

  const price = Number(value);
  return Number.isFinite(price) ? price : Number.NaN;
}

export function validateEventFilters(filters) {
  const start = dateBoundary(filters.startDate);
  const end = dateBoundary(filters.endDate, true);

  if (!Number.isFinite(start) && start !== null) {
    return 'Enter a valid start date.';
  }
  if (!Number.isFinite(end) && end !== null) {
    return 'Enter a valid end date.';
  }
  if (
    filters.startDate &&
    filters.endDate &&
    filters.startDate > filters.endDate
  ) {
    return 'Start date must be on or before end date.';
  }

  const minimumPrice = priceValue(filters.minimumPrice);
  const maximumPrice = priceValue(filters.maximumPrice);

  if (
    (!Number.isFinite(minimumPrice) && minimumPrice !== null) ||
    (!Number.isFinite(maximumPrice) && maximumPrice !== null)
  ) {
    return 'Enter valid ticket prices.';
  }
  if (
    (minimumPrice !== null && minimumPrice < 0) ||
    (maximumPrice !== null && maximumPrice < 0)
  ) {
    return 'Prices must be zero or greater.';
  }
  if (
    minimumPrice !== null &&
    maximumPrice !== null &&
    minimumPrice > maximumPrice
  ) {
    return 'Minimum price cannot exceed maximum price.';
  }

  return '';
}

export function filterEvents(events, filters) {
  const searchTerm = filters.searchTerm.trim().toLocaleLowerCase();
  const start = dateBoundary(filters.startDate);
  const end = dateBoundary(filters.endDate, true);
  const minimumPrice = priceValue(filters.minimumPrice);
  const maximumPrice = priceValue(filters.maximumPrice);

  return events.filter((event) => {
    if (searchTerm) {
      const matchesSearch = [event.title, event.venue, event.category].some(
        (value) =>
          typeof value === 'string' &&
          value.toLocaleLowerCase().includes(searchTerm),
      );
      if (!matchesSearch) {
        return false;
      }
    }

    if (filters.category && event.category !== filters.category) {
      return false;
    }

    const eventStart = new Date(event.starts_at).getTime();
    if (start !== null && eventStart < start) {
      return false;
    }
    if (end !== null && eventStart > end) {
      return false;
    }

    const price = Number(event.ticket_price);
    if (!Number.isFinite(price)) {
      return false;
    }
    if (minimumPrice !== null && price < minimumPrice) {
      return false;
    }
    if (maximumPrice !== null && price > maximumPrice) {
      return false;
    }

    return true;
  });
}
