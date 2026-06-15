const MINIMAX_TTS_URLS = [
  "https://api.minimax.io/v1/t2a_v2",
  "https://api.minimaxi.com/v1/t2a_v2"
];

function json(res, status, payload) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(payload));
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return json(res, 405, { error: "Method not allowed" });
  }

  const apiKey = process.env.MINIMAX_API_KEY;
  if (!apiKey) {
    return json(res, 500, { error: "MINIMAX_API_KEY is not configured on the server." });
  }

  let body;
  try {
    body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
  } catch {
    return json(res, 400, { error: "Invalid JSON body." });
  }

  const text = String(body.text || "").trim().slice(0, 3000);
  if (!text) {
    return json(res, 400, { error: "Text is required." });
  }

  try {
    let lastError = null;
    for (const url of MINIMAX_TTS_URLS) {
      const upstream = await fetch(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model: "speech-2.8-turbo",
          text,
          stream: false,
          language_boost: "auto",
          output_format: "hex",
          voice_setting: {
            voice_id: body.voiceId || "English_expressive_narrator",
            speed: Number(body.speed || 1),
            vol: 1,
            pitch: 0
          },
          audio_setting: {
            sample_rate: 32000,
            bitrate: 128000,
            format: "mp3",
            channel: 1
          }
        })
      });

      const payload = await upstream.json().catch(() => ({}));
      if (!upstream.ok || payload.base_resp?.status_code !== 0) {
        lastError = {
          status: upstream.status || 500,
          detail: payload.base_resp?.status_msg || payload.message || "Unknown error"
        };
        continue;
      }

      const hexAudio = payload.data?.audio;
      if (!hexAudio) {
        lastError = { status: 500, detail: "MiniMax did not return audio data." };
        continue;
      }

      const audioBase64 = Buffer.from(hexAudio, "hex").toString("base64");
      return json(res, 200, {
        audioUrl: `data:audio/mpeg;base64,${audioBase64}`,
        endpoint: url.includes("minimaxi.com") ? "cn" : "global",
        info: payload.extra_info || null
      });
    }

    return json(res, lastError?.status || 502, {
      error: "MiniMax TTS request failed.",
      detail: lastError?.detail || "Both MiniMax endpoints failed."
    });
  } catch (error) {
    return json(res, 500, { error: "TTS request failed.", detail: error.message });
  }
};
