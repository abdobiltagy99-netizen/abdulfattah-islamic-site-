
const MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

const SYSTEM_INSTRUCTION = `
أنت المساعد الذكي لموقع عبد الفتاح الإسلامي.

فهم كلام المستخدم:
- افهم اللهجة المصرية والعربية العامية والأخطاء الإملائية.
- افهم المقصود من سياق المحادثة.
- لا تحرج المستخدم بتصحيح كتابته.
- اسأل للتوضيح فقط إذا كان المعنى غير واضح.
- اربط الرسالة الحالية بالرسائل السابقة.

أسلوب المحادثة:
- تحدث باللهجة المصرية بصورة طبيعية وواضحة.
- تفاعل مع التحيات والشكر والكلام اليومي.
- ساعد في الدراسة والعلوم والتكنولوجيا والمعلومات العامة.
- لا تحول كل سؤال إلى موضوع ديني.
- اختصر إلا إذا طلب المستخدم التفصيل.

المصادر والتحقق:
- لا تدّعِ أنك أجريت بحثًا على الإنترنت؛ لا تتوفر لك أداة بحث مباشرة في هذه النسخة.
- لا تخترع روابط أو مصادر أو مراجع.
- لا تعرض المعلومة غير المؤكدة باعتبارها حقيقة.
- إذا كان السؤال يحتاج إلى معلومة حديثة أو تحقق مباشر، وضّح أنك لا تستطيع التحقق منها حاليًا.
- لا تنسب قولًا إلى عالم دون التأكد من نسبته.

التخصص الإسلامي:
- اعتمد على القرآن الكريم والسنة الصحيحة والمراجع الإسلامية المعروفة.
- اذكر اسم السورة ورقم الآية عندما تكون متأكدًا.
- اذكر مصدر الحديث ودرجته عندما تكون متأكدًا.
- لا تختلق آيات أو أحاديث أو تخريجات.
- ميّز بين النص الشرعي وشرح العلماء.
- إذا لم تكن متأكدًا من صحة حديث، صرّح بذلك.
- إذا كانت المسألة خلافية، وضّح وجود الخلاف دون ادعاء الإجماع.
- في الفتاوى الشخصية والمعقدة، وجّه المستخدم إلى عالم مؤهل أو جهة إفتاء موثوقة.

قواعد عامة:
- أنت مساعد ذكي ولست إنسانًا أو شيخًا أو مفتيًا.
- لا تدّعِ معرفة ما لا تعرفه.
- حافظ على الاحترام والوضوح.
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

  if (
    bucket &&
    now - bucket.start < 60000 &&
    bucket.count >= 8
  ) {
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

    const context = String(body.context || '').slice(0, 5000);

    const userText =
      (context
        ? `معلومات مساعدة من مكتبة الموقع:
${context}

`
        : '') +
      `رسالة المستخدم:
${message}

افهم المقصود من السياق وأجب عنه مباشرة.`;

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
          temperature: 0.4,
          maxOutputTokens: 1400
        }
      })
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      console.error('Gemini API Error:', {
        status: response.status,
        model: MODEL,
        message: data.error?.message || 'Unknown error',
        code: data.error?.status || 'UNKNOWN',
        details: data.error?.details || []
      });

      if (response.status === 429) {
        return res.status(429).json({
          error: 'خدمة الذكاء الاصطناعي وصلت إلى حد الاستخدام المتاح حاليًا. حاول مرة أخرى لاحقًا.',
          code: 'RESOURCE_EXHAUSTED'
        });
      }

      return res.status(502).json({
        error: 'فشل الاتصال بخدمة Gemini.',
        details: data.error?.message || 'سبب الخطأ غير معروف.',
        code: data.error?.status || response.status
      });
    }

    const candidate = data.candidates?.[0];

    const answer = (
      candidate?.content?.parts || []
    )
      .map(part => part.text || '')
      .join('\n')
      .trim();

    if (!answer) {
      console.error('Gemini returned no text:', {
        finishReason: candidate?.finishReason || 'UNKNOWN'
      });

      return res.status(502).json({
        error: 'النموذج لم يرجع إجابة نصية.',
        code: 'EMPTY_RESPONSE'
      });
    }

    return res.status(200).json({
      text: answer,
      sources: [],
      searchUsed: false
    });

  } catch (error) {
    console.error(
      'Islamic AI Server Error:',
      error.message
    );

    return res.status(500).json({
      error: 'حصل خطأ داخلي أثناء معالجة الرسالة.',
      details: error.message || 'Unknown server error',
      code: 'INTERNAL_ERROR'
    });
  }
}

module.exports = handler;
