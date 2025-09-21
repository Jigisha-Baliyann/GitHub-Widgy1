const express = require("express");
const { createCanvas } = require("canvas");

const app = express();
const PORT = process.env.PORT || 3000;

// Utility: group events by day (UTC)
function groupByDay(events) {
  const map = {};
  events.forEach(e => {
    const day = new Date(e.created_at).toISOString().split("T")[0];
    map[day] = (map[day] || 0) + 1;
  });
  return map;
}

// Compute longest streak
function calcStreak(days) {
  const sorted = Object.keys(days).sort();
  let maxStreak = 0, current = 0, last = null;

  sorted.forEach(d => {
    const date = new Date(d);
    if (last && (date - last === 86400000)) {
      current++;
    } else {
      current = 1;
    }
    maxStreak = Math.max(maxStreak, current);
    last = date;
  });
  return maxStreak;
}

// Language nickname + color map
const langMap = {
  JavaScript: { label: "⚡ JavaScript", color: "#f1e05a" },
  TypeScript: { label: "🌀 TypeScript", color: "#3178c6" },
  Python: { label: "🐍 Python", color: "#3572A5" },
  Java: { label: "☕ Java", color: "#b07219" },
  C: { label: "🔧 C", color: "#555555" },
  "C++": { label: "💻 C++", color: "#f34b7d" },
  Go: { label: "🐹 Go", color: "#00ADD8" },
  Rust: { label: "🦀 Rust", color: "#dea584" },
  PHP: { label: "🐘 PHP", color: "#4F5D95" }
};

// Draw a rounded badge
function drawBadge(ctx, x, y, text, color) {
  const paddingX = 8, paddingY = 4;
  const radius = 6;
  const textWidth = ctx.measureText(text).width;
  const w = textWidth + paddingX * 2;
  const h = 22;

  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();

  ctx.fillStyle = color;
  ctx.fill();

  ctx.fillStyle = "#fff";
  ctx.font = "14px Sans-serif";
  ctx.fillText(text, x + paddingX, y + h - paddingY);
}

app.get("/api/card", async (req, res) => {
  try {
    const username = req.query.username;
    if (!username) return res.status(400).send("Missing username");

    // Fetch GitHub public events
    const eventsRes = await fetch(`https://api.github.com/users/${username}/events/public`);
    if (!eventsRes.ok) throw new Error("GitHub Events API error: " + eventsRes.status);
    const events = await eventsRes.json();

    // Fetch repos for language affinity
    const repoRes = await fetch(`https://api.github.com/users/${username}/repos?per_page=100`);
    if (!repoRes.ok) throw new Error("GitHub Repos API error: " + repoRes.status);
    const repos = await repoRes.json();

    // --- Process Stats ---
    const pushes = events.filter(e => e.type === "PushEvent");
    const prs = events.filter(e => e.type === "PullRequestEvent");
    const issues = events.filter(e => e.type === "IssuesEvent");

    const days = groupByDay(pushes);
    const streak = calcStreak(days);

    // Language counts
    const langCount = {};
    repos.forEach(r => {
      if (r.language) {
        langCount[r.language] = (langCount[r.language] || 0) + 1;
      }
    });
    const sortedLangs = Object.entries(langCount).sort((a, b) => b[1] - a[1]);
    const topLangs = sortedLangs.slice(0, 2);

    // --- Canvas Drawing ---
    const width = 600, height = 320;
    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext("2d");

    // Card background with border
    ctx.fillStyle = "#0d1117";
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = "#30363d";
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, width - 4, height - 4);

    // Username
    ctx.fillStyle = "#fff";
    ctx.font = "bold 24px Sans-serif";
    ctx.fillText(username, 20, 40);

    // Personality
    ctx.font = "16px Sans-serif";
    ctx.fillStyle = "#58a6ff";
    ctx.fillText("Flexible Coder 📘", 20, 70);

    // Language badges
    let badgeX = 20, badgeY = 95;
    ctx.font = "14px Sans-serif";
    topLangs.forEach(([lang]) => {
      const info = langMap[lang] || { label: lang, color: "#666" };
      drawBadge(ctx, badgeX, badgeY, info.label, info.color);
      badgeX += ctx.measureText(info.label).width + 60;
    });

    // Activity chart (last 7 days pushes)
    const barX = 400, barY = 60, barW = 12, barH = 60; // shorter bars
    const sortedDates = Object.keys(days).sort();
    const last7Dates = sortedDates.slice(-7);
    const commitsPerDay = last7Dates.map(d => days[d]);
    const maxCommits = Math.max(...commitsPerDay, 1);

    commitsPerDay.forEach((c, i) => {
      const h = (c / maxCommits) * barH;
      ctx.fillStyle = "#2ea043";
      ctx.fillRect(barX + i * (barW + 20), barY + (barH - h), barW, h);

      // Day label (further below bars)
      const dayName = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"][
        new Date(last7Dates[i]).getUTCDay()
      ];
      ctx.fillStyle = "#aaa";
      ctx.font = "12px Sans-serif";
      ctx.fillText(dayName, barX + i * (barW + 20) - 4, barY + barH + 20);
    });

    ctx.fillStyle = "#aaa";
    ctx.font = "14px Sans-serif";
    ctx.fillText("Activity (UTC)", barX, barY - 10);

    // Stats
    ctx.fillStyle = "#fff";
    ctx.font = "16px Sans-serif";
    ctx.fillText(`Recent pushes: ${pushes.length}`, 20, 160);
    ctx.fillText(`PRs: ${prs.length} | Issues: ${issues.length}`, 20, 185);

    // Streak info
    ctx.fillText(`💪 Longest Streak: ${streak}d`, 20, 215);

    // Collaboration style
    ctx.fillText(`Collab: ${prs.length > issues.length ? "Builder" : "Explorer"}`, 20, 240);

    // Footer
    ctx.fillStyle = "#888";
    ctx.font = "12px Sans-serif";
    ctx.fillText("GitHub Insights Widget", 20, 305);

    // Send as PNG
    res.setHeader("Content-Type", "image/png");
    res.send(canvas.toBuffer());

  } catch (err) {
    console.error("Error:", err);
    res.status(500).send("Internal Server Error: " + err.message);
  }
});

app.listen(PORT, () => console.log(`✅ Running at http://localhost:${PORT}`));
