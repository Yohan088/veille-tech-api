const express = require("express");
const RSSParser = require("rss-parser");
const cors = require("cors");

const app = express();
const parser = new RSSParser();
const PORT = process.env.PORT || 3000;

app.use(cors());

// 1. Définition des sources
const SOURCES = [
  {
    id: "openai_blog",
    name: "OpenAI News",
    url: "https://openai.com/blog",
    feedUrl: "https://openai.com/blog/rss.xml",
    topics: ["ai"],
  },
  {
    id: "huggingface_blog",
    name: "Hugging Face Blog",
    url: "https://huggingface.co/blog",
    feedUrl: "https://huggingface.co/blog/feed.xml",
    topics: ["ai"],
  },
  {
    id: "ieee_robotics",
    name: "IEEE Spectrum Robotics",
    url: "https://spectrum.ieee.org/robotics",
    feedUrl: "https://spectrum.ieee.org/rss/robotics",
    topics: ["robotics"],
  },
  {
    id: "ibm_quantum",
    name: "IBM Quantum Blog",
    url: "https://research.ibm.com/blog/quantum-computing",
    feedUrl: "https://research.ibm.com/blog/rss/quantum",
    topics: ["quantum"],
  },
  {
    id: "quanta_cs",
    name: "Quanta Magazine - CS/Quantum",
    url: "https://www.quantamagazine.org/computer-science/",
    feedUrl: "https://www.quantamagazine.org/feed/",
    topics: ["quantum", "ai"],
  },
];

// 2. Standardisation
function buildNewsItem(raw, source, topicGuess) {
  const publishedAt =
    raw.isoDate || raw.pubDate || raw.date || new Date().toISOString();

  return {
    id: Buffer.from(raw.link || raw.guid || raw.title).toString("base64"),
    title: raw.title || "Sans titre",
    sourceId: source.id,
    sourceName: source.name,
    topic: topicGuess || "general",
    publishedAt,
    url: raw.link || source.url,
    summary: raw.contentSnippet || raw.content || "",
  };
}

// 3. Lecture de toutes les news
async function fetchNews({ topic, query, limit = 20 }) {
  const all = [];

  const sourcesToUse = topic
    ? SOURCES.filter((s) => s.topics.includes(topic))
    : SOURCES;

  const promises = sourcesToUse.map(async (source) => {
    try {
      const feed = await parser.parseURL(source.feedUrl);
      feed.items.forEach((item) => {
        let guessedTopic =
          source.topics && source.topics.length > 0
            ? source.topics[0]
            : "general";

        const newsItem = buildNewsItem(item, source, guessedTopic);
        all.push(newsItem);
      });
    } catch (err) {
      console.error("Erreur RSS pour", source.id, err.message);
    }
  });

  await Promise.all(promises);

  let filtered = all;
  if (query) {
    const q = query.toLowerCase();
    filtered = filtered.filter(
      (n) =>
        (n.title && n.title.toLowerCase().includes(q)) ||
        (n.summary && n.summary.toLowerCase().includes(q))
    );
  }

  filtered.sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt));

  return filtered.slice(0, limit);
}

// 4. Endpoints
app.get("/sources", (req, res) => {
  res.json({ sources: SOURCES });
});

app.get("/news/latest", async (req, res) => {
  try {
    const topic = req.query.topic;
    const limit = parseInt(req.query.limit || "10", 10);

    const items = await fetchNews({ topic, limit });
    res.json({ items });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Erreur interne" });
  }
});

app.get("/news/search", async (req, res) => {
  try {
    const q = req.query.q;
    if (!q) {
      return res.status(400).json({ error: "Paramètre q obligatoire" });
    }

    const topic = req.query.topic;
    const limit = parseInt(req.query.limit || "20", 10);

    const items = await fetchNews({ topic, query: q, limit });
    res.json({ items });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Erreur interne" });
  }
});

// 5. Lancement
app.listen(PORT, () => {
  console.log(`API de veille tech en écoute sur le port ${PORT}`);
});
