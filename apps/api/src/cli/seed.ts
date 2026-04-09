import fs from "node:fs/promises";

import { logsPath, metadataPath, topicsPath } from "../config/paths.js";

await fs.writeFile(topicsPath, JSON.stringify([], null, 2), "utf8");
await fs.writeFile(logsPath, JSON.stringify([], null, 2), "utf8");
await fs.writeFile(metadataPath, JSON.stringify([], null, 2), "utf8");
