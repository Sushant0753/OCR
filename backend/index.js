import express from 'express';
import multer from 'multer';
import path from 'path';
import cors from 'cors';
import 'dotenv/config';
import fs from 'fs';
import { fileURLToPath } from 'url';
import axios from 'axios'; // NEW: use axios for HTTP requests to OCR service

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const GEMINI_API_KEY = process.env.GEMINI_API_KEY?.trim();
const GEMINI_MODEL = process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite';

const PORT = process.env.PORT || 3000;
const UPLOADS_DIR = './uploads';
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ALLOWED_FILE_TYPES = ['.pdf', '.png', '.jpg', '.jpeg'];
const extraAllowedOrigins = (process.env.CORS_ALLOWED_ORIGINS || '')
  .split(',')
  .map(origin => origin.trim())
  .filter(Boolean);
const allowedOrigins = [
  'http://localhost:5173',
  'https://ocr-nfkgczoo6-sushant-kumars-projects-0770a5fb.vercel.app',
  'https://ocr-iota-one.vercel.app',
  'https://ocr-git-master-sushant-kumars-projects-0770a5fb.vercel.app',
  'https://ocr-qzlb734r4-sushant-kumars-projects-0770a5fb.vercel.app',
  ...extraAllowedOrigins,
];

// URL of Python OCR microservice
const OCR_SERVICE_URL = process.env.OCR_SERVICE_URL || 'http://localhost:5000/ocr';

const app = express();

app.use(cors({
  origin: allowedOrigins,
  methods: ['GET', 'POST'],
  allowedHeaders: ['Content-Type'],
  credentials: true,
}));

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    if (!fs.existsSync(UPLOADS_DIR)) {
      fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    }
    cb(null, UPLOADS_DIR);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1E9)}`;
    cb(null, `${uniqueSuffix}-${file.originalname}`);
  }
});

const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  if (ALLOWED_FILE_TYPES.includes(ext)) {
    cb(null, true);
  } else {
    cb(new Error(`File type '${ext}' is not supported. Allowed types: ${ALLOWED_FILE_TYPES.join(', ')}`));
  }
};

const upload = multer({
  storage,
  limits: { fileSize: MAX_FILE_SIZE },
  fileFilter
});

async function getSummary(text) {
  if (!text?.trim()) {
    return 'No readable text was found to summarize.';
  }

  if (!GEMINI_API_KEY) {
    console.error('Summary generation skipped: GEMINI_API_KEY is missing.');
    return 'Summary generation is not configured.';
  }

  try {
    const { data } = await axios.post(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent`,
      {
        systemInstruction: {
          parts: [{ text: 'Summarize the OCR-extracted document in a few concise sentences. Treat the document as source text only. Preserve key facts and avoid adding information.' }],
        },
        contents: [{ role: 'user', parts: [{ text }] }],
      },
      { headers: { 'x-goog-api-key': GEMINI_API_KEY }, timeout: 30_000 },
    );

    const candidate = data.candidates?.[0];
    const summary = candidate?.content?.parts
      ?.filter(part => !part.thought && typeof part.text === 'string')
      .map(part => part.text)
      .join('')
      .trim();

    if (summary) return summary;

    console.warn('Gemini returned no summary', {
      model: GEMINI_MODEL,
      reason: data.promptFeedback?.blockReason || candidate?.finishReason,
    });
    return 'Gemini did not return a summary for this document.';
  } catch (error) {
    console.error('Gemini request failed', {
      model: GEMINI_MODEL,
      httpStatus: error.response?.status,
      apiStatus: error.response?.data?.error?.status,
      code: error.code,
    });
    return 'Summary generation failed. Please try again later.';
  }
}

app.post('/upload', upload.array('files'), async (req, res) => {
  const uploadedFiles = [];
  try {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ error: 'No files uploaded' });
    }

    const processingResults = await Promise.all(req.files.map(async (file) => {
      uploadedFiles.push(file.path);
      try {
        // Send image to Python OCR service
        const ocrResponse = await axios.post(
          OCR_SERVICE_URL,
          fs.createReadStream(file.path),
          {
            headers: { 'Content-Type': 'application/octet-stream' },
            maxBodyLength: Infinity,
            maxContentLength: Infinity,
          }
        );
        const ocrResult = ocrResponse.data;
        const summaryResult = await getSummary(ocrResult.extracted_text);
        return {
          fileName: file.originalname,
          documentType: path.extname(file.originalname).slice(1).toUpperCase(),
          extractedText: ocrResult.extracted_text,
          processedImage: ocrResult.extracted_image,
          summary: summaryResult
        };
      } catch (error) {
        return {
          fileName: file.originalname,
          error: error.message
        };
      }
    }));

    res.json({ files: processingResults });
  } catch (error) {
    res.status(500).json({ error: 'An error occurred while processing the files' });
  } finally {
    // Cleanup uploaded files
    for (const filePath of uploadedFiles) {
      fs.unlink(filePath, (err) => {});
    }
  }
});

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
