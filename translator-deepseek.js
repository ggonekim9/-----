/**
 * DeepSeek AI翻译服务模块
 * 使用DeepSeek API进行智能翻译和总结生成
 */

/**
 * 使用DeepSeek进行AI翻译
 * @param {string} text - 要翻译的文本
 * @param {Object} settings - 翻译设置
 * @returns {Promise<Object>} 翻译结果 {text, sourceLanguage, summary}
 */
async function translateWithDeepSeek(text, settings) {
  // 检查是否配置了API密钥
  const apiKey = DEEPSEEK_CONFIG?.apiKey || settings.customApiKey;
  const apiUrl = DEEPSEEK_CONFIG?.apiUrl || settings.customApiUrl || 'https://api.deepseek.com';
  
  if (!apiKey || apiKey === 'your_api_key_here') {
    throw new Error('请先配置DeepSeek API密钥');
  }
  
  const targetLangName = getLanguageName(settings.targetLanguage);
  
  // 构建翻译提示词
  const prompt = `请将以下文本翻译成${targetLangName}，保持原文的语气、风格和格式：

${text}

要求：
1. 准确传达原文含义
2. 保持专业术语的准确性
3. 符合目标语言的表达习惯
4. 只输出翻译结果，不要添加任何解释

翻译：`;

  console.log('📡 DeepSeek翻译请求:', { 
    apiUrl, 
    textLength: text.length,
    targetLanguage: targetLangName
  });

  try {
    const response = await fetch(`${apiUrl}/v1/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: 'deepseek-chat',
        messages: [
          {
            role: 'system',
            content: '你是一个专业的翻译助手，能够准确理解上下文并提供高质量的翻译。翻译时要保持原文的语气、风格和专业性。'
          },
          {
            role: 'user',
            content: prompt
          }
        ],
        max_tokens: Math.min(text.length * 3, 4000),
        temperature: 0.3,
        stream: false
      })
    });
    
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      console.error('❌ DeepSeek翻译API错误:', response.status, errorData);
      throw new Error(`DeepSeek API错误: ${response.status}`);
    }
    
    const data = await response.json();
    
    if (!data.choices || !data.choices[0] || !data.choices[0].message) {
      console.error('❌ DeepSeek API响应格式错误');
      throw new Error('API响应格式错误');
    }
    
    const translatedText = data.choices[0].message.content.trim();
    
    console.log('✅ DeepSeek翻译完成:', { 
      originalLength: text.length, 
      translatedLength: translatedText.length,
      usage: data.usage
    });
    
    return {
      text: translatedText,
      sourceLanguage: settings.sourceLanguage || 'auto',
      summary: null // 翻译不生成总结，总结由单独的函数生成
    };
  } catch (error) {
    console.error('❌ DeepSeek翻译失败:', error);
    throw new Error(`DeepSeek翻译失败: ${error.message}`);
  }
}

/**
 * 使用DeepSeek生成智能总结
 * @param {string} originalText - 原文
 * @param {string} translatedText - 译文
 * @param {string} sourceLanguage - 源语言代码
 * @param {string} targetLanguage - 目标语言代码
 * @param {Object} settings - 用户设置
 * @returns {Promise<string>} 总结文本
 */
async function generateSummaryWithDeepSeek(originalText, translatedText, sourceLanguage, targetLanguage, settings) {
  // 检查是否配置了API密钥（优先使用config.js中的配置）
  const apiKey = DEEPSEEK_CONFIG?.apiKey || settings.customApiKey;
  const apiUrl = DEEPSEEK_CONFIG?.apiUrl || settings.customApiUrl || 'https://api.deepseek.com';
  
  if (!apiKey || apiKey === 'your_api_key_here') {
    console.warn('⚠️ 未配置DeepSeek API密钥，使用简单总结');
    return generateSimpleSummary(originalText, translatedText, sourceLanguage, targetLanguage);
  }
  
  const sourceLangName = getLanguageName(sourceLanguage);
  const targetLangName = getLanguageName(targetLanguage);
  
  // 根据文本长度决定总结的详细程度
  let maxTokens = 60;
  let summaryLength = '一句话';
  
  if (originalText.length > 500) {
    maxTokens = 100;
    summaryLength = '简短';
  } else if (originalText.length > 200) {
    maxTokens = 80;
    summaryLength = '简洁';
  }
  
  const prompt = `请为以下翻译内容生成${summaryLength}总结（不超过50字）：

原文（${sourceLangName}）：${originalText.slice(0, 300)}${originalText.length > 300 ? '...' : ''}
译文（${targetLangName}）：${translatedText.slice(0, 300)}${translatedText.length > 300 ? '...' : ''}

要求：
1. 用中文总结翻译的主要内容或核心要点
2. 简洁明了，突出重点
3. 不超过50个字

总结：`;

  console.log('📡 DeepSeek总结请求:', { 
    apiUrl, 
    textLength: originalText.length,
    maxTokens 
  });

  try {
    const response = await fetch(`${apiUrl}/v1/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: 'deepseek-chat',
        messages: [
          {
            role: 'system',
            content: '你是一个专业的翻译总结助手，擅长用简洁的语言概括翻译内容的核心要点。'
          },
          {
            role: 'user',
            content: prompt
          }
        ],
        max_tokens: maxTokens,
        temperature: 0.3,
        stream: false
      })
    });
    
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      console.error('❌ DeepSeek总结API错误:', response.status, errorData);
      console.warn('⚠️ 降级为简单总结');
      return generateSimpleSummary(originalText, translatedText, sourceLanguage, targetLanguage);
    }
    
    const data = await response.json();
    
    if (!data.choices || !data.choices[0] || !data.choices[0].message) {
      console.error('❌ DeepSeek API响应格式错误');
      console.warn('⚠️ 降级为简单总结');
      return generateSimpleSummary(originalText, translatedText, sourceLanguage, targetLanguage);
    }
    
    const summary = data.choices[0].message.content.trim();
    
    console.log('✅ DeepSeek总结完成:', { 
      summaryLength: summary.length,
      usage: data.usage
    });
    console.log('💬 总结内容:', summary);
    
    return `💡 ${summary}`;
  } catch (error) {
    console.error('❌ DeepSeek总结生成失败:', error);
    console.warn('⚠️ 降级为简单总结');
    return generateSimpleSummary(originalText, translatedText, sourceLanguage, targetLanguage);
  }
}

/**
 * 生成简单总结（基于规则）- 降级方案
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
