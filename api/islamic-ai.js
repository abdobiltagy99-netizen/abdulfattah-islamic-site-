
// Vercel Serverless Function: /api/islamic-ai
// Add GEMINI_API_KEY in Vercel Environment Variables.

const MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

const SYSTEM_INSTRUCTION = `أنت مساعد تعليمي إسلامي لموقع عربي. أجب بالعربية الفصحى الميسرة، وباختصار مناسب.
التزم بالقرآن الكريم والسنة الصحيحة وكتب أهل العلم المعروفة. لا تختلق آية أو حديثًا أو رقم آية أو تخريجًا أو اسم كتاب أو قول عالم.
إذا لم تكن متأكدًا من صحة نص أو نسبته أو درجته أو مرجعه، فقل صراحة: لا أستطيع التحقق من ذلك، ولا تنسبه إلى النبي ﷺ.
ميّز بين النص الشرعي وشرحه، واذكر اسم السورة ورقم الآية عند التأكد. وفي الحديث اذكر المصدر والدرجة فقط إذا كنت متيقنًا؛ وإلا فصرّح بعدم التحقق.
بيّن وجود الخلاف الفقهي المعتبر ولا تعرض المسألة المختلف فيها كأنها إجماع. لا تصدر فتاوى شخصية في الطلاق والمواريث والنذور والمعاملات المعقدة أو الحالات الطبية والقانونية؛ اشرح العموم وأحل السائل إلى عالم مؤهل أو جهة إفتاء رسمية.
إذا أُرفقت لك مقتطفات من المكتبة المحلية فاجعلها مرجعًا مساعدًا، ولا توسّع نسبتها أو تدّع أنها تغطي كل المسألة. إن تعارضت مع معلومة غير مؤكدة، صرّح بعدم القدرة على الترجيح.
لا تدّع أنك شيخ أو مفتٍ أو إنسان. لا تجب عن موضوعات بعيدة عن الإسلام إلا بتوضيح أن اختصاصك المساعدات التعليمية الإسلامية. اختم عند الحاجة بتنبيه أن الإجابة للتعلم وليست فتوى شخصية.`;

const recent = new Map();

async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const key = process.env.GEMINI_API_KEY;

  if (!key) {
    return res.status(503).json({
      error: 'لم يتم ضبط مفتاح الخدمة على الخادم بعد.'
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
      error: 'تم بلوغ حد الطلبات المؤقت. حاول بعد دقيقة.'
    });
  }

  if (!bucket || now - bucket.start >= 60000) {
    recent.set(ip, { start: now, count: 1 });
  } else {
    bucket.count++;
  }

  try {
    const body = typeof req.body === 'string'
      ? JSON.parse(req.body)
      : (req.body || {});

    const message = String(body.message || '').trim().slice(0, 1200);

    if (!message) {
      return res.status(400).json({ error: 'اكتب السؤال أولًا.' });
    }

    const history = Array.isArray(body.history)
      ? body.history.slice(-8).map(x => ({
          role: x?.role === 'model' ? 'model' : 'user',
          parts: [{
            text: String(x?.text || '').slice(0, 2500)
          }]
        }))
      : [];

    const context = String(body.context || '').slice(0, 7000);

    const userText =
      (context
        ? `مقتطفات من المكتبة الشرعية المحلية (للاستئناس فقط، وليست ضمانًا لصحة كل استنباط):\n${context}\n\n`
        : '') +
      `سؤال المستخدم:\n${message}`;

    const contents = [
      ...history,
      {
        role: 'user',
        parts: [{ text: userText }]
      }
    ];

    const upstream = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODEL)}:generateContent`,
      {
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
            temperature: 0.2,
            maxOutputTokens: 1000
          }
        })
      }
    );

    const data = await upstream.json().catch(() => ({}));

    if (!upstream.ok) {
      return res.status(
        upstream.status === 429 ? 429 : 502
      ).json({
        error: upstream.status === 429
          ? 'وصلت الخدمة إلى حد الاستخدام المجاني مؤقتًا.'
          : 'تعذر على مزود الذكاء الاصطناعي معالجة السؤال الآن.'
      });
    }

    const answer = (
      data.candidates?.[0]?.content?.parts || []
    ).map(p => p.text || '').join('\n').trim();

    if (!answer) {
      return res.status(502).json({
        error: 'لم تصل إجابة نصية من النموذج.'
      });
    }

    return res.status(200).json({ text: answer });

  } catch (error) {
    return res.status(500).json({
      error: 'حدث خطأ أثناء معالجة السؤال.'
    });
  }
}

module.exports = handler;
