// keep the payload explicit and minimal so the command is easy to validate and narrate.
export interface AddNoteToBudgetPayload {
  budgetId: string;
  content: string;
  authorId: string;
}

// I wrapped the payload in a command class to align with CQRS: the intent is “add a note”.
export class AddNoteToBudgetCommand {
  constructor(public readonly data: AddNoteToBudgetPayload) {}
}

//return a clear, transport-friendly result (plain data) that callers can log or persist.
export interface AddNoteToBudgetResult {
  id: string;
  budgetId: string;
  content: string;
  authorId: string;
  createdAt: string; //I used ISO string to avoid timezone ambiguity across systems.
}
