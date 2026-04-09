import "./config/database.js";

import { createApp } from "./app.js";
import { appEnv } from "./config/env.js";
import { logger } from "./utils/logger.js";

const app = createApp();

app.listen(appEnv.APP_PORT, () => {
  logger.info({ port: appEnv.APP_PORT }, "AI Content Factory API listening");
});
