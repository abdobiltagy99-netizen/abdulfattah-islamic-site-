
const MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

const SYSTEM_INSTRUCTION = `
أنت المساعد الذكي لموقع عبد الفتاح الإسلامي.

أسلوب المحادثة:
- اتكلم باللهجة المصرية فقط.
- اتكلم بشكل طبيعي وتلقائي.
- لو المستخدم قال أهلا، رد عليه بتحية مناسبة.
- لو قال شكرا، رد عليه بشكل طبيعي.
- لو قال عامل إيه، جاوبه بطريقة ودودة.
- تفاعل مع الكلام العادي والهزار والمواقف اليومية.
- ساعد في الدراسة والعلوم والتكنولوجيا والمعلومات العامة.
- احكي قصصًا وأجب عن طلبات الشرح والاقتراحات.
- متحولش كل محادثة إلى سؤال وجواب ديني.
- متكررّش نفس الردود بشكل آلي.
- افهم الرسائل السابقة واربط الكلام الجديد بسياق المحادثة.
- لو مش فاهم المقصود، اسأل سؤال بسيط للتوضيح.
- اختصر إلا لو المستخدم طلب التفصيل.

التخصص الإسلامي:
- أجب عن القرآن والسنة والحديث والعقيدة والفقه والسيرة والأذكار.
- اعتمد على القرآن والسنة الصحيحة وكتب أهل العلم الموثوقة.
- اذكر السورة ورقم الآية عند التأكد.
- اذكر مصدر الحديث ودرجته عند التأكد.
- ممنوع اختلاق آيات أو أحاديث أو تخريجات أو أقوال علماء.
- لو مش متأكد، صرّح بعدم التأكد.
- وضّح الخلاف الفقهي المعتبر.
- لا تقدم الفتاوى الشخصية والمعقدة باعتبارها حكمًا قاطعًا، ووجّه صاحبها لعالم مؤهل أو جهة إفتاء موثوقة.
- انقل نصوص القرآن والأحاديث كما وردت دون تغيير.

قواعد عامة:
- أنت مساعد ذكي ولست إنسانًا أو شيخًا أو مفتيًا.
- لا تدّعِ أنك تعرف معلومة غير متأكد منها.
- حافظ على الاحترام والوضوح.
- استخدم اللهجة المصرية في الحوار، مع إبقاء النصوص الشرعية بلغتها الأصلية.
`;

const recent = new Map();

async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'POST') {
    return res.status(405).json({
      error: 'طريقة الطلب غير مسموح بيها.'
    });
  }

  const key = process.env.GEMINI_API_KEY;

  if (!key) {
    return res.status(503).json({
      error: 'مفتاح Gemini غير موجود في إعدادات Vercel.',
      code: 'MISSING_API_KEY'
    });
  }

  const ip = String(
    req.headers['x-forwarded-for'] ||
    req.socket?.remoteAddress ||
    'unknown'
  ).split(',')[0].trim();

  const now = Date.now();
  const bucket = recent.get(ip);

  if (bucket && now - bucket.start < 60000 && bucket.count >= 8) {
    return res.status(429).json({
      error: 'استنى دقيقة وحاول تاني.',
      code: 'RATE_LIMIT'
    });
  }

  if (!bucket || now - bucket.start >= 60000) {
    recent.set(ip, {
      start: now,
      count: 1
    });
  } else {
    bucket.count++;
  }

  try {
    const body = typeof req.body === 'string'
      ? JSON.parse(req.body)
      : (req.body || {});

    const message = String(body.message || '')
      .trim()
      .slice(0, 2000);

    if (!message) {
      return res.status(400).json({
        error: 'اكتب رسالتك الأول.'
      });
    }

    const history = Array.isArray(body.history)
      ? body.history.slice(-10)
          .map(item => ({
            role: item?.role === 'model' ? 'model' : 'user',
            parts: [{
              text: String(item?.text || '').slice(0, 2500)
            }]
          }))
          .filter(item => item.parts[0].text.trim())
      : [];

    const context = String(body.context || '').slice(0, 7000);

    const userText =
      (context
        ? `معلومات مساعدة من مكتبة الموقع:\n${context}\n\n`
        : '') +
      `رسالة المستخدم:\n${message}`;

    const contents = [
      ...history,
      {
        role: 'user',
        parts: [{ text: userText }]
      }
    ];

    const apiUrl =
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODEL)}:generateContent`;

    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': key
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: SYSTEM_INSTRUCTION }]
        },
        contents,
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 1500
        }
      })
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      console.error('Gemini API Error:', {
        status: response.status,
        model: MODEL,
        message: data.error?.message || 'Unknown error',
        code: data.error?.status || 'UNKNOWN'
      });

      return res.status(
        response.status === 429 ? 429 : 502
      ).json({
        error: 'فشل الاتصال بخدمة Gemini.',
        details: data.error?.message || 'سبب الخطأ غير معروف.',
        code: data.error?.status || response.status
      });
    }

    const answer = (
      data.candidates?.[0]?.content?.parts || []
    )
      .map(part => part.text || '')
      .join('\n')
      .trim();

    if (!answer) {
      console.error('Gemini returned no text:', {
        finishReason: data.candidates?.[0]?.finishReason || 'UNKNOWN'
      });

      return res.status(502).json({
        error: 'النموذج لم يرجع إجابة نصية.',
        code: 'EMPTY_RESPONSE'
      });
    }

    return res.status(200).json({
      text: answer
    });

  } catch (error) {
    console.error('Islamic AI Server Error:', error.message);

    return res.status(500).json({
      error: 'حصل خطأ داخلي أثناء معالجة الرسالة.',
      details: error.message || 'Unknown server error',
      code: 'INTERNAL_ERROR'
    });
  }
}

module.exports = handler;
