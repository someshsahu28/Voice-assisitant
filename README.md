# Voice AI Support Assistant

A voice-enabled customer support assistant for an e-commerce platform. Users can speak or type their queries about orders, returns, and refund policies, and receive both a text and synthesized voice response.

---

## Setup

### Prerequisites

- Node.js 20+
- pnpm 9+

### Installation

```bash
pnpm install
```

### Environment Variables

The application uses Replit AI Integrations (OpenAI) for speech-to-text and text-to-speech. The following environment variables must be set:

| Variable | Description |
|---|---|
| `AI_INTEGRATIONS_OPENAI_BASE_URL` | OpenAI-compatible API base URL |
| `AI_INTEGRATIONS_OPENAI_API_KEY` | API key |
| `DATABASE_URL` | PostgreSQL connection string |
| `SESSION_SECRET` | Session secret for Express |

### Running Locally

```bash
# Start the API server
pnpm --filter @workspace/api-server run dev

# Start the frontend (in another terminal)
pnpm --filter @workspace/voice-support run dev
```

The API server will be available at `http://localhost:<PORT>/api` and the frontend at `http://localhost:<PORT>/`.

---

## How It Works

```
User speaks → Browser records audio (WebM/MP3)
           → POST /api/support/transcribe (base64 audio → text via gpt-4o-mini-transcribe)
           → POST /api/support/query (text + userId → AI response + audio)
                   ├── Look up relevant orders from dataset
                   ├── Chat completion via gpt-5.2 with order/policy context
                   └── Text-to-Speech via gpt-audio (nova voice, MP3)
           → Display response text + play audio in browser
```

### API Endpoints

| Endpoint | Method | Description |
|---|---|---|
| `/api/support/query` | POST | Submit a text query, returns text + audio response |
| `/api/support/transcribe` | POST | Transcribe base64 audio to text |
| `/api/support/orders` | GET | List all orders in the dataset |
| `/api/support/policies` | GET | Get return/refund policies |
| `/api/healthz` | GET | Health check |

---

## Dataset

The dataset is embedded directly in the API server (no database required for the core assistant):

**Orders** (`artifacts/api-server/src/data/orders.json`):
- ORD123: Wireless Headphones (U1, delivered 2026-03-20, 7-day return window)
- ORD124: Running Shoes (U1, in transit, expected 2026-04-10)
- ORD125: Smart Watch (U2, delivered 2026-03-10, 7-day return window)
- ORD126: Bluetooth Speaker (U2, processing, expected 2026-04-15)
- ORD127: Laptop Stand (U1, delivered 2026-03-25, 30-day return window)

**Policies** (`artifacts/api-server/src/data/policies.json`):
- Returns: allowed within 7 days, unused + original packaging
- Refunds: original payment method, 5 business days
- Support Hours: 9 AM – 6 PM IST

---

## Assumptions

1. **User identification**: A `userId` field (e.g., `U1`, `U2`) is optionally provided with queries to scope order lookups. The UI defaults to `U1`. In a real system this would come from an authenticated session.

2. **Audio format**: The browser records in WebM (Chrome/Firefox) or MP4 (Safari). The backend detects the format and converts to WAV using ffmpeg before sending to the transcription API.

3. **Return eligibility**: Calculated server-side using the order's `delivery_date` + `return_window_days`. If today's date is within the window, the order is eligible to return.

4. **Stateless queries**: Each query to `/api/support/query` is independent — there is no conversation memory between turns. The full order/policy context is injected into the system prompt on every call, so the LLM always has complete information.

5. **TTS model**: Using `gpt-audio` (nova voice) for text-to-speech synthesis. The audio is returned as base64-encoded MP3 and played directly in the browser.

6. **Dataset as code**: Orders and policies are embedded directly in the server module rather than a database, since they are a fixed reference dataset for this prototype. In production these would be served from a live database with real user/order data.

---

## Design Decisions & Tradeoffs

### STT: gpt-4o-mini-transcribe
- **Why**: Fast, accurate, cost-effective. No special streaming needed for a single query.
- **Tradeoff**: Slightly higher latency vs. streaming STT. Acceptable for a support use case where users expect to wait a second before hearing a response.

### LLM: gpt-5.2
- **Why**: Best available general model for understanding nuanced support queries, extracting intent, and generating natural responses.
- **Tradeoff**: Slightly more expensive than gpt-5-mini, but response quality is noticeably better for customer-facing interactions.

### TTS: gpt-audio (nova voice, MP3)
- **Why**: Natural-sounding voice that fits the professional support context. MP3 is universally supported in browsers.
- **Tradeoff**: Not streaming — the full audio is synthesized server-side before returning. This adds ~1-2s latency compared to streaming playback, but simplifies the client considerably.

### Context injection over RAG
- **Why**: The dataset is small (5 orders, 1 policy document) so full context injection is practical and eliminates retrieval complexity.
- **Tradeoff**: This approach doesn't scale past ~50-100 orders per user. For a real system, use a vector database (pgvector, Pinecone) to retrieve only relevant context.

### Two-step API flow (transcribe → query)
- **Why**: Separating transcription from query processing lets the UI show the transcript to the user before the full response arrives, giving immediate feedback.
- **Tradeoff**: Two round trips instead of one. A combined endpoint could be added for lower latency, but at the cost of user experience (blank screen while processing).

---

## Potential Improvements

1. **Streaming TTS**: Stream the audio response chunk-by-chunk using SSE so playback starts before synthesis is complete, cutting perceived latency by 50-60%.

2. **Conversation memory**: Store conversation history per session (already scaffolded with the `conversations`/`messages` DB tables) so the assistant can handle follow-up questions naturally.

3. **Vector search over orders**: For large order histories, use pgvector embeddings to retrieve only relevant orders rather than injecting all orders.

4. **Real authentication**: Replace the manual user ID field with proper OAuth/session-based authentication so the assistant automatically knows which user's orders to look up.

5. **Real-time streaming transcription**: Use streaming STT to show words appearing in real-time as the user speaks, improving responsiveness.

6. **Multilingual support**: The STT and LLM both support multiple languages — add language detection and respond in the user's language.

7. **Webhook integrations**: Connect to real order management systems (Shopify, WooCommerce) via webhooks for live order data.

8. **SSML for TTS**: Add Speech Synthesis Markup Language tags to control pacing, emphasis, and pronunciation in the voice response.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite 7, TailwindCSS v4, TanStack React Query |
| Backend | Express 5, Node.js 24, TypeScript |
| AI / STT | OpenAI gpt-4o-mini-transcribe |
| AI / LLM | OpenAI gpt-5.2 |
| AI / TTS | OpenAI gpt-audio (nova voice) |
| Database | PostgreSQL + Drizzle ORM |
| Monorepo | pnpm workspaces |
| API contract | OpenAPI 3.1 + Orval codegen |

---

## License

MIT
