import "../config/database.js";

import { executePipeline } from "../pipeline/mainPipeline.js";
import { logger } from "../utils/logger.js";

executePipeline()
  .then((result) => {
    logger.info({ result }, "Pipeline completed");
  })
  .catch((error) => {
    logger.error({ err: error }, "Pipeline failed");
    process.exitCode = 1;
  });
