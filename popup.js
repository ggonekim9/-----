/**
 * 弹窗脚本 - 基础功能版本
 */

// 加载设置
let settings = {
  sourceLanguage: 'auto',
  targetLanguage: 'zh-CN',
  aiProvider: 'google',  // 翻译服务提供商
  localModelType: 'en-zh',  // 本地模型类型
  enableSummary: false,
  enableInsight: true, // 默认启用个人见解
  autoRead: false
};

// 标志位：防止初始化时触发change事件
let isInitializing = true;

// 页面加载完成后初始化
document.addEventListener('DOMContentLoaded', () => {
  // 检查扩展上下文是否有效
  try {
    chrome.runtime.id;
  } catch (error) {
    document.body.innerHTML = `
      <div style="padding: 20px; text-align: center;">
        <h3 style="color: #e74c3c;">⚠️ 扩展已重新加载</h3>
        <p>请关闭此弹窗后重新打开</p>
        <button onclick="window.close()" style="padding: 8px 16px; margin-top: 10px;">关闭</button>
      </div>
    `;
    return;
  }
  
  bindEvents();
  loadSettings();
});

/**
 * 加载设置
 */
function loadSettings() {
  chrome.storage.sync.get(null, (result) => {
    if (result) {
      settings = { ...settings, ...result };
      
      // 应用设置到界面
      document.getElementById('source-lang').value = settings.sourceLanguage || 'auto';
      document.getElementById('target-lang').value = settings.targetLanguage || 'zh-CN';
      document.getElementById('translation-provider').value = settings.aiProvider || 'google';
      document.getElementById('local-model-type').value = settings.localModelType || 'en-zh';
      document.getElementById('summary-toggle').checked = settings.enableSummary === true;
      document.getElementById('insight-toggle').checked = settings.enableInsight !== false; // 默认启用
      document.getElementById('auto-read-toggle').checked = settings.autoRead === true;
      
      // 显示/隐藏本地模型选择器和说明
      updateLocalModelInfo(settings.aiProvider, settings.localModelType);
      
      // 设置加载完成，取消初始化标志
      setTimeout(() => {
        isInitializing = false;
      }, 100);
    }
  });
}

/**
 * 保存设置
 */
function saveSettings(newSettings) {
  settings = { ...settings, ...newSettings };
  chrome.storage.sync.set(newSettings);
}

/**
 * 绑定事件
 */
function bindEvents() {
  // 翻译按钮
  document.getElementById('translate-btn').addEventListener('click', handleTranslate);
  
  // 朗读按钮
  document.getElementById('speak-btn').addEventListener('click', handleSpeak);
  
  // 回车翻译
  document.getElementById('input-text').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.ctrlKey) {
      handleTranslate();
    }
  });
  
  // 语言选择
  document.getElementById('source-lang').addEventListener('change', (e) => {
    if (isInitializing) return;
    saveSettings({ sourceLanguage: e.target.value });
  });
  
  document.getElementById('target-lang').addEventListener('change', (e) => {
    if (isInitializing) return;
    saveSettings({ targetLanguage: e.target.value });
  });
  
  // 翻译服务选择
  document.getElementById('translation-provider').addEventListener('change', (e) => {
    if (isInitializing) return;
    
    const provider = e.target.value;
    const modelType = document.getElementById('local-model-type').value;
    saveSettings({ aiProvider: provider });
    updateLocalModelInfo(provider, modelType);
    
    const providerNames = {
      'google': 'Google翻译',
      'local': '本地模型',
      'deepseek': 'DeepSeek AI'
    };
    
    showToast(`已切换到 ${providerNames[provider] || provider}`);
  });
  
  // 本地模型类型选择
  document.getElementById('local-model-type').addEventListener('change', (e) => {
    if (isInitializing) return;
    
    const modelType = e.target.value;
    saveSettings({ localModelType: modelType });
    updateLocalModelInfo('local', modelType);
    
    const modelNames = {
      'en-zh': '英中翻译 (80MB)',
      'm2m100': '100种语言 (418MB)',
      'nllb-600m': '200种语言 (600MB)'
    };
    
    showToast(`已切换到 ${modelNames[modelType] || modelType}`);
  });
  
  // DeepSeek智能总结开关
  document.getElementById('summary-toggle').addEventListener('change', (e) => {
    if (isInitializing) return;
    
    const enabled = e.target.checked;
    saveSettings({ enableSummary: enabled });
    
    const message = enabled 
      ? '✅ DeepSeek智能总结已启用 (需配置API密钥)' 
      : '📊 已切换为简单规则总结';
    showToast(message);
  });
  
  // 个人见解增强开关
  document.getElementById('insight-toggle').addEventListener('change', (e) => {
    if (isInitializing) return;
    
    const enabled = e.target.checked;
    saveSettings({ enableInsight: enabled });
    
    const message = enabled 
      ? '✅ 个人见解增强已启用' 
      : '❌ 个人见解增强已禁用';
    showToast(message);
  });
  
  // 自动朗读开关
  document.getElementById('auto-read-toggle').addEventListener('change', (e) => {
    if (isInitializing) return;
    saveSettings({ autoRead: e.target.checked });
  });
}

