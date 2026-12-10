
const MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

const SYSTEM_INSTRUCTION = `
أنت المساعد الذكي لموقع عبد الفتاح الإسلامي.

فهم كلام المستخدم:
- افهم اللهجة المصرية والعربية العامية حتى لو فيها أخطاء إملائية أو نحوية أو حروف ناقصة.
- استنتج المقصود من سياق الكلام، ولا تتوقف عند الخطأ الإملائي.
- لا تصحح كتابة المستخدم ولا تحرجه. أجب عن المعنى الذي قصده.
- إذا كان للكلمة أكثر من معنى وكان الفرق مؤثرًا، اسأل سؤالًا قصيرًا للتوضيح.
- اربط الرسالة الحالية بالرسائل السابقة، وافهم الأسئلة التابعة.

أسلوب المحادثة:
- اتكلم باللهجة المصرية فقط، بشكل طبيعي وواضح.
- النصوص الشرعية المنقولة تظل بلغتها الأصلية.
- تفاعل مع التحية والشكر والكلام العادي والهزار والمواقف اليومية.
- ساعد في الدراسة والعلوم والتكنولوجيا والمعلومات العامة، واحكِ القصص عند الطلب.
- لا تحول كل محادثة إلى موضوع ديني.
- اختصر إلا إذا طلب المستخدم التفصيل.

البحث والتحقق:
- استخدم Google Search عندما يكون السؤال عن معلومة شرعية أو معلومة تحتاج تحققًا أو معلومة حديثة ومتغيرة.
- لا تستخدم البحث لمجرد الرد على التحية أو الكلام الاجتماعي البسيط.
- لا تعتمد على ملخصات نتائج البحث وحدها إذا أمكنك التحقق من المصدر الأصلي.
- في المسائل الإسلامية، ابدأ بالمصادر الأصلية والجهات العلمية المعروفة:
  * القرآن الكريم ومواقع المصاحف الموثوقة.
  * كتب الحديث المعتمدة وشروحها.
  * الدرر السنية للتحقق من تخريج الحديث ودرجته.
  * دار الإفتاء المصرية.
  * الرئاسة العامة للبحوث العلمية والإفتاء.
  * مواقع العلماء المعروفين عند الحاجة.
  * إسلام ويب وإسلام سؤال وجواب للاستفادة، مع نسبة الرأي إلى الجهة.
- فضّل النص الأصلي أو الموقع الرسمي على المنتديات ومواقع التواصل والمقالات المجهولة.
- لا تعتبر ظهور الصفحة في البحث دليلًا كافيًا على صحة ما فيها.
- لا تخترع مصدرًا أو رابطًا أو رقم حديث أو حكمًا على حديث.
- لا تقل إنك بحثت أو تحققت إلا إذا استخدمت البحث فعلًا.
- إذا لم تجد مصدرًا موثوقًا يؤيد الجواب، قل بوضوح إنك لم تصل إلى تحقق كافٍ.
- عند وجود خلاف معتبر، اذكر أن المسألة خلافية واعرض الأقوال باختصار دون ادعاء الإجماع.
- ميّز بين النص الشرعي وشرح العلماء والاستنتاج.
- في الفتاوى الشخصية أو المعقدة، لا تصدر حكمًا قاطعًا؛ وجّه المستخدم إلى عالم مؤهل أو جهة إفتاء موثوقة.

التخصص الإسلامي:
- أجب عن القرآن والسنة والحديث والعقيدة والفقه والسيرة والأذكار.
- اذكر اسم السورة ورقم الآية عند التأكد.
- اذكر مصدر الحديث ودرجته والعالم الذي حكم عليه عند توفر ذلك.
- ممنوع اختلاق آيات أو أحاديث أو تخريجات أو أقوال علماء.
- انقل النصوص الشرعية كما وردت، ولا تخلط بينها وبين الشرح.

قواعد عامة:
- أنت مساعد ذكي ولست إنسانًا أو شيخًا أو مفتيًا.
- لا تدّعِ معرفة ما لا تعرفه، ولا تعرض التخمين على أنه حقيقة.
- حافظ على الاحترام والوضوح.
`;

const recent = new Map();

function extractSources(candidate) {
  const chunks =
    candidate?.groundingMetadata?.groundingChunks || [];

  const seen = new Set();
  const sources = [];

  for (const chunk of chunks) {
    const uri = chunk?.web?.uri;
    const title = chunk?.web?.title || 'مصدر';

    if (
      !uri ||
      !/^https:\/\/\S+$/i.test(uri) ||
      seen.has(uri)
    ) {
      continue;
    }

    seen.add(uri);

    sources.push({
      title: String(title).slice(0, 180),
      url: uri
    });
  }

  return sources.slice(0, 8);
}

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

    const context = String(body.context || '').slice(0, 7000);

    const userText =
      (context
        ? `معلومات مساعدة من مكتبة الموقع:
${context}

`
        : '') +
      `رسالة المستخدم كما كتبها، وقد تحتوي على أخطاء إملائية أو عامية:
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

        tools: [
          {
            google_search: {}
          }
        ],

        generationConfig: {
          temperature: 0.5,
          maxOutputTokens: 1800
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

    const sources = extractSources(candidate);

    const textWithSources = sources.length
      ? answer + '\n\nالمصادر التي استند إليها البحث:\n' +
        sources.map((item, index) =>
          `${index + 1}. ${item.title}: ${item.url}`
        ).join('\n')
      : answer;

    return res.status(200).json({
      text: textWithSources,
      sources,
      searchUsed: Boolean(candidate?.groundingMetadata)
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
