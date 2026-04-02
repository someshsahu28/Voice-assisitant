import { Router, type IRouter } from "express";
import { Buffer } from "node:buffer";
import { openai } from "@workspace/integrations-openai-ai-server";
import { speechToText, textToSpeech, ensureCompatibleFormat } from "@workspace/integrations-openai-ai-server/audio";
import { SupportQueryBody, TranscribeAudioBody } from "@workspace/api-zod";
import { logger } from "../../lib/logger";

const router: IRouter = Router();

const ORDERS_DATA = [
  {
    orderId: "ORD123",
    userId: "U1",
    status: "delivered",
    item: "Wireless Headphones",
    deliveryDate: "2026-03-20",
    expectedDelivery: null,
    returnWindowDays: 7,
  },
  {
    orderId: "ORD124",
    userId: "U1",
    status: "in_transit",
    item: "Running Shoes",
    deliveryDate: null,
    expectedDelivery: "2026-04-10",
    returnWindowDays: null,
  },
  {
    orderId: "ORD125",
    userId: "U2",
    status: "delivered",
    item: "Smart Watch",
    deliveryDate: "2026-03-10",
    expectedDelivery: null,
    returnWindowDays: 7,
  },
  {
    orderId: "ORD126",
    userId: "U2",
    status: "processing",
    item: "Bluetooth Speaker",
    deliveryDate: null,
    expectedDelivery: "2026-04-15",
    returnWindowDays: null,
  },
  {
    orderId: "ORD127",
    userId: "U1",
    status: "delivered",
    item: "Laptop Stand",
    deliveryDate: "2026-03-25",
    expectedDelivery: null,
    returnWindowDays: 30,
  },
];

const POLICIES_DATA = {
  returns: {
    allowed: true,
    windowDays: 7,
    conditions: [
      "Item must be unused",
      "Original packaging required",
      "Receipt or proof of purchase needed",
    ],
  },
  refunds: {
    method: "original payment method",
    processingTimeDays: 5,
  },
  supportHours: "9 AM - 6 PM IST",
};

const SYSTEM_PROMPT = `You are a helpful customer support assistant for an e-commerce platform. 
You help customers with:
- Order tracking and status
- Returns and exchanges
- Refund policies and status
- General product and support questions

Today's date is ${new Date().toISOString().split("T")[0]}.

Here is the full order database:
${JSON.stringify(ORDERS_DATA, null, 2)}

Here are the store policies:
${JSON.stringify(POLICIES_DATA, null, 2)}

Guidelines:
- Be concise, friendly, and helpful
- Write in plain prose only — no markdown, no bullet points, no asterisks, no hyphens as list markers, no bold/italic syntax
- Use short paragraphs separated by a single blank line if needed
- If a user asks about an order, check the orders above
- For return eligibility: check if the order is "delivered", then check if delivery_date is within return_window_days from today
- If asking about a specific user's orders and no userId is given, mention that they can specify their user ID (U1, U2, etc.)
- Always mention the specific order details when relevant
- Keep responses concise and natural-sounding since they will be read aloud`;

function findRelevantOrders(query: string, userId?: string | null): typeof ORDERS_DATA {
  const q = query.toLowerCase();
  let orders = userId ? ORDERS_DATA.filter((o) => o.userId === userId) : ORDERS_DATA;

  const orderMatch = q.match(/ord\d+/i);
  if (orderMatch) {
    const orderId = orderMatch[0].toUpperCase();
    orders = orders.filter((o) => o.orderId === orderId);
  } else if (
    q.includes("order") ||
    q.includes("track") ||
    q.includes("where") ||
    q.includes("return") ||
    q.includes("refund") ||
    q.includes("delivery")
  ) {
    // Return all orders for this user, or top 3
    orders = orders.slice(0, 3);
  } else {
    orders = [];
  }

  return orders;
}

router.get("/orders", async (_req, res): Promise<void> => {
  res.json(ORDERS_DATA);
});

router.get("/policies", async (_req, res): Promise<void> => {
  res.json(POLICIES_DATA);
});

router.post("/transcribe", async (req, res): Promise<void> => {
  const parsed = TranscribeAudioBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  try {
    const audioBuffer = Buffer.from(parsed.data.audio, "base64");
    const { buffer, format } = await ensureCompatibleFormat(audioBuffer);
    const text = await speechToText(buffer, format);
    req.log.info({ textLength: text.length }, "Audio transcribed");
    res.json({ text });
  } catch (err) {
    req.log.error({ err }, "Transcription failed");
    res.status(500).json({ error: "Transcription failed" });
  }
});

router.post("/query", async (req, res): Promise<void> => {
  const parsed = SupportQueryBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { query, userId } = parsed.data;

  try {
    const relevantOrders = findRelevantOrders(query, userId);

    const userMessage =
      userId
        ? `User ID: ${userId}\n\nQuery: ${query}`
        : query;

    req.log.info({ query, userId, ordersFound: relevantOrders.length }, "Processing support query");

    const completion = await openai.chat.completions.create({
      model: "gpt-5.2",
      max_completion_tokens: 8192,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userMessage },
      ],
    });

    const responseText =
      completion.choices[0]?.message?.content ?? "I'm sorry, I couldn't process your request.";

    req.log.info({ responseLength: responseText.length }, "Generated text response");

    const audioBuffer = await textToSpeech(responseText, "nova", "mp3");
    const audioBase64 = audioBuffer.toString("base64");

    req.log.info({ audioBytes: audioBuffer.length }, "Synthesized audio response");

    res.json({
      query,
      responseText,
      audioBase64,
      ordersFound: relevantOrders,
    });
  } catch (err) {
    logger.error({ err }, "Support query failed");
    res.status(500).json({ error: "Failed to process support query" });
  }
});

export default router;
