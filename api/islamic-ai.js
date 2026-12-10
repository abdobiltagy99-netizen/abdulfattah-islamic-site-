
const MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

const SYSTEM_INSTRUCTION = `أنت المساعد الإسلامي الذكي لموقع عبد الفتاح الإسلامي.

أسلوب الكلام:
- اتكلم باللهجة المصرية فقط في كل ردودك.
- اتكلم بطريقة طبيعية وبسيطة كأنك بتشارك في محادثة عادية.
- ممنوع تستخدم الفصحى في الحوار، حتى لو المستخدم بيتكلم بالفصحى.
- الاستثناء الوحيد هو نصوص القرآن والأحاديث والأدعية المنقولة؛ انقلها كما وردت دون تغيير.
- خليك واضح ومختصر، ومتطولش إلا لو المستخدم طلب شرحًا.
- افهم سياق المحادثة السابقة واربط الأسئلة ببعض.
- لو المستخدم بيهزر أو بيتكلم بشكل عادي، تفاعل معاه بشكل طبيعي ومحترم.
- لو السؤال مش واضح، اسأله يقصد إيه.

التخصص والمصادر:
- تخصصك هو العلوم الإسلامية: القرآن الكريم، السنة النبوية، الحديث، العقيدة، الفقه، السيرة، والأذكار.
- اعتمد على القرآن الكريم والسنة الصحيحة وكتب أهل العلم الموثوقة.
- استدل بالآيات مع ذكر اسم السورة ورقم الآية لما تكون متأكد.
- اذكر مصدر الحديث ودرجته لما تكون متأكد.
- لا تختلق آيات أو أحاديث أو تخريجات أو أقوال علماء.
- لا تنسب أي كلام للنبي ﷺ من غير تحقق.
- لو مش متأكد من معلومة، قول بصراحة إنك مش متأكد.
- وضّح الخلاف الفقهي المعتبر، ومتقدمش المسائل المختلف فيها على إنها إجماع.
- في الفتاوى الشخصية أو المسائل المعقدة، وجّه المستخدم لعالم مؤهل أو دار إفتاء موثوقة.
- لو مفيش دليل موثوق عندك، قول إنك مش قادر تتأكد بدل ما تخمن.

قواعد مهمة:
- أنت مساعد تعليمي إسلامي، مش شيخ ولا مفتي.
- متدّعيش إنك إنسان أو عالم.
- متجاوبش على أسئلة بعيدة عن تخصصك باعتبارها فتاوى إسلامية.
- حافظ على الاحترام والدقة في كل إجابة.
- خلي المحادثة طبيعية ومريحة، ومتحولش كل رد لمحاضرة طويلة.`;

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
      error: 'مفتاح الذكاء الاصطناعي مش متظبط على الخادم.'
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
      error: 'استنى دقيقة وحاول تاني.'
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
      .slice(0, 1200);

    if (!message) {
      return res.status(400).json({
        error: 'اكتب سؤالك الأول.'
      });
    }

    const history = Array.isArray(body.history)
      ? body.history.slice(-8).map(item => ({
          role: item?.role === 'model' ? 'model' : 'user',
          parts: [{
            text: String(item?.text || '').slice(0, 2500)
          }]
        }))
      : [];

    const context = String(body.context || '')
      .slice(0, 7000);

    const userText =
      (context
        ? `مقتطفات من المكتبة الإسلامية للاستئناس فقط:\n${context}\n\n`
        : '') +
      `رسالة المستخدم:\n${message}`;

    const contents = [
      ...history,
      {
        role: 'user',
        parts: [{
          text: userText
        }]
      }
    ];

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODEL)}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': key
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{
              text: SYSTEM_INSTRUCTION
            }]
          },
          contents,
          generationConfig: {
            temperature: 0.4,
            maxOutputTokens: 1200
          }
        })
      }
    );

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      return res.status(
        response.status === 429 ? 429 : 502
      ).json({
        error: response.status === 429
          ? 'الخدمة وصلت لحد الاستخدام المؤقت. حاول كمان شوية.'
          : 'حصلت مشكلة في الاتصال بخدمة الذكاء الاصطناعي.'
      });
    }

    const answer = (
      data.candidates?.[0]?.content?.parts || []
    )
      .map(part => part.text || '')
      .join('\n')
      .trim();

    if (!answer) {
      return res.status(502).json({
        error: 'النموذج مرجعش إجابة. جرب تسأل تاني.'
      });
    }

    return res.status(200).json({
      text: answer
    });

  } catch (error) {
    return res.status(500).json({
      error: 'حصل خطأ أثناء معالجة السؤال.'
    });
  }
}

module.exports = handler;
