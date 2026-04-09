import pino from "pino";

import { appEnv } from "../config/env.js";

export const logger = pino({
  level: appEnv.NODE_ENV === "development" ? "debug" : "info",
  transport:
    appEnv.NODE_ENV === "development"
      ? {
          target: "pino-pretty",
          options: {
            colorize: true,
            translateTime: "SYS:standard"
          }
        }
      : undefined
});

export const logWithLevel = (
  level: "info" | "warn" | "error",
  message: string,
  bindings?: Record<string, unknown>
) => {
  if (level === "error") {
    logger.error(bindings ?? {}, message);
    return;
  }

  if (level === "warn") {
    logger.warn(bindings ?? {}, message);
    return;
  }

  logger.info(bindings ?? {}, message);
};
