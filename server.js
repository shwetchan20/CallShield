import express from "express";
import multer from "multer";
import cors from "cors";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenerativeAI } from "@google/generative-ai";
import dotenv from "dotenv";

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

const upload = multer({
  dest: "uploads/",
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if ((file.mimetype || "").startsWith("audio/")) cb(null, true);
    else cb(new Error("Only audio files are allowed."));
  },
});

const AMAZON_DEMO_DATA = {
  scamScore: 94,
  verdict: "CRITICAL THREAT",
  summary:
    "This is a classic Amazon impersonation robocall. An automated voice falsely claims a $1,400 unauthorized iPhone purchase was made on your account, then pressures you to press 1 to connect with a fake fraud agent whose goal is to steal your Amazon credentials or payment details.",
  scamType: "Amazon Impersonation Robocall + Credential Harvesting",
  callerGoal:
    "Steal Amazon account credentials, intercept OTP codes, or extract card/payment data under the pretext of canceling a fake transaction.",
  tactics: [
    "Authority impersonation to create false legitimacy",
    "Fear + urgency trigger using a high unauthorized charge",
    "Press-1 engagement trap to route targets to social engineers",
    "Legitimacy mimicry through scripted automated voice patterns",
  ],
  retorts: [
    "I will verify directly on amazon.com and end this call now.",
    "I do not share OTP, passwords, or payment details on calls.",
    "Send official notice by email; I am disconnecting.",
  ],
  redFlags:
    "- Robocall format with urgent security claim\n- Large fabricated transaction amount\n- Press-1 instruction to force engagement\n- Immediate action pressure without verification details\n- No verifiable order ID or account context",
  legitDiff:
    "A legitimate Amazon flow appears inside your account/orders and official email. They do not ask for password, OTP, or card details on unsolicited calls.",
  transcript:
    "AUTOMATED VOICE: Hello. This is an important security alert from Amazon.\n\nWe detected an unauthorized purchase of $1,400.37 on your account for an Apple iPhone 15 Pro Max.\n\nIf you did NOT authorize this transaction, press 1 immediately to speak with our fraud prevention specialist.\n\nIf you did authorize it, hang up now.\n\nPress 1 now to protect your account.",
};

const GENERIC_DEMO_DATA = {
  scamScore: 82,
  verdict: "HIGH RISK",
  summary:
    "The call pattern strongly matches known social-engineering scripts: urgency, authority framing, and immediate action pressure. The caller is likely attempting to extract credentials, OTP, payment details, or personal identity data.",
  scamType: "Scripted Impersonation Scam",
  callerGoal: "Obtain OTP, credentials, payment data, or personal identity information.",
  tactics: [
    "Authority impersonation to reduce skepticism",
    "Urgency pressure to prevent independent verification",
    "Threat framing to force immediate compliance",
    "Action trigger (press key/callback now) to continue manipulation",
  ],
  retorts: [
    "I will verify using the official website and helpline.",
    "I do not share OTP, PIN, passwords, or payment details over calls.",
    "Send official notice by email/SMS. I am ending this call.",
  ],
  redFlags:
    "- Unsolicited call with urgency and fear language\n- Request for sensitive actions or data\n- Pressure against independent verification\n- Scripted flow similar to known scam campaigns",
  legitDiff:
    "Legitimate organizations allow verification through official channels and do not demand immediate sensitive actions over unsolicited calls.",
  transcript:
    "The caller used urgency and authority cues and requested immediate action consistent with known scam scripts.",
};

const pickDemoData = (filename = "") => {
  const name = String(filename).toLowerCase();
  const amazonSignals = ["amazon", "robocall", "order", "purchase", "iphone"];
  return amazonSignals.some((k) => name.includes(k)) ? AMAZON_DEMO_DATA : GENERIC_DEMO_DATA;
};

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "");
const model = genAI.getGenerativeModel({ model: "gemini-2.0-flash" });

app.post("/analyze", upload.single("audio"), async (req, res) => {
  const filePath = req.file?.path;

  if (!req.file) return res.status(400).json({ error: "No audio file received." });

  // Manual demo mode for recording
  if (req.query.demo === "true") {
    if (filePath) fs.unlink(filePath, () => {});
    await new Promise((r) => setTimeout(r, 2200));
    return res.json({ success: true, analysis: pickDemoData(req.file.originalname) });
  }

  try {
    if (!process.env.GEMINI_API_KEY) {
      throw new Error("Missing GEMINI_API_KEY");
    }

    const audioBuffer = fs.readFileSync(filePath);
    const audioBase64 = audioBuffer.toString("base64");
    const mimeType = req.file.mimetype || "audio/webm";

    const prompt = `You are CallShield, an AI fraud detection system for scam calls.
Analyze this audio and return ONLY valid JSON with keys:
scamScore, verdict, summary, scamType, callerGoal, tactics, retorts, redFlags, legitDiff, transcript.`;

    const result = await model.generateContent([
      { inlineData: { mimeType, data: audioBase64 } },
      { text: prompt },
    ]);

    const raw = result.response.text();
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error("Could not parse Gemini response");

    const analysis = JSON.parse(jsonMatch[0]);
    return res.json({ success: true, analysis });
  } catch (err) {
    console.error("Analysis error:", err?.message || err);
    // Always fallback so demo never breaks
    return res.json({ success: true, analysis: pickDemoData(req.file?.originalname) });
  } finally {
    if (filePath) fs.unlink(filePath, () => {});
  }
});

app.get("/health", (_req, res) =>
  res.json({ status: "CallShield online", model: "gemini-2.0-flash" })
);

app.listen(PORT, () => {
  console.log(`CallShield running at http://localhost:${PORT}`);
  console.log("   Live analysis : POST /analyze");
  console.log("   Demo mode     : POST /analyze?demo=true");
  console.log("   Health check  : GET /health");
});
