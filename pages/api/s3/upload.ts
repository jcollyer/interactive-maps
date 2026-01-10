import type { NextApiRequest, NextApiResponse } from "next";
import { S3Client } from "@aws-sdk/client-s3";
import { Upload } from "@aws-sdk/lib-storage";
import formidable, { File } from "formidable";
import fs from "fs";

export const config = {
  api: {
    bodyParser: false, // 👈 REQUIRED for multipart/form-data
  },
};

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    // 1 Parse FormData
    const form = formidable({ multiples: false });

    const { files } = await new Promise<{
      fields: formidable.Fields;
      files: formidable.Files;
    }>((resolve, reject) => {
      form.parse(req, (err: any, fields: formidable.Fields, files: formidable.Files) => {
        if (err) reject(err);
        resolve({ fields, files });
      });
    });

    const image = files.image as File | File[] | undefined;

    if (!image) {
      return res.status(400).json({ error: "No image uploaded" });
    }

    const file = Array.isArray(image) ? image[0] : image;

    // 2 Create S3 client
    const s3Client = new S3Client({
      region: process.env.AWS_REGION,
      credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID as string,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY as string,
      },
    });

    // 3 Stream file to S3
    const fileStream = fs.createReadStream(file.filepath);

    const upload = new Upload({
      client: s3Client,
      queueSize: 4,
      leavePartsOnError: false,
      params: {
        Bucket: "collyerdesign-recovery",
        Key: file.originalFilename || `upload-${Date.now()}`,
        Body: fileStream,
        ContentType: file.mimetype || undefined,
      },
    });

    const response = await upload.done();

    return res.status(200).json({
      message: "File uploaded successfully",
      location: response.Location,
      key: response.Key,
    });
  } catch (error) {
    console.error("Upload failed:", error);
    return res.status(500).json({ error: "Upload failed" });
  }
}
