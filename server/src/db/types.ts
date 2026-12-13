import type { ClientBase } from "pg";

// Anything with query(): a Pool in production, a single schema-scoped client in tests.
export type Db = Pick<ClientBase, "query">;
