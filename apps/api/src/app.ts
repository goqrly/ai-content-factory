import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import { pinoHttp } from "pino-http";
import { ZodError } from "zod";

import { assetsDirectory } from "./config/paths.js";
import { apiRouter } from "./routes/api.js";
import { logger } from "./utils/logger.js";

export const createApp = () => {
  const app = express();

  app.use(cors());
  app.use(express.json({ limit: "10mb" }));
  app.use(
    pinoHttp({
      logger
    })
  );

  app.use("/media", express.static(assetsDirectory));
  app.use("/api", apiRouter);

  app.use((error: unknown, _request: Request, response: Response, _next: NextFunction) => {
    if (error instanceof ZodError) {
      response.status(400).json({
        error: "Validation error",
        details: error.flatten()
      });
      return;
    }

    logger.error({ err: error }, "Unhandled API error");
    response.status(500).json({
      error: error instanceof Error ? error.message : "Internal server error"
    });
  });

  return app;
};
