# OCR and Document Summarization

Upload document images to extract text, see where Tesseract detected it, and generate a concise summary with Gemini. The app accepts multiple PNG, JPG, or JPEG images per upload, up to 10 MB each. Convert PDF pages to images before uploading because the OCR service decodes images directly.

[Open the live demo](https://ocr-iota-one.vercel.app/)

## Architecture

![Architecture diagram showing image uploads from React on Vercel to Express on Render, text extraction with Flask and Tesseract, and summarization through Gemini](docs/architecture.svg)

1. The [React frontend](frontend/) sends a multipart `POST /upload` request to the [Express API](backend/index.js).
2. Express temporarily stores each upload and sends its bytes to the [Flask OCR service](backend/python/app.py). OpenCV preprocesses the image, and Tesseract extracts the text and coordinates used to annotate the image.
3. Express sends the extracted text to Gemini, then returns the text, annotated PNG, and summary to the browser. Express deletes the temporary upload after processing. If Gemini is unavailable, the OCR results still appear alongside a summary status message.

## Run locally

Install Node.js 22 or newer and Docker. Start each service in its own terminal from the repository root.

### 1. OCR service

```sh
docker build -t ocr-service backend/python
docker run --rm -p 5000:5000 ocr-service
```

### 2. Express API

Create `backend/.env` and use a key from [Google AI Studio](https://aistudio.google.com/apikey).

```dotenv
OCR_SERVICE_URL=http://127.0.0.1:5000/ocr
GEMINI_API_KEY=your-key
```

```sh
cd backend
npm ci
npm start
```

The API listens on port `3000` by default. Set `GEMINI_MODEL` to override the default `gemini-3.5-flash-lite`. Keep the API key in the Express environment.

### 3. Frontend

Create `frontend/.env.local`.

```dotenv
VITE_BACKEND_URL=http://localhost:3000
```

```sh
cd frontend
npm ci
npm run dev
```

Open [http://localhost:5173](http://localhost:5173), choose an image, and open the Results tab after processing.

## Deployment and troubleshooting

- **Vercel frontend** uses `frontend` as the project root and embeds `VITE_BACKEND_URL` at build time. Rebuild the frontend after changing this URL.
- **Render API** uses `backend` as the service root. Set `OCR_SERVICE_URL` to the deployed Flask service’s full `/ocr` URL and set `GEMINI_API_KEY` on the Express service. If `GEMINI_MODEL` is set, use a model available to the key’s project. [Gemini model catalog](https://aistudio.google.com/docs/models)
- **Vercel previews** can use additional origins configured in `CORS_ALLOWED_ORIGINS` on Render. Enter the exact preview origins as a comma-separated list, including `https://` and omitting paths and trailing slashes.
- If extracted text appears but the summary fails, check the Express logs for the Gemini status. A `401` or `403` points to credentials or project access, a `404` can indicate an unavailable model, and a `429` indicates a quota or rate limit. [Gemini API troubleshooting](https://ai.google.dev/gemini-api/docs/troubleshooting)
- If the result says no readable text was found, try a sharper image with clear, high-contrast text.
