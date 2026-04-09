import fs from "node:fs";
import path from "node:path";

import { google } from "googleapis";

import { appEnv } from "../config/env.js";

export class UploadService {
  async uploadToDrive(filePath: string, fileName?: string) {
    if (!appEnv.GOOGLE_DRIVE_CREDENTIALS || !appEnv.GOOGLE_DRIVE_FOLDER_ID) {
      throw new Error("Google Drive credentials or folder ID are not configured");
    }

    const credentials = JSON.parse(appEnv.GOOGLE_DRIVE_CREDENTIALS) as {
      client_email: string;
      private_key: string;
    };

    const auth = new google.auth.JWT({
      email: credentials.client_email,
      key: credentials.private_key,
      scopes: ["https://www.googleapis.com/auth/drive.file"]
    });

    const drive = google.drive({ version: "v3", auth });
    const upload = await drive.files.create({
      requestBody: {
        name: fileName ?? path.basename(filePath),
        parents: [appEnv.GOOGLE_DRIVE_FOLDER_ID]
      },
      media: {
        mimeType: filePath.endsWith(".mp4") ? "video/mp4" : "audio/mpeg",
        body: fs.createReadStream(filePath)
      },
      fields: "id, webViewLink"
    });

    return upload.data.webViewLink ?? `https://drive.google.com/file/d/${upload.data.id}/view`;
  }
}

export const uploadService = new UploadService();
