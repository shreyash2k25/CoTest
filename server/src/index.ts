import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { getPool } from "./db/client.js";

createApp(getPool()).listen(env.PORT, () => console.log(`server listening on :${env.PORT}`));
