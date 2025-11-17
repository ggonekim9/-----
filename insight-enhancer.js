/**
 * 个人见解增强脚本 - 为翻译内容添加个人理解和吐槽
 * 这个脚本独立运行，不影响现有翻译功能
 */

class InsightEnhancer {
  constructor() {
    this.config = null;
    this.isEnabled = true; // 默认启用
    this.init();
  }

  /**
   * 初始化
   */
  async init() {
    // 等待DOM加载完成
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => this.setup());
    } else {
      this.setup();
    }
  }

  /**
   * 设置增强功能
   */
  async setup() {
    // 加载DeepSeek配置
    await this.loadConfig();
    
    // 监听设置变化
    this.listenToSettingsChange();
    
    // 监听翻译完成事件
    this.observeTranslationPanel();
    
    console.log('个人见解增强器已启动，当前状态:', this.isEnabled ? '启用' : '禁用');
  }

  /**
   * 加载配置
   */
  async loadConfig() {
    try {
      // 从Chrome存储获取配置
      const result = await chrome.storage.sync.get(['enableInsight']);
      
      // 更新启用状态（默认为true，只有明确设置为false才禁用）
      this.isEnabled = result.enableInsight !== false;
      
      console.log('个人见解功能状态:', this.isEnabled ? '已启用' : '已禁用');

      // 使用全局DeepSeek配置（从config.js导入）
      this.config = typeof DEEPSEEK_CONFIG !== 'undefined' ? DEEPSEEK_CONFIG : null;
    } catch (error) {
      console.error('加载配置失败:', error);
      this.isEnabled = true; // 出错时默认启用
    }
  }

  /**
   * 监听设置变化
   */
  listenToSettingsChange() {
    chrome.storage.onChanged.addListener((changes, namespace) => {
      if (namespace === 'sync' && changes.enableInsight) {
        const newValue = changes.enableInsight.newValue;
        const oldValue = changes.enableInsight.oldValue;
        
        this.isEnabled = newValue !== false;
        
        console.log('个人见解开关状态变化:', oldValue, '→', newValue, '当前:', this.isEnabled ? '启用' : '禁用');
        
        // 如果禁用，立即隐藏现有的见解区域
        if (!this.isEnabled) {
          this.hideInsightSection();
        } else {
          // 如果启用，重新检查当前翻译内容
          this.handleTranslationUpdate();
        }
      }
    });
  }

  /**
   * 隐藏见解区域
   */
  hideInsightSection() {
    const panel = document.getElementById('ai-translation-panel');
    if (panel) {
      const insightSection = panel.querySelector('#insight-section');
      if (insightSection) {
        insightSection.style.display = 'none';
        console.log('已隐藏个人见解区域');
      }
    }
  }

  /**
   * 监听翻译面板
   */
  observeTranslationPanel() {
    // 使用MutationObserver监听翻译面板的变化
    const observer = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        // 检查是否是翻译内容更新
        if (mutation.target.id === 'translated-content' || 
            mutation.target.id === 'summary-content') {
          this.handleTranslationUpdate();
        }
      });
    });

    // 等待翻译面板出现
    const checkPanel = setInterval(() => {
      const panel = document.getElementById('ai-translation-panel');
      if (panel) {
        clearInterval(checkPanel);
        
        // 开始观察翻译内容变化
        const translatedContent = panel.querySelector('#translated-content');
        const summaryContent = panel.querySelector('#summary-content');
        
        if (translatedContent) {
          observer.observe(translatedContent, {
            childList: true,
            characterData: true,
            subtree: true
          });
        }

        if (summaryContent) {
          observer.observe(summaryContent, {
            childList: true,
            characterData: true,
            subtree: true
          });
        }

        // 立即检查是否有内容
        this.handleTranslationUpdate();
      }
    }, 500);

    // 30秒后停止检查
    setTimeout(() => clearInterval(checkPanel), 30000);
  }

  /**
   * 处理翻译更新
   */
  async handleTranslationUpdate() {
    // 首先检查功能是否启用
    if (!this.isEnabled) {
      console.log('个人见解功能已禁用，跳过生成');
      return;
    }

    const panel = document.getElementById('ai-translation-panel');
    if (!panel || panel.classList.contains('hidden')) {
      return;
    }

    const translatedContent = panel.querySelector('#translated-content');
    const translatedText = translatedContent?.textContent?.trim();

    // 检查翻译内容是否有效
    if (!translatedText || 
        translatedText === '正在翻译...' || 
        translatedText.startsWith('翻译失败') ||
        translatedText.length < 10) {
      return;
    }

    // 检查是否已经添加过见解区域
    let insightSection = panel.querySelector('#insight-section');
    if (insightSection) {
      // 如果见解区域已存在，检查内容是否变化
      const existingText = insightSection.getAttribute('data-for-text');
      if (existingText === translatedText) {
        // 内容未变化，但确保显示状态正确
        if (this.isEnabled) {
          insightSection.style.display = 'block';
        }
        return;
      }
    }

    // 获取原文
    const originalContent = panel.querySelector('#original-content');
    const originalText = originalContent?.textContent?.trim() || '';

    // 生成个人见解
    await this.generateAndDisplayInsight(originalText, translatedText, panel);
  }

  /**
   * 生成并显示个人见解
   */
  async generateAndDisplayInsight(originalText, translatedText, panel) {
    // 创建或获取见解区域
    let insightSection = panel.querySelector('#insight-section');
    
    if (!insightSection) {
      // 创建见解区域
      insightSection = this.createInsightSection(panel);
    }

    // 显示加载状态
    const insightContent = insightSection.querySelector('#insight-content');
    const roastContent = insightSection.querySelector('#roast-content');
    
    insightContent.textContent = '🤔 正在思考个人理解...';
    roastContent.textContent = '💭 正在准备吐槽...';
    insightSection.style.display = 'block';
    insightSection.setAttribute('data-for-text', translatedText);

    try {
      // 生成见解和吐槽
      const result = await this.generateInsightWithAI(originalText, translatedText);
      
      // 显示结果
      insightContent.textContent = result.insight || '暂无个人理解';
      roastContent.textContent = result.roast || '暂无吐槽';

      // 添加显示动画
      insightSection.style.opacity = '0';
      insightSection.style.transform = 'translateY(-10px)';
      
      setTimeout(() => {
        insightSection.style.transition = 'opacity 0.3s ease, transform 0.3s ease';
        insightSection.style.opacity = '1';
        insightSection.style.transform = 'translateY(0)';
      }, 100);

    } catch (error) {
      console.error('生成见解失败:', error);
      insightContent.textContent = '生成个人理解失败';
      roastContent.textContent = '吐槽功能暂时不可用 😅';
    }
  }

  /**
   * 创建见解区域
   */
  createInsightSection(panel) {
    const insightSection = document.createElement('div');
    insightSection.id = 'insight-section';
    insightSection.className = 'insight-section';
    insightSection.style.display = 'none';
    
    insightSection.innerHTML = `
      <div class="insight-block">
        <label class="insight-label">💡 个人理解</label>
        <div class="insight-content" id="insight-content"></div>
      </div>
      <div class="roast-block">
        <label class="roast-label">😏 一句吐槽</label>
        <div class="roast-content" id="roast-content"></div>
      </div>
    `;

    // 添加样式
    this.addInsightStyles();

    // 插入到原文和翻译区域（text-container）之后
    const panelContent = panel.querySelector('#panel-content');
    const textContainer = panel.querySelector('.text-container');
    
    if (textContainer && textContainer.nextSibling) {
      // 插入到 text-container 之后
      panelContent.insertBefore(insightSection, textContainer.nextSibling);
    } else if (textContainer) {
      // 如果 text-container 是最后一个元素，直接追加
      panelContent.appendChild(insightSection);
    } else {
      // 降级方案：插入到内容区域最后
      panelContent.appendChild(insightSection);
    }

    return insightSection;
  }

  /**
   * 添加见解区域样式
   */
  addInsightStyles() {
    // 检查是否已添加样式
    if (document.getElementById('insight-enhancer-styles')) {
      return;
    }

    const style = document.createElement('style');
    style.id = 'insight-enhancer-styles';
    style.textContent = `
      /* 见解区域容器 - 去除外层背景，避免嵌套冲突 */
      .insight-section {
        margin: 12px 0 0 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: 10px;
        flex: 0 0 auto;
        max-height: 300px;
        overflow-y: auto;
      }

      /* 个人理解块 */
      .insight-block {
        padding: 12px;
        background: linear-gradient(135deg, #f3e5f5 0%, #e1bee7 100%);
        border-radius: 8px;
        border-left: 4px solid #9c27b0;
        box-shadow: 0 2px 6px rgba(156, 39, 176, 0.15);
      }

      /* 吐槽块 */
      .roast-block {
        padding: 12px;
        background: linear-gradient(135deg, #fff9e6 0%, #ffe0b2 100%);
        border-radius: 8px;
        border-left: 4px solid #ff9800;
        box-shadow: 0 2px 6px rgba(255, 152, 0, 0.15);
      }

      /* 标签样式 */
      .insight-label,
      .roast-label {
        display: block;
        font-weight: 600;
        font-size: 12px;
        margin-bottom: 8px;
        text-transform: uppercase;
        letter-spacing: 0.5px;
      }

      .insight-label {
        color: #6a1b9a;
      }

      .roast-label {
        color: #e65100;
      }

      /* 内容样式 */
      .insight-content,
      .roast-content {
        font-size: 14px;
        line-height: 1.6;
        word-wrap: break-word;
        word-break: break-word;
      }

      .insight-content {
        color: #4a148c;
      }

      .roast-content {
        color: #e65100;
        font-style: italic;
      }
    `;

    document.head.appendChild(style);
  }

  /**
   * 使用AI生成个人见解和吐槽
   */
  async generateInsightWithAI(originalText, translatedText) {
    // 如果没有配置或API密钥，使用规则生成
    if (!this.config || !this.config.apiKey) {
      return this.generateInsightWithRules(originalText, translatedText);
    }

    try {
      const prompt = `请基于以下翻译内容，生成两部分内容：

【原文】
${originalText}

【翻译】
${translatedText}

请严格按照以下JSON格式输出（不要添加任何markdown标记）：
{
  "insight": "用2-3句话表达对这段内容的个人理解和深层含义",
  "roast": "用一句幽默风趣的话吐槽这段内容（可以是调侃、反讽或有趣的点评）"
}`;

      const response = await fetch(`${this.config.apiUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.config.apiKey}`
        },
        body: JSON.stringify({
          model: this.config.model,
          messages: [
            {
              role: 'system',
              content: '你是一个幽默风趣且有深度的内容评论员，善于提炼核心观点并用有趣的方式吐槽。'
            },
            {
              role: 'user',
              content: prompt
            }
          ],
          max_tokens: 500,
          temperature: 0.8
        })
      });

      if (!response.ok) {
        throw new Error(`API请求失败: ${response.status}`);
      }

      const data = await response.json();
      const content = data.choices?.[0]?.message?.content?.trim();

      if (!content) {
        throw new Error('API返回内容为空');
      }

      // 解析JSON响应
      try {
        const result = JSON.parse(content);
        return {
          insight: result.insight || '暂无个人理解',
          roast: result.roast || '暂无吐槽'
        };
      } catch (parseError) {
        // 如果解析失败，尝试提取内容
        console.warn('JSON解析失败，尝试提取内容:', parseError);
        return this.extractInsightFromText(content);
      }

    } catch (error) {
      console.error('AI生成见解失败:', error);
      // 降级到规则生成
      return this.generateInsightWithRules(originalText, translatedText);
    }
  }

  /**
   * 从文本中提取见解（当AI返回非JSON格式时）
   */
  extractInsightFromText(text) {
    const lines = text.split('\n').filter(line => line.trim());
    
    return {
      insight: lines.slice(0, Math.ceil(lines.length / 2)).join(' ') || '暂无个人理解',
      roast: lines.slice(Math.ceil(lines.length / 2)).join(' ') || '暂无吐槽'
    };
  }

  /**
   * 使用规则生成见解和吐槽（降级方案）
   */
  generateInsightWithRules(originalText, translatedText) {
    const textLength = translatedText.length;
    const wordCount = translatedText.split(/\s+/).length;
    
    // 生成个人理解
    let insight = '';
    if (textLength > 500) {
      insight = '这是一段较长的内容，主要讨论了相关主题的核心观点。从字里行间可以看出作者想要传达的深层含义和态度。';
    } else if (textLength > 200) {
      insight = '这段内容言简意赅，清晰地表达了主要观点。从整体来看，传递了明确的信息和立场。';
    } else {
      insight = '这是一段简短的表述，直接传达了关键信息，没有过多的修饰。';
    }

    // 生成吐槽
    const roastTemplates = [
      `说了${wordCount}个词，其实一句话就能概括 😏`,
      '这话说得，让人既想点赞又想吐槽...',
      '典型的"我懂了，但又好像没完全懂"系列',
      '翻译成人话：就是那么回事儿呗',
      '感觉像是看了个寂寞，但又确实看到了些什么',
      '这内容，怎么说呢...反正就是这样了',
      '看完之后我陷入了沉思：然后呢？',
      '用这么多字说这个，真有你的 🤔'
    ];

    const roast = roastTemplates[Math.floor(Math.random() * roastTemplates.length)];

    return { insight, roast };
  }
}

// 初始化增强器
let insightEnhancer;
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    insightEnhancer = new InsightEnhancer();
  });
} else {
  insightEnhancer = new InsightEnhancer();
}
