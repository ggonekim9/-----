/**
 * Google翻译服务模块
 * 使用免费的Google翻译API进行文本翻译
 */

/**
 * 使用Google翻译API翻译文本
 * @param {string} text - 要翻译的文本
 * @param {Object} settings - 翻译设置
 * @returns {Promise<Object>} 翻译结果 {text, sourceLanguage, summary}
 */
async function translateWithGoogle(text, settings) {
  // 注意：这里使用的是免费的Google翻译接口
  // 生产环境建议使用官方API
  
  // Google翻译免费API的字符限制（单次请求约5000字符）
  const MAX_CHARS = 4500;
  
  // 如果文本过长，分段翻译
  if (text.length > MAX_CHARS) {
    return await translateLongTextWithGoogle(text, settings);
  }
  
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${settings.sourceLanguage}&tl=${settings.targetLanguage}&dt=t&q=${encodeURIComponent(text)}`;
  
  console.log('📡 Google翻译请求:', { 
    textLength: text.length, 
    sourceLanguage: settings.sourceLanguage,
    targetLanguage: settings.targetLanguage
  });
  
  try {
    const response = await fetch(url);
    
    if (!response.ok) {
      throw new Error(`HTTP错误: ${response.status}`);
    }
    
    const data = await response.json();
    console.log('Google翻译响应结构:', { 
      hasData: !!data, 
      firstArrayLength: data?.[0]?.length,
      sampleData: data?.[0]?.slice(0, 2)
    });
    
    if (!data || !data[0] || !Array.isArray(data[0])) {
      throw new Error('翻译响应格式错误');
    }
    
    // Google翻译会将长文本拆分成多个片段返回
    // data[0] 是一个数组，每个元素是 [翻译片段, 原文片段, null, null, ...]
    // 需要遍历所有片段并拼接
    let translatedText = '';
    for (let i = 0; i < data[0].length; i++) {
      if (data[0][i] && data[0][i][0]) {
        translatedText += data[0][i][0];
      }
    }
    
    if (!translatedText) {
      throw new Error('未获取到翻译结果');
    }
    
    console.log('✅ Google翻译完成:', { 
      originalLength: text.length, 
      translatedLength: translatedText.length,
      segments: data[0].length
    });
    
    return {
      text: translatedText,
      sourceLanguage: data[2] || settings.sourceLanguage,
      summary: null // Google翻译不提供总结，需要额外生成
    };
  } catch (error) {
    console.error('Google翻译错误:', error);
    throw new Error(`Google翻译服务不可用: ${error.message}`);
  }
}

/**
 * 处理超长文本的翻译（分段处理）
 * @param {string} text - 要翻译的长文本
 * @param {Object} settings - 翻译设置
 * @returns {Promise<Object>} 翻译结果
 */
async function translateLongTextWithGoogle(text, settings) {
  const MAX_CHARS = 4500;
  const segments = [];
  
  // 按句子分割文本（优先按句号、问号、感叹号分割）
  const sentences = text.match(/[^.!?。！？]+[.!?。！？]+|[^.!?。！？]+$/g) || [text];
  
  let currentSegment = '';
  
  for (const sentence of sentences) {
    if ((currentSegment + sentence).length > MAX_CHARS) {
      if (currentSegment) {
        segments.push(currentSegment);
        currentSegment = sentence;
      } else {
        // 单个句子超长，强制分割
        for (let i = 0; i < sentence.length; i += MAX_CHARS) {
          segments.push(sentence.slice(i, i + MAX_CHARS));
        }
      }
    } else {
      currentSegment += sentence;
    }
  }
  
  if (currentSegment) {
    segments.push(currentSegment);
  }
  
  console.log(`长文本分段翻译: 总长度 ${text.length}, 分为 ${segments.length} 段`);
  
  // 逐段翻译并合并结果
  const translatedSegments = [];
  for (let i = 0; i < segments.length; i++) {
    console.log(`翻译第 ${i + 1}/${segments.length} 段...`);
    try {
      const result = await translateWithGoogle(segments[i], settings);
      translatedSegments.push(result.text);
      
      // 避免请求过快被限流，添加延迟
      if (i < segments.length - 1) {
        await new Promise(resolve => setTimeout(resolve, 500));
      }
    } catch (error) {
      console.error(`第 ${i + 1} 段翻译失败:`, error);
      translatedSegments.push(`[翻译失败: ${error.message}]`);
    }
  }
  
  return {
    text: translatedSegments.join(''),
    sourceLanguage: settings.sourceLanguage,
    summary: null
  };
}

/**
 * 生成简单总结（基于规则）
 * @param {string} originalText - 原文
 * @param {string} translatedText - 译文
 * @param {string} sourceLanguage - 源语言代码
 * @param {string} targetLanguage - 目标语言代码
 * @returns {string} 总结文本
 */
function generateSimpleSummary(originalText, translatedText, sourceLanguage, targetLanguage) {
  const wordCount = originalText.split(/\s+/).length;
  const charCount = originalText.length;
  const sourceLangName = getLanguageName(sourceLanguage);
  const targetLangName = getLanguageName(targetLanguage);
  
  // 分析文本类型
  let textType = '一般文本';
  if (originalText.includes('?') || originalText.includes('？')) {
    textType = '疑问句';
  } else if (originalText.includes('!') || originalText.includes('！')) {
    textType = '感叹句';
  } else if (originalText.includes('@') || originalText.includes('http')) {
    textType = '包含链接或邮箱';
  } else if (/\d+/.test(originalText)) {
    textType = '包含数字信息';
  }
  
  // 生成总结
  let summary = `📊 翻译总结：将${charCount}个字符的${sourceLangName}${textType}翻译为${targetLangName}`;
  
  if (wordCount > 20) {
    summary += `，内容较长，建议仔细阅读`;
  } else if (wordCount < 5) {
    summary += `，内容简短`;
  }
  
  return summary;
}

/**
 * 获取语言名称
 * @param {string} code - 语言代码
 * @returns {string} 语言名称
 */
function getLanguageName(code) {
  const languages = {
    'zh-CN': '中文',
    'en': '英语',
    'ja': '日语',
    'ko': '韩语',
    'fr': '法语',
    'de': '德语',
    'es': '西班牙语',
    'ru': '俄语',
    'auto': '自动检测'
  };
  
  return languages[code] || '目标语言';
}