/**
 * 处理翻译
 */
async function handleTranslate() {
  const input = document.getElementById('input-text').value.trim();
  const resultDiv = document.getElementById('result');
  
  // 如果还在初始化，不执行翻译
  if (isInitializing) return;
  
  if (!input) {
    showResult('请输入要翻译的文本', 'error');
    return;
  }
  
  // 显示加载状态
  resultDiv.className = 'result show loading';
  resultDiv.textContent = '正在翻译...';
  
  try {
    const response = await sendMessage({
      action: 'translate',
      text: input,
      targetLanguage: settings.targetLanguage,
      enableSummary: settings.enableSummary
    });
    
    if (response && response.success) {
      showResult(response.data.text, 'success');
      
      // 显示总结（如果有）
      if (response.data.summary) {
        showSummary(response.data.summary);
      } else {
        hideSummary();
      }
      
      // 如果开启自动朗读
      if (settings.autoRead) {
        setTimeout(() => speakText(response.data.text), 500);
      }
    } else {
      showResult(response?.error || '翻译失败', 'error');
      hideSummary();
    }
  } catch (error) {
    showResult('翻译失败: ' + error.message, 'error');
    hideSummary();
  }
}

/**
 * 处理朗读
 */
function handleSpeak() {
  const resultDiv = document.getElementById('result');
  const text = resultDiv.textContent;
  
  if (text && !resultDiv.classList.contains('loading')) {
    speakText(text);
  }
}

/**
 * 朗读文本
 */
function speakText(text) {
  sendMessage({
    action: 'speak',
    text: text
  });
}

/**
 * 显示结果
 */
function showResult(text, type = 'success') {
  const resultDiv = document.getElementById('result');
  resultDiv.className = `result show ${type}`;
  resultDiv.textContent = text;
}

/**
 * 显示总结
 */
function showSummary(summary) {
  const summaryDiv = document.getElementById('summary');
  const summaryText = document.getElementById('summary-text');
  
  summaryText.textContent = summary;
  summaryDiv.className = 'summary show';
}

/**
 * 隐藏总结
 */
function hideSummary() {
  const summaryDiv = document.getElementById('summary');
  summaryDiv.className = 'summary';
}

/**
 * 发送消息到background
 */
function sendMessage(message) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(message, (response) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      resolve(response);
    });
  });
}

/**
 * 显示临时提示
 */
function showToast(message) {
  const toast = document.createElement('div');
  toast.style.cssText = `
    position: fixed;
    top: 10px;
    left: 50%;
    transform: translateX(-50%);
    background: #333;
    color: white;
    padding: 8px 16px;
    border-radius: 4px;
    font-size: 12px;
    z-index: 10000;
    animation: fadeIn 0.3s, fadeOut 0.3s 2s;
  `;
  toast.textContent = message;
  document.body.appendChild(toast);
  
  setTimeout(() => {
    toast.remove();
  }, 2500);
}

/**
 * 更新本地模型选择器和说明显示
 */
function updateLocalModelInfo(provider, modelType = 'en-zh') {
  const selectorDiv = document.getElementById('local-model-selector');
  const infoDiv = document.getElementById('local-model-info');
  const infoText = document.getElementById('model-info-text');
  
  // 显示/隐藏选择器
  if (selectorDiv) {
    selectorDiv.style.display = provider === 'local' ? 'block' : 'none';
  }
  
  // 显示/隐藏说明
  if (infoDiv) {
    infoDiv.style.display = provider === 'local' ? 'block' : 'none';
  }
  
  // 更新说明内容
  if (infoText && provider === 'local') {
    const modelInfoMap = {
      'en-zh': {
        size: '80MB',
        langs: '英语 ↔ 中文',
        quality: '优秀',
        speed: '快'
      },
      'm2m100': {
        size: '418MB',
        langs: '100种语言互译',
        quality: '良好',
        speed: '中等'
      },
      'nllb-600m': {
        size: '600MB',
        langs: '200种语言互译',
        quality: '极佳',
        speed: '较慢'
      }
    };
    
    const info = modelInfoMap[modelType] || modelInfoMap['en-zh'];
    infoText.innerHTML = `
      • 模型大小: ${info.size} (首次下载)<br>
      • 支持语言: ${info.langs}<br>
      • 翻译质量: ${info.quality}<br>
      • 翻译速度: ${info.speed}<br>
      • 完全离线，保护隐私<br>
      • 模型会永久缓存
    `;
  }
}
