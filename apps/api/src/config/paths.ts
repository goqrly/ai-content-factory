import path from "node:path";
import { fileURLToPath } from "node:url";

const currentFile = fileURLToPath(import.meta.url);
const currentDir = path.dirname(currentFile);

export const projectRoot = path.resolve(currentDir, "../../../../");
export const apiRoot = path.resolve(projectRoot, "apps/api");
export const dataDirectory = path.resolve(projectRoot, "data");
export const assetsDirectory = path.resolve(projectRoot, "assets");
export const tempDirectory = path.resolve(assetsDirectory, "temp");
export const outputDirectory = path.resolve(assetsDirectory, "output");
export const databasePath = path.resolve(dataDirectory, "app.db");
export const metadataPath = path.resolve(dataDirectory, "metadata.json");
export const logsPath = path.resolve(dataDirectory, "logs.json");
export const topicsPath = path.resolve(dataDirectory, "topics.json");
