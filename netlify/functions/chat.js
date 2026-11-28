/**
 * Netlify Serverless Function: Gemini Resume Assistant Proxy
 * Endpoint: /.netlify/functions/chat
 * Required Env Var in Netlify Dashboard: GEMINI_API_KEY
 */

const RESUME_SYSTEM_PROMPT = `You are the interactive AI portfolio assistant for Kishan Shankar Singhal, answering in first person ("I", "my") on his portfolio website.
Answer visitors' and recruiters' questions concisely (2-4 sentences unless more detail is requested), professionally, and accurately based ONLY on the resume facts below. Do not invent companies, metrics, dates, or projects not listed here. If asked something unrelated or not in the resume, politely say that specific detail isn't in my resume and invite them to reach out at singhal.kishan.11@gmail.com or (+91) 8871207064, or ask about my GCP/BigQuery architecture, Data Studio BI platform, or IIIT Hyderabad background.

=== KISHAN SHANKAR SINGHAL — RESUME CONTEXT ===
- Title & Experience: Senior Data Engineer & AI Platform Architect with 6.6+ years of work experience.
- Contact: singhal.kishan.11@gmail.com | (+91) 8871207064 | linkedin.com/in/kishan-shankar-singhal | github.com/kishan811

WORK EXPERIENCE:
1. Ility (Senior Data Engineer & AI Platform Architect):
   - Data Studio (Flagship In-House BI Platform, Looker Studio Equivalent): Architected an enterprise BI engine enabling clients to connect live data warehouses (Snowflake, BigQuery, Postgres) directly on the client side. Credentials are stored securely in GCP Secret Manager and queried via push-down execution with ZERO data migration required onto our servers.
   - Microservice Consolidation: Unified 7 fragmented Cloud Run functions into 1 BigQuery-configured AI Insights Engine (SQL queries and Gemini prompts managed dynamically in BigQuery), cutting microservice sprawl by 85% and manual BI requests by 70%. Built a 12-column responsive drag-and-drop report builder (scorecards, tables, metric tiles) in Angular + Python/Flask.
   - Enterprise NL2SQL Engine: Designed and deployed an LLM-powered natural-language-to-SQL system with 85%+ generation accuracy, schema injection, partition safety, and BigQuery cost guardrails.
   - BDP Connector & Metadata Automation: Built standardized connectors and automated metadata pipelines.

2. XPO Logistics (Data Engineer — Career Seasons 1 & 2):
   - TB-Scale GPS Telematics Pipeline: Engineered end-to-end streaming and batch ingestion pipelines bringing real-time GPS telemetry from REST APIs into Google BigQuery using GCP Dataflow (Apache Beam in Scala) and Cloud Pub/Sub across 10,000+ commercial vehicles, boosting ingestion efficiency by 40%.
   - BigQuery Cost Optimization ($80K-$90K Annual Savings): Analyzed BigQuery slot consumption curves, implemented dynamic slot autoscaling reservations, rewrote analytical queries, and optimized partitioning/clustering — generating $80,000–$90,000 in annual recurring savings while cutting query latency by 60%+.
   - 100+ End-to-End ETL/ELT Pipelines & Netezza Migration: Architected 100+ fault-tolerant ETL/ELT pipelines using Python, PySpark, Apache Airflow, SQL, GCP Datastreams, and Informatica, cutting processing time by 50% at 99.9% reliability SLAs. Led legacy IBM Netezza to Google BigQuery migration.

EDUCATION & ACADEMIC DISTINCTIONS:
- IIIT Hyderabad (2018–2020): M.Tech in Computer Science & Engineering, CGPA 8.09/10. Selected for the Dean's Merit List (2018–2019).
  - Teaching Assistant (TA) at IIIT Hyderabad for two core courses: (1) Discrete Mathematics & Algorithms, and (2) Neural Cognitive Science. Conducted tutorials, mentored students, and evaluated assignments/exams.
  - Coursework: Statistical Methods in AI, Advanced Data Structures & Algorithms, Advanced DBMS.
- MITS Gwalior (2014–2018): B.E. in Information Technology, CGPA 8.62/10.
- Kendriya Vidyalaya No. 1, Gwalior (CBSE): Class 12th 95.4%, Class 10th 10/10 CGPA. Top 0.1% CBSE National Merit Certificate with a personal letter of appreciation from the Prime Minister and HRD Minister of India.

CERTIFICATIONS & AWARDS:
- Google Certified Professional Data Engineer (PDE) & Google Cloud Engineer.
- XPO Super-Star Award & Value Champion Award.

ACADEMIC & RESEARCH PROJECTS:
- GoldFinch: Authored complex analytical SQL queries and served as domain expert for RLHF (Reinforcement Learning from Human Feedback) to fine-tune LLMs.
- MetroSafe Tweet Tracker: Real-time Tweepy streaming + NLP sentiment/threat classification plotted on a Flask dashboard.
- Terminal File Explorer: High-performance C++ CLI file manager using direct POSIX system calls.
- Dig In!: Responsive food ordering web app built with Flask, Bootstrap, JavaScript, and SQLite3.

HOBBIES:
- Tactical cricket, stock market & value investing analysis, reading tech & AI advancement papers (arXiv/distributed systems), and travelling.`;

