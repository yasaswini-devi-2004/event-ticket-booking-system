// Defines typed event errors for consistent handling by controllers.
export class EventNotFoundError extends Error {
  constructor() {
    super("Event not found");
    this.name = "EventNotFoundError";
  }
}

export class EventConflictError extends Error {
  constructor(message) {
    super(message);
    this.name = "EventConflictError";
  }
}

export class EventDataConflictError extends Error {
  constructor(message) {
    super(message);
    this.name = "EventDataConflictError";
  }
}
