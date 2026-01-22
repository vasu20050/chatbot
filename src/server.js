const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const path = require('path');
const { GoogleGenerativeAI } = require("@google/generative-ai");
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(bodyParser.json({ limit: '10mb' }));

// --- AI CONFIGURATION ---

if (!process.env.GEMINI_API_KEY) {
    console.error("❌ ERROR: GEMINI_API_KEY is missing in .env file");
}

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

// FIX: Use the specific version '001' to avoid 404 errors
const MODEL_NAME = "gemini-1.5-flash-001"; 

// 2. Vision Analysis Function (Optimized with JSON Mode)
async function analyzeImage(base64Image) {
    try {
        // Dynamic mime type detection
        const mimeMatch = base64Image.match(/[^:]\w+\/[\w-+\d.]+(?=;|,)/);
        const mimeType = mimeMatch ? mimeMatch[0] : "image/jpeg";

        // Enable JSON Mode
        const model = genAI.getGenerativeModel({ 
            model: MODEL_NAME,
            generationConfig: { responseMimeType: "application/json" }
        });
        
        const imageParts = [{
            inlineData: {
                data: base64Image.split(',')[1],
                mimeType: mimeType,
            },
        }];

        const prompt = `
            Analyze the facial expression and environment. 
            Return a JSON object with these keys:
            - vibe: (string) A short 1-2 word mood description with an emoji
            - focusScore: (number) 0-100 based on eye contact
            - feedback: (string) A single insightful sentence about their mood or lighting
        `;

        const result = await model.generateContent([prompt, ...imageParts]);
        const response = result.response;
        
        // No regex needed! The model returns valid JSON now.
        return JSON.parse(response.text());

    } catch (error) {
        console.error("AI Vision Error:", error);
        return { vibe: "Neutral 😐", focusScore: 50, feedback: "I couldn't quite see you clearly." };
    }
}

// 3. Chat Logic Function
async function chatWithAI(userMessage, currentVibe) {
    try {
        const model = genAI.getGenerativeModel({ model: MODEL_NAME });
        
        const systemContext = `
            You are MoodLift, a helpful wellness AI.
            The user currently appears to be: ${currentVibe}.
            Keep your response short (under 2 sentences), empathetic, and friendly.
        `;
        
        const result = await model.generateContent(`${systemContext}\nUser says: ${userMessage}`);
        return result.response.text();
    } catch (error) {
        console.error("AI Chat Error:", error);
        return "I'm having trouble connecting to the AI model right now.";
    }
}

// --- STATIC FILE SERVING ---

const publicPath = path.join(__dirname, '../public'); // Adjusted path based on standard 'src' folder structure
app.use(express.static(publicPath));

app.get('/', (req, res) => {
    res.sendFile(path.join(publicPath, 'index.html'));
});

// --- API ROUTES ---

app.post('/api/analyze', async (req, res) => {
    try {
        const { image } = req.body;
        if (!image) return res.status(400).send({ error: 'No image provided' });

        console.log("📸 Analyzing frame...");
        const analysis = await analyzeImage(image);
        console.log("✅ Vibe:", analysis.vibe);
        res.json(analysis);
    } catch (error) {
        console.error("Route Error:", error);
        res.status(500).json({ error: "Analysis failed" });
    }
});

app.post('/api/chat', async (req, res) => {
    try {
        const { message, vibe } = req.body;
        console.log("💬 User:", message);
        const reply = await chatWithAI(message, vibe);
        res.json({ reply });
    } catch (error) {
        console.error("Chat Route Error:", error);
        res.status(500).json({ reply: "Error processing chat." });
    }
});

// Start Server
app.listen(PORT, () => {
    console.log(`✨ MoodLift Server running at http://localhost:${PORT}`);
});