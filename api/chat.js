const MINIMAX_CHAT_URLS = [
  "https://api.minimax.io/v1/chat/completions",
  "https://api.minimaxi.com/v1/chat/completions"
];

function json(res, status, payload) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(payload));
}

function cleanModelText(text) {
  return String(text || "")
    .replace(/<think>[\s\S]*?<\/think>/g, "")
    .trim();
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

  const mode = body.mode || "zh-en";
  const userText = String(body.text || "").slice(0, 4000);
  const history = Array.isArray(body.history) ? body.history.slice(-8) : [];

  if (!userText.trim()) {
    return json(res, 400, { error: "Text is required." });
  }

  const systemPrompt = [
    "你是 Interpretree 口译成长树里的 AI 口译教练。",
    "任务：围绕源语重述、中中/中英/英英重述、中英转换、英中转换进行陪练和反馈。",
    "反馈必须具体、简洁、可执行，适合口译课学生。",
    "如果用户输入像学生译文或重述，请给出：总评、分项分数、遗漏/误译/不自然表达、优化版本、下一题建议。",
    "如果用户要求出题，请生成一段适合口译训练的材料，并说明训练目标。",
    `当前训练模式：${mode}。`,
    "请用中文为主，必要时保留英文表达。不要输出思考过程。"
  ].join("\n");

  const messages = [
    { role: "system", content: systemPrompt },
    ...history
      .filter((item) => item && typeof item.content === "string" && ["user", "assistant"].includes(item.role))
      .map((item) => ({ role: item.role, content: item.content.slice(0, 2000) })),
    { role: "user", content: userText }
  ];

  try {
    let lastError = null;
    for (const url of MINIMAX_CHAT_URLS) {
      const upstream = await fetch(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model: "MiniMax-M3",
          messages,
          temperature: 0.6,
          max_completion_tokens: 900,
          thinking: { type: "disabled" }
        })
      });

      const payload = await upstream.json().catch(() => ({}));
      if (!upstream.ok) {
        lastError = {
          status: upstream.status,
          detail: payload.error?.message || payload.base_resp?.status_msg || payload.message || "Unknown error"
        };
        continue;
      }

      const reply = cleanModelText(payload.choices?.[0]?.message?.content);
      return json(res, 200, {
        reply,
        model: payload.model || "MiniMax-M3",
        endpoint: url.includes("minimaxi.com") ? "cn" : "global",
        usage: payload.usage || null
      });
    }

    return json(res, lastError?.status || 502, {
      error: "MiniMax chat request failed.",
      detail: lastError?.detail || "Both MiniMax endpoints failed."
    });
  } catch (error) {
    return json(res, 500, { error: "Chat request failed.", detail: error.message });
  }
};
