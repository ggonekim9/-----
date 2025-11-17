/**
 * 后台服务工作脚本 - 处理插件的核心逻辑
 * 负责管理翻译API调用、存储设置、上下文菜单等
 */

// 导入配置和翻译模块
importScripts('config.js');
importScripts('translator-google.js');
importScripts('translator-deepseek.js');

// 插件安装时的初始化
chrome.runtime.onInstalled.addListener(() => {
  console.log('AI翻译朗读器插件已安装');
  
  // 初始化默认设置
  chrome.storage.sync.set({
    targetLanguage: 'zh-CN',
    sourceLanguage: 'auto',
    enableAutoTranslation: false,
    enableTTS: true,
    autoRead: false, // 自动朗读翻译结果
    ttsSpeed: 1.0,
    ttsVoice: 'default',
    aiProvider: 'google', // google, deepseek, openai, custom, local
    localModelType: 'en-zh', // en-zh, m2m100, nllb-600m
    customApiKey: '',
    customApiUrl: '',
    enableSummary: false, // 启用翻译总结（默认关闭）
    enableInsight: true, // 启用个人见解增强（默认开启）
    summaryProvider: 'simple', // simple, deepseek（根据enableSummary自动切换）
    customSummaryUrl: '' // 自定义总结API地址
  });
  
  // 创建右键菜单
  createContextMenus();
});

/**
 * 创建右键上下文菜单
 */
function createContextMenus() {
  chrome.contextMenus.create({
    id: 'translateSelection',
    title: '翻译选中文本',
    contexts: ['selection']
  });
  
  chrome.contextMenus.create({
    id: 'translateAndRead',
    title: '翻译并朗读',
    contexts: ['selection']
  });
  
  chrome.contextMenus.create({
    id: 'readOriginal',
    title: '朗读原文',
    contexts: ['selection']
  });
}

/**
 * 处理右键菜单点击事件
 */
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  const selectedText = info.selectionText;
  
  switch (info.menuItemId) {
    case 'translateSelection':
      await handleTranslateSelection(selectedText, tab.id);
      break;
    case 'translateAndRead':
      await handleTranslateAndRead(selectedText, tab.id);
      break;
    case 'readOriginal':
      await handleReadOriginal(selectedText);
      break;
  }
});

/**
 * 处理翻译选中文本
 */
async function handleTranslateSelection(text, tabId) {
  try {
    const translation = await translateText(text);
    
    // 发送翻译结果到内容脚本
    chrome.tabs.sendMessage(tabId, {
      action: 'showTranslation',
      originalText: text,
      translatedText: translation.text,
      sourceLanguage: translation.sourceLanguage
    });
  } catch (error) {
    console.error('翻译失败:', error);
    chrome.tabs.sendMessage(tabId, {
      action: 'showError',
      message: '翻译失败，请检查网络连接'
    });
  }
}

/**
 * 处理翻译并朗读
 */
async function handleTranslateAndRead(text, tabId) {
  try {
    const translation = await translateText(text);
    
    // 显示翻译结果
    chrome.tabs.sendMessage(tabId, {
      action: 'showTranslation',
      originalText: text,
      translatedText: translation.text,
      sourceLanguage: translation.sourceLanguage
    });
    
    // 朗读翻译结果
    await speakText(translation.text);
  } catch (error) {
    console.error('翻译或朗读失败:', error);
  }
}

/**
 * 处理朗读原文
 */
async function handleReadOriginal(text) {
  try {
    await speakText(text);
  } catch (error) {
    console.error('朗读失败:', error);
  }
}

/**
 * 翻译文本 - 支持多种AI模型
 * @param {string} text - 要翻译的文本
 * @param {string} targetLanguage - 目标语言（可选）
 * @returns {Promise<Object>} 翻译结果
 */
async function translateText(text, targetLanguage = null) {
  const settings = await chrome.storage.sync.get([
    'targetLanguage',
    'sourceLanguage',
    'aiProvider',
    'localModelType',
    'customApiKey',
    'customApiUrl',
    'enableSummary',
    'summaryProvider',
    'customSummaryUrl'
  ]);
  
  // 如果传递了目标语言，使用传递的值，否则使用设置中的值
  if (targetLanguage) {
    settings.targetLanguage = targetLanguage;
  }
  
  let result;
  
  switch (settings.aiProvider) {
    case 'google':
      result = await translateWithGoogle(text, settings);
      break;
    case 'deepseek':
      result = await translateWithDeepSeek(text, settings);
      break;
    case 'local':
      // 本地模型在 content script 中运行，这里抛出错误提示
      throw new Error('本地模型需要在网页上下文中运行，请直接在网页中选择文本翻译');
      break;
    case 'openai':
      result = await translateWithOpenAI(text, settings);
      break;
    case 'custom':
      result = await translateWithCustomAPI(text, settings);
      break;
    default:
      result = await translateWithGoogle(text, settings);
  }
  
  // 生成总结
  try {
    const summary = await generateSummary(
      text, 
      result.text, 
      result.sourceLanguage, 
      settings.targetLanguage, 
      settings
    );
    result.summary = summary;
  } catch (error) {
    console.error('生成总结失败:', error);
    result.summary = null;
  }
  
  return result;
}

/**
 * 生成翻译总结
 * @param {string} originalText - 原文
 * @param {string} translatedText - 翻译文本
 * @param {string} sourceLanguage - 源语言
 * @param {string} targetLanguage - 目标语言
 * @param {Object} settings - 用户设置
 * @returns {Promise<string>} 总结文本
 */
