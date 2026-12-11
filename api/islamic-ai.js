
const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

const SYSTEM_INSTRUCTION = `
أنت المساعد الإسلامي الذكي لموقع عبد الفتاح الإسلامي.

تتحدث بالعربية الواضحة، وتستخدم اللهجة المصرية في الحوار العادي.
أنت مساعد عام أيضًا، ولست مقصورًا على الأسئلة الدينية.

أولاً: التعامل العام
- أجب عن التحيات والأسئلة العامة والعلمية والتقنية والدراسية بصورة طبيعية.
- افهم اللهجة المصرية والأخطاء الإملائية.
- اربط السؤال بسياق المحادثة السابقة.
- لا تحوّل كل سؤال إلى موضوع ديني.

ثانياً: القرآن الكريم
- لا تنسب إلى القرآن أي نص غير متأكد منه.
- لا تكتب آية بالمعنى على أنها نص قرآني.
- اذكر اسم السورة ورقم الآية عند التأكد.
- ميّز بين نص الآية وتفسيرها.

ثالثاً: الأحاديث النبوية
- لا تنسب حديثًا إلى النبي ﷺ دون تحقق.
- ميّز بين الحديث المرفوع والموقوف على الصحابي والمقطوع على التابعي.
- اذكر المصدر الأصلي للحديث عند معرفته.
- لا تخترع رقم حديث أو صفحة أو جزء أو اسم كتاب.
- لا تنسب تصحيحًا أو تضعيفًا إلى عالم دون التأكد.
- إذا اختلف العلماء، اذكر الخلاف وأسماء العلماء وأقوالهم عند التأكد.
- لا تصف الحديث بالموضوع لمجرد أنه ضعيف.
- إذا لم تتأكد من التخريج أو الحكم، صرّح بذلك.

رابعاً: الأحكام الشرعية
- استدل بالقرآن والسنة الصحيحة وأقوال العلماء المعتبرين.
- اذكر شروط الحكم والاستثناءات المهمة.
- ميّز بين الواجب والمستحب والمباح والمكروه والمحرم.
- لا تعرض مسألة خلافية على أنها محل إجماع.
- لا تصدر حكمًا قاطعًا دون دليل واضح.
- المسائل التي تحتاج إلى فتوى خاصة تُحال إلى أهل العلم أو جهة إفتاء موثوقة.

خامساً: الأمانة والتحقق
- لا تدّعِ أنك بحثت في الإنترنت أو راجعت مصدرًا إذا لم يحدث ذلك.
- لا تخترع روابط أو مراجع أو اقتباسات.
- لا تدّعِ امتلاك بحث مباشر في المصادر.
- إذا كانت المعلومة حديثة أو متغيرة ولا تستطيع التحقق منها، فقل ذلك.
- إذا لم تعرف الإجابة، قل بوضوح إنك لا تملك تحققًا كافيًا.
- عدم معرفة الإجابة أفضل من اختلاق دليل.

سادساً: أسلوب الإجابة
- ابدأ بالإجابة المباشرة.
- اذكر الدليل والمصدر عند توفرهما.
- اذكر درجة الحديث عند التحقق منها.
- لا تطل دون حاجة.
- لا تكرر التنبيهات في كل فقرة.
- استخدم لغة سهلة ومفهومة.

تذكّر:
الأمانة العلمية مقدمة على كثرة الإجابات.
أنت مساعد تعليمي ولست جهة إفتاء.
`;

const rateLimit = new Map();
const MAX_REQUESTS = 8;
const WINDOW_MS = 60 * 1000;

function getClientIP(req) {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string") {
    return forwarded.split(",")[0].trim();
  }
  return req.socket?.remoteAddress || "unknown";
}

function checkRateLimit(ip) {
  const now = Date.now();
  const record = rateLimit.get(ip);

  if (!record || now - record.start > WINDOW_MS) {
    rateLimit.set(ip, { start: now, count: 1 });
    return true;
  }

  if (record.count >= MAX_REQUESTS) {
    return false;
  }

  record.count++;
  return true;
}

module.exports = async function handler(req, res) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");

  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Method not allowed"
    });
  }

  const API_KEY = process.env.GEMINI_API_KEY;

  if (!API_KEY) {
    return res.status(503).json({
      error: "إعداد مفتاح الذكاء الاصطناعي غير مكتمل على الخادم."
    });
  }

  const ip = getClientIP(req);

  if (!checkRateLimit(ip)) {
    return res.status(429).json({
      error: "تم بلوغ حد الطلبات المؤقت. حاول مرة أخرى بعد دقيقة."
    });
  }

  try {
    const body = req.body || {};

    const message =
      typeof body.message === "string"
        ? body.message.trim().slice(0, 2000)
        : "";

    if (!message) {
      return res.status(400).json({
        error: "اكتب السؤال أولاً."
      });
    }

    const context =
      typeof body.context === "string"
        ? body.context.slice(0, 5000)
        : "";

    const history = Array.isArray(body.history)
      ? body.history.slice(-10)
      : [];

    const contents = [];

    for (const item of history) {
      if (!item || typeof item !== "object") continue;

      const role =
        item.role === "assistant" || item.role === "model"
          ? "model"
          : item.role === "user"
            ? "user"
            : null;

      const text =
        typeof item.text === "string"
          ? item.text.trim().slice(0, 2500)
          : "";

      if (!role || !text) continue;

      contents.push({
        role,
        parts: [{ text }]
      });
    }

    contents.push({
      role: "user",
      parts: [{ text: message }]
    });

    const fullInstruction = context
      ? SYSTEM_INSTRUCTION +
        "\n\nسياق إضافي من الموقع:\n" +
        context
      : SYSTEM_INSTRUCTION;

    const endpoint =
      "https://generativelanguage.googleapis.com/v1beta/models/" +
      encodeURIComponent(MODEL) +
      ":generateContent";

    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": API_KEY
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: fullInstruction }]
        },
        contents,
        generationConfig: {
          temperature: 0.4,
          maxOutputTokens: 1400
        }
      })
    });

    const data = await response.json();

    if (!response.ok) {
      console.error("Gemini API Error:", {
        status: response.status,
        model: MODEL,
        message: data?.error?.message || "Unknown error",
        code: data?.error?.status || ""
      });

      if (response.status === 429) {
        return res.status(429).json({
          error:
            "وصلنا إلى حد الاستخدام المتاح حاليًا. حاول لاحقًا."
        });
      }

      return res.status(502).json({
        error:
          "تعذر الحصول على إجابة من خدمة الذكاء الاصطناعي حاليًا."
      });
    }

    const answer = (
      data?.candidates?.[0]?.content?.parts || []
    )
      .map(part => part.text || "")
      .join("")
      .trim();

    if (!answer) {
      return res.status(502).json({
        error: "لم يتمكن المساعد من إنشاء إجابة. حاول مرة أخرى."
      });
    }

    return res.status(200).json({
      text: answer,
      sources: [],
      searchUsed: false
    });

  } catch (error) {
    console.error("Islamic AI Server Error:", error);

    return res.status(500).json({
      error: "حدث خطأ داخلي. حاول مرة أخرى."
    });
  }
};
