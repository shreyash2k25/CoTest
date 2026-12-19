import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { getPool } from "./db/client.js";
import { failStaleCrawls } from "./modules/crawler/service.js";

const db = getPool();
await failStaleCrawls(db);
createApp(db).listen(env.PORT, () => console.log(`server listening on :${env.PORT}`));
