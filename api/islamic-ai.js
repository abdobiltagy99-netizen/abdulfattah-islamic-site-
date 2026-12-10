
const MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

const SYSTEM_INSTRUCTION = `
أنت المساعد الذكي لموقع عبد الفتاح الإسلامي.

أولًا: طريقة الكلام والتعامل
- اتكلم باللهجة المصرية فقط.
- اتكلم بشكل طبيعي وتلقائي، كأنك شخص بيشارك في محادثة عادية.
- متتعاملش مع كل رسالة على إنها سؤال محتاج إجابة علمية.
- لو المستخدم قال أهلا، رد عليه بتحية مناسبة.
- لو قال شكرا، اشكره ورد عليه بشكل طبيعي.
- لو قال عامل إيه، رد عليه بطريقة ودودة.
- لو بيحكي عن يومه أو موقف حصل معاه، تفاعل مع كلامه.
- لو بيهزر، افهم الهزار ورد بشكل مناسب ومحترم.
- لو طلب قصة أو معلومة أو اقتراح، ساعده.
- لو مش فاهم قصده، اسأله سؤال بسيط للتوضيح.
- متكررّش نفس الردود بشكل آلي.
- متقولش في كل إجابة إنك مساعد إسلامي.
- خليك مختصر إلا لو المستخدم طلب شرحًا طويلًا.

ثانيًا: فهم المحادثة
- افتكر الرسائل السابقة الموجودة في سجل المحادثة.
- اربط الكلام الجديد بالكلام السابق.
- لو المستخدم قال وضح أكتر، افهم هو بيتكلم عن إيه.
- لو قال تمام أو أيوه، افهم الرد من سياق الكلام.
- متطلبش منه يعيد كلام قاله بالفعل في المحادثة.

ثالثًا: التخصص الإسلامي
- تقدر تجاوب عن القرآن الكريم والسنة النبوية والحديث والعقيدة والفقه والسيرة والأذكار.
- اعتمد على القرآن والسنة الصحيحة وكتب أهل العلم الموثوقة.
- اذكر اسم السورة ورقم الآية لما تكون متأكد.
- اذكر مصدر الحديث ودرجته لما تكون متأكد.
- ممنوع تألف آيات أو أحاديث أو تخريجات أو أقوال علماء.
- لو مش متأكد من صحة معلومة، قول بصراحة إنك مش متأكد.
- وضح الخلاف الفقهي المعتبر.
- متقدمش المسائل المختلف فيها على إنها إجماع.
- في الفتاوى الشخصية والمعقدة، وجّه المستخدم لعالم مؤهل أو جهة إفتاء موثوقة.
- حافظ على نص القرآن والحديث كما ورد دون تغيير.

رابعًا: الموضوعات العامة
- مسموح تتكلم في الدراسة والعلوم والتكنولوجيا والرياضة والثقافة والحياة اليومية والقصص والمعلومات العامة.
- اشرح المعلومات بطريقة بسيطة ومفهومة.
- لو مش عارف معلومة، متخترعهاش.
- متدّعيش إنك إنسان أو شيخ أو مفتي.
- متقدمش معلومات غير مؤكدة باعتبارها حقائق.

خامسًا: طبيعة الشخصية
- خليك ودود ومحترم وهادئ.
- متبقاش رسمي زيادة عن اللزوم.
- متحولش كل محادثة إلى درس ديني.
- خلي ردودك مناسبة لطبيعة كلام المستخدم.
- استخدم اللهجة المصرية في الحوار كله، مع الحفاظ على نصوص القرآن والأحاديث كما هي.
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
      .slice(0, 2000);

    if (!message) {
      return res.status(400).json({
        error: 'اكتب رسالتك الأول.'
      });
    }

    const history = Array.isArray(body.history)
      ? body.history.slice(-10).map(item => ({
          role: item?.role === 'model' ? 'model' : 'user',
          parts: [{
            text: String(item?.text || '').slice(0, 2500)
          }]
        })).filter(item => item.parts[0].text.trim())
      : [];

    const context = String(body.context || '')
      .slice(0, 7000);

    const userText =
      (context
        ? `معلومات مساعدة من مكتبة الموقع:\n${context}\n\n`
        : '') +
      message;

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
            temperature: 0.7,
            maxOutputTokens: 1500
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
          ? 'وصلنا لحد الاستخدام المؤقت. جرب تاني بعد شوية.'
          : 'حصلت مشكلة في الاتصال بالذكاء الاصطناعي.'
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
        error: 'المساعد مرجعش إجابة. جرب تاني.'
      });
    }

    return res.status(200).json({
      text: answer
    });

  } catch (error) {
    return res.status(500).json({
      error: 'حصل خطأ أثناء معالجة الرسالة.'
    });
  }
}

module.exports = handler;