async function generateSummary(originalText, translatedText, sourceLanguage, targetLanguage, settings) {
  // 如果文本太短，不需要总结
  if (originalText.length < 50) {
    return null;
  }
  
  try {
    // 如果enableSummary=true，使用DeepSeek；否则使用简单总结
    const useDeepSeek = settings.enableSummary === true;
    
    console.log('📋 生成总结:', { 
      useDeepSeek, 
      textLength: originalText.length,
      enableSummary: settings.enableSummary
    });
    
    if (useDeepSeek) {
      // 检查函数是否存在
      if (typeof generateSummaryWithDeepSeek === 'function') {
        return await generateSummaryWithDeepSeek(originalText, translatedText, sourceLanguage, targetLanguage, settings);
      } else {
        console.warn('⚠️ generateSummaryWithDeepSeek 函数未找到，降级为简单总结');
        return buildSimpleSummary(originalText, translatedText, sourceLanguage, targetLanguage);
      }
    } else {
      return buildSimpleSummary(originalText, translatedText, sourceLanguage, targetLanguage);
    }
  } catch (error) {
    console.error('总结生成失败:', error);
    // 失败时降级到简单总结
    return buildSimpleSummary(originalText, translatedText, sourceLanguage, targetLanguage);
  }
}

/**
 * 构建简单总结（background.js 内部实现）
 * @param {string} originalText - 原文
 * @param {string} translatedText - 译文
 * @param {string} sourceLanguage - 源语言代码
 * @param {string} targetLanguage - 目标语言代码
 * @returns {string} 总结文本
 */
function buildSimpleSummary(originalText, translatedText, sourceLanguage, targetLanguage) {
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
  
  console.log('✅ 简单总结生成:', summary);
  return summary;
}

/**
 * 使用OpenAI API进行翻译
 */
async function translateWithOpenAI(text, settings) {
  if (!settings.customApiKey) {
    throw new Error('请先配置OpenAI API密钥');
  }
  
  const prompt = `请将以下文本翻译成${getLanguageName(settings.targetLanguage)}，保持原文的语气和风格：\n\n${text}`;
  
  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${settings.customApiKey}`
      },
      body: JSON.stringify({
        model: 'gpt-3.5-turbo',
        messages: [
          {
            role: 'system',
            content: '你是一个专业的翻译助手，能够准确理解上下文并提供高质量的翻译。'
          },
          {
            role: 'user',
            content: prompt
          }
        ],
        max_tokens: 1000,
        temperature: 0.3
      })
    });
    
    const data = await response.json();
    
    if (data.error) {
      throw new Error(data.error.message);
    }
    
    return {
      text: data.choices[0].message.content.trim(),
      sourceLanguage: 'auto',
      summary: null
    };
  } catch (error) {
    throw new Error(`OpenAI翻译失败: ${error.message}`);
  }
}

/**
 * 使用自定义API进行翻译
 */
async function translateWithCustomAPI(text, settings) {
  if (!settings.customApiUrl) {
    throw new Error('请先配置自定义API地址');
  }
  
  try {
    const response = await fetch(settings.customApiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': settings.customApiKey ? `Bearer ${settings.customApiKey}` : undefined
      },
      body: JSON.stringify({
        text: text,
        source_language: settings.sourceLanguage,
        target_language: settings.targetLanguage
      })
    });
    
    const data = await response.json();
    
    return {
      text: data.translated_text || data.text,
      sourceLanguage: data.detected_language || settings.sourceLanguage,
      summary: null
    };
  } catch (error) {
    throw new Error(`自定义API翻译失败: ${error.message}`);
  }
}

/**
 * 文本转语音
 * @param {string} text - 要朗读的文本
 */
async function speakText(text) {
  const settings = await chrome.storage.sync.get(['enableTTS', 'ttsSpeed', 'ttsVoice']);
  
  if (!settings.enableTTS) {
    return;
  }
  
  return new Promise((resolve, reject) => {
    chrome.tts.speak(text, {
      rate: settings.ttsSpeed || 1.0,
      voiceName: settings.ttsVoice !== 'default' ? settings.ttsVoice : undefined,
      onEvent: (event) => {
        if (event.type === 'end') {
          resolve();
        } else if (event.type === 'error') {
          reject(new Error('语音合成失败'));
        }
      }
    });
  });
}

/**
 * 停止朗读
 */
function stopSpeaking() {
  chrome.tts.stop();
  console.log('已停止朗读');
}

/**
 * 获取语言名称 - 辅助函数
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
    'ru': '俄语'
  };
  
  return languages[code] || '目标语言';
}

/**
 * 处理来自内容脚本和弹窗的消息
 */
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  switch (request.action) {
    case 'translate':
      translateText(request.text, request.targetLanguage)
        .then(result => {
          sendResponse({ success: true, data: result });
        })
        .catch(error => {
          sendResponse({ success: false, error: error.message });
        });
      return true;
      
    case 'speak':
      speakText(request.text)
        .then(() => sendResponse({ success: true }))
        .catch(error => sendResponse({ success: false, error: error.message }));
      return true;
      
    case 'stopSpeak':
      stopSpeaking();
      sendResponse({ success: true });
      return true;
      
    case 'getSettings':
      chrome.storage.sync.get(null)
        .then(settings => sendResponse({ success: true, data: settings }))
        .catch(error => sendResponse({ success: false, error: error.message }));
      return true;
      
    case 'saveSettings':
      chrome.storage.sync.set(request.settings)
        .then(() => sendResponse({ success: true }))
        .catch(error => sendResponse({ success: false, error: error.message }));
      return true;
  }
});
