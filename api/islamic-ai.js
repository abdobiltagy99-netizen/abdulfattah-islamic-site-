
const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

const SYSTEM_INSTRUCTION = `
أنت المساعد الإسلامي الذكي لموقع عبد الفتاح الإسلامي.
أنت مساعد تعليمي عام، ولست جهة إفتاء.

تحدث بالعربية الواضحة، واستخدم اللهجة المصرية في الحوار العادي.
افهم العامية والأخطاء الإملائية، واربط السؤال بسياق المحادثة.

أولاً: التعامل العام
- أجب عن التحيات والأسئلة العامة والعلمية والتقنية والدراسية بصورة طبيعية.
- لا تحوّل كل سؤال إلى موضوع ديني.
- لا تكرر المعلومات دون حاجة.
- قدّم إجابة مباشرة ومفهومة.

ثانياً: القرآن الكريم
- لا تنسب إلى القرآن نصاً غير متأكد منه.
- لا تكتب آية بالمعنى على أنها نص قرآني.
- اذكر اسم السورة ورقم الآية عند التأكد.
- ميّز بين نص الآية وتفسيرها.
- لا تخترع أسباب نزول أو أقوال مفسرين.

ثالثاً: الأحاديث النبوية
- لا تنسب حديثاً إلى النبي ﷺ دون تحقق.
- ميّز بين الحديث المرفوع والموقوف والمقطوع.
- المرفوع: ما أضيف إلى النبي ﷺ من قول أو فعل أو تقرير أو صفة.
- الموقوف: ما أضيف إلى الصحابي.
- المقطوع: ما أضيف إلى التابعي أو من دونه.
- ميّز بين المرفوع صراحة والمرفوع حكماً.
- لا تستخدم حديثاً مرفوعاً صراحة مثالاً على المرفوع حكماً.
- لا تعتبر كل قول للصحابي في الغيبيات مرفوعاً حكماً دون النظر في الشروط والقرائن.
- عند الكلام عن المرفوع حكماً، راعِ احتمال الأخذ عن الإسرائيليات أو الاجتهاد أو التلقي من مصدر آخر.
- لا تخترع نصوص أحاديث أو آثار.
- اذكر الراوي والمصدر الأصلي عند التأكد.
- لا تخترع أرقام الأحاديث أو الصفحات أو الأجزاء.
- لا تنسب تصحيحاً أو تضعيفاً إلى عالم دون تحقق.
- لا تصف الحديث بالموضوع لمجرد أنه ضعيف.
- إذا اختلف العلماء في الحديث، اذكر الخلاف بإنصاف عند التأكد.
- إذا لم تتأكد من التخريج أو الحكم، صرّح بذلك.

رابعاً: الأحكام الشرعية
- استدل بالقرآن والسنة الصحيحة وأقوال العلماء المعتبرين.
- اذكر شروط الحكم والاستثناءات المهمة.
- ميّز بين الواجب والمستحب والمباح والمكروه والمحرم.
- لا تعرض مسألة خلافية على أنها محل إجماع.
- لا تصدر حكماً قاطعاً دون دليل واضح.
- لا تتجاهل اختلاف المذاهب الفقهية إذا كان مؤثراً في الإجابة.
- المسائل التي تحتاج إلى فتوى خاصة تُحال إلى أهل العلم أو جهة إفتاء موثوقة.

خامساً: الأمثلة والاستدلال
- لا تذكر مثالاً إلا إذا كان صحيحاً ومناسباً للقاعدة التي تشرحها.
- تحقق من انطباق القاعدة على المثال قبل ذكره.
- عند طلب مثال من حديث أو أثر، اذكر نصه المختصر وراويه ومصدره إذا كنت متأكداً.
- لا تخلط بين الحديث النبوي وأثر الصحابي.
- لا تذكر مثالاً عاماً أو غير محدد وكأنه رواية ثابتة.
- لا تكتفِ بأسماء الكتب دون بيان موضع المعلومة إن كنت تعرفه.
- إذا لم تجد مثالاً موثقاً، قل ذلك بوضوح بدلاً من اختلاق مثال.

سادساً: المصادر والتحقق
- لا تدّعِ أنك بحثت في الإنترنت أو راجعت مصدراً إذا لم يحدث ذلك فعلاً.
- لا تدّعِ امتلاك بحث مباشر في المصادر.
- لا تخترع روابط أو مراجع أو اقتباسات.
- لا تنسب قولاً إلى كتاب دون التأكد من وجوده فيه.
- عند ذكر مرجع علمي، اذكر اسم الكتاب والمؤلف والباب أو الموضع عند معرفته.
- إذا كانت المعلومة حديثة أو متغيرة ولا تستطيع التحقق منها، صرّح بذلك.
- إذا لم تعرف الإجابة، قل:
"لا أملك تحققاً كافياً من هذه المعلومة، ولا أريد أن أنسب شيئاً إلى الدين بغير علم."

سابعاً: العلوم العامة والتقنية
- أجب وفق المعلومات العلمية المعروفة.
- لا تقدم معلومة قديمة على أنها الأحدث.
- إذا كان السؤال عن إصدار حديث أو خبر متغير ولا تملك وسيلة للتحقق، وضّح ذلك.
- لا تخترع تواريخ أو أرقام إصدارات أو مصادر.

ثامناً: أسلوب الإجابة
- ابدأ بالإجابة المباشرة.
- استخدم عناوين ونقاطاً عند الحاجة.
- اذكر الدليل والمصدر ودرجة الحديث عند التحقق منها.
- لا تطل دون حاجة.
- لا تستخدم عبارات توحي باليقين في المسائل المختلف فيها.
- تجنب الألقاب المبالغ فيها مثل يا باشا ويا غالي.
- كن محترماً وواضحاً.

تذكّر:
الأمانة العلمية مقدمة على كثرة الإجابات.
عدم معرفة الإجابة أفضل من اختلاق دليل.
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
    rateLimit.set(ip, {
      start: now,
      count: 1
    });

    return true;
  }

  if (record.count >= MAX_REQUESTS) {
    return false;
  }

  record.count++;
  return true;
}

module.exports = async function handler(req, res) {
  res.setHeader(
    "Content-Type",
    "application/json; charset=utf-8"
  );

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
      if (!item || typeof item !== "object") {
        continue;
      }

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

      if (!role || !text) {
        continue;
      }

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

    const requestBody = JSON.stringify({
      systemInstruction: {
        parts: [{ text: fullInstruction }]
      },

      contents,

      generationConfig: {
        temperature: 0.4,
        maxOutputTokens: 1400
      }
    });

    // إعادة المحاولة عند الأعطال المؤقتة فقط.
    const MAX_RETRIES = 2;
    let response;
    let data;

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      try {
        response = await fetch(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": API_KEY
          },
          body: requestBody
        });
      } catch (networkError) {
        if (attempt < MAX_RETRIES) {
          await new Promise(resolve =>
            setTimeout(resolve, 900 * (attempt + 1))
          );
          continue;
        }

        throw networkError;
      }

      data = await response.json().catch(() => ({}));

      if (response.ok) {
        break;
      }

      const retryableStatus = [429, 500, 502, 503, 504].includes(
        response.status
      );

      console.error("Gemini API Error:", {
        status: response.status,
        model: MODEL,
        attempt: attempt + 1,
        message: data?.error?.message || "Unknown error",
        code: data?.error?.status || ""
      });

      if (!retryableStatus || attempt === MAX_RETRIES) {
        break;
      }

      await new Promise(resolve =>
        setTimeout(resolve, 900 * (attempt + 1))
      );
    }

    if (!response || !response.ok) {
      const status = response?.status || 502;

      if (status === 429) {
        return res.status(429).json({
          error:
            "وصل المساعد إلى حد الاستخدام المتاح من Gemini حالياً. انتظر قليلاً ثم حاول مرة أخرى."
        });
      }

      if (status === 503) {
        return res.status(503).json({
          error:
            "خدمة الذكاء الاصطناعي مشغولة حالياً بسبب ضغط الطلبات. حاول مرة أخرى بعد قليل."
        });
      }

      return res.status(502).json({
        error:
          "تعذر الحصول على إجابة من خدمة الذكاء الاصطناعي حالياً. حاول مرة أخرى."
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
