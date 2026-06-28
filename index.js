require("dotenv").config();
const express = require("express");
const axios = require("axios");
const path = require("path");

const app = express();
app.use(express.static(path.join(__dirname, "public")));

const {
  DISCORD_CLIENT_ID,
  DISCORD_CLIENT_SECRET,
  DISCORD_BOT_TOKEN,
  GUILD_ID,
  VERIFIED_ROLE_ID,
  BASE_URL,
  PORT = 3000,
} = process.env;

const REDIRECT_URI = `${BASE_URL}/callback`;
const OAUTH_URL = `https://discord.com/oauth2/authorize?client_id=${DISCORD_CLIENT_ID}&redirect_uri=${encodeURIComponent(REDIRECT_URI)}&response_type=code&scope=identify+guilds.join`;

// ── Strona główna ─────────────────────────────────────────────────────────────
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

// ── Redirect do Discord OAuth2 ────────────────────────────────────────────────
app.get("/verify", (req, res) => {
  res.redirect(OAUTH_URL);
});

// ── Callback po autoryzacji ───────────────────────────────────────────────────
app.get("/callback", async (req, res) => {
  const { code } = req.query;
  if (!code) return res.redirect("/?error=no_code");

  try {
    // 1. Zamień code na access token
    const tokenRes = await axios.post(
      "https://discord.com/api/oauth2/token",
      new URLSearchParams({
        client_id: DISCORD_CLIENT_ID,
        client_secret: DISCORD_CLIENT_SECRET,
        grant_type: "authorization_code",
        code,
        redirect_uri: REDIRECT_URI,
      }),
      { headers: { "Content-Type": "application/x-www-form-urlencoded" } }
    );

    const { access_token } = tokenRes.data;

    // 2. Pobierz dane usera
    const userRes = await axios.get("https://discord.com/api/users/@me", {
      headers: { Authorization: `Bearer ${access_token}` },
    });

    const user = userRes.data;

    // 3. Dodaj usera do serwera (jeśli nie jest)
    await axios.put(
      `https://discord.com/api/guilds/${GUILD_ID}/members/${user.id}`,
      { access_token },
      { headers: { Authorization: `Bot ${DISCORD_BOT_TOKEN}`, "Content-Type": "application/json" } }
    ).catch(() => {}); // Ignoruj jeśli już jest na serwerze

    // 4. Nadaj rangę Verified
    await axios.put(
      `https://discord.com/api/guilds/${GUILD_ID}/members/${user.id}/roles/${VERIFIED_ROLE_ID}`,
      {},
      { headers: { Authorization: `Bot ${DISCORD_BOT_TOKEN}` } }
    );

    // 5. Redirect na stronę sukcesu
    res.redirect(`/?verified=1&user=${encodeURIComponent(user.username)}`);
  } catch (err) {
    console.error("[VERIFY ERROR]", err?.response?.data || err.message);
    res.redirect("/?error=failed");
  }
});

app.listen(PORT, () => {
  console.log(`✅ Verify server działa na porcie ${PORT}`);
  console.log(`🔗 URL: ${BASE_URL}`);
});