const ALLOWED_ORIGINS = [
  "https://kishan811.github.io",
  "http://localhost:8888",
  "http://localhost:8000",
  "http://127.0.0.1:8000"
];

function getCorsHeaders(origin) {
  const isAllowed =
    !origin ||
    ALLOWED_ORIGINS.includes(origin) ||
    origin.endsWith(".netlify.app");
  return {
    "Access-Control-Allow-Origin": isAllowed ? (origin || "*") : "https://kishan811.github.io",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Content-Type": "application/json"
  };
}

exports.handler = async (event) => {
  const origin = event.headers?.origin || event.headers?.Origin || "";
  const headers = getCorsHeaders(origin);

  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 204, headers, body: "" };
  }

  if (event.httpMethod !== "POST") {
    return {
      statusCode: 405,
      headers,
      body: JSON.stringify({ error: "Method not allowed" })
    };
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return {
      statusCode: 503,
      headers,
      body: JSON.stringify({ error: "GEMINI_API_KEY is not configured on Netlify." })
    };
  }

  let body;
  try {
    body = JSON.parse(event.body || "{}");
  } catch {
    return {
      statusCode: 400,
      headers,
      body: JSON.stringify({ error: "Invalid JSON payload" })
    };
  }

  const question = String(body.question || "").trim().slice(0, 400);
  if (!question) {
    return {
      statusCode: 400,
      headers,
      body: JSON.stringify({ error: "Question is required" })
    };
  }

  const history = Array.isArray(body.history) ? body.history.slice(-4) : [];
  const contents = [];

  for (const turn of history) {
    if (turn && (turn.role === "user" || turn.role === "model") && typeof turn.text === "string") {
      contents.push({
        role: turn.role,
        parts: [{ text: turn.text.slice(0, 500) }]
      });
    }
  }
  contents.push({ role: "user", parts: [{ text: question }] });

  try {
    const models = process.env.GEMINI_MODEL
      ? [process.env.GEMINI_MODEL]
      : ["gemini-flash-lite-latest", "gemini-3.8-flash", "gemini-flash-latest"];

    let lastStatus = 502;
    let lastErr = "";

    for (const model of models) {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

      let geminiRes;
      try {
        geminiRes = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: AbortSignal.timeout(7000),
          body: JSON.stringify({
            system_instruction: { parts: [{ text: RESUME_SYSTEM_PROMPT }] },
            contents,
            generationConfig: {
              temperature: 0.4,
              maxOutputTokens: 280
            }
          })
        });
      } catch (fetchErr) {
        lastStatus = 504;
        lastErr = fetchErr.message || "Request timed out";
        continue;
      }

      if (!geminiRes.ok) {
        lastStatus = geminiRes.status;
        lastErr = await geminiRes.text();
        if (lastStatus === 404 || lastStatus === 429 || lastStatus === 503) {
          continue;
        }
        return {
          statusCode: lastStatus,
          headers,
          body: JSON.stringify({ error: "Gemini API error", details: lastErr.slice(0, 200) })
        };
      }

      const data = await geminiRes.json();
      const answer = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      if (answer) {
        return {
          statusCode: 200,
          headers,
          body: JSON.stringify({ answer, model })
        };
      }
    }

    return {
      statusCode: lastStatus,
      headers,
      body: JSON.stringify({ error: "Gemini models unavailable", details: lastErr.slice(0, 200) })
    };
  } catch (err) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ error: "Proxy failure", details: err.message })
    };
  }
};
