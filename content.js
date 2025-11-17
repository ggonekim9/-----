/**
 * 内容脚本 - 在网页中运行，处理页面交互和实时翻译
 * 负责文本选择、翻译面板显示、页面元素监听等
 */

class TranslationManager {
  constructor() {
    this.isEnabled = false;
    this.translationPanel = null;
    this.currentSelection = null;
    this.observer = null;
    this.settings = {};
    this.localTranslator = null; // 本地翻译器实例
    this.isTranslating = false; // 翻译状态标志
    this.abortController = null; // 用于中断翻译任务
    
    // 拖动和调整大小相关属性
    this.isDragging = false;
    this.isResizing = false;
    this.dragStartX = 0;
    this.dragStartY = 0;
    this.panelStartX = 0;
    this.panelStartY = 0;
    this.resizeStartX = 0;
    this.resizeStartY = 0;
    this.panelStartWidth = 0;
    this.panelStartHeight = 0;
    
    this.init();
  }
  
  /**
   * 初始化翻译管理器
   */
  async init() {
    // 加载设置
    await this.loadSettings();
    
    // 监听设置变化
    this.listenToSettingsChange();
    
    // 创建翻译面板
    this.createTranslationPanel();
    
    // 绑定事件监听器
    this.bindEventListeners();
    
    // 如果启用了自动翻译，开始监听页面变化
    if (this.settings.enableAutoTranslation) {
      this.startAutoTranslation();
    }
    
    console.log('AI翻译朗读器内容脚本已初始化');
  }
  
  /**
   * 加载用户设置
   */
  async loadSettings() {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage({ action: 'getSettings' }, (response) => {
        // 检查Chrome运行时错误
        if (chrome.runtime.lastError) {
          console.error('加载设置失败:', chrome.runtime.lastError.message);
          // 使用默认设置
          this.settings = {
            targetLanguage: 'zh-CN',
            sourceLanguage: 'auto',
            enableAutoTranslation: false,
            enableTTS: true,
            enableSummary: false,
            aiProvider: 'google'
          };
          resolve();
          return;
        }
        
        if (response && response.success) {
          this.settings = response.data;
          console.log('已加载设置:', this.settings);
        } else {
          console.warn('未能加载设置，使用默认设置');
          // 使用默认设置
          this.settings = {
            targetLanguage: 'zh-CN',
            sourceLanguage: 'auto',
            enableAutoTranslation: false,
            enableTTS: true,
            enableSummary: false,
            aiProvider: 'google'
          };
        }
        resolve();
      });
    });
  }
  
  /**
   * 监听设置变化
   */
  listenToSettingsChange() {
    chrome.storage.onChanged.addListener((changes, namespace) => {
      if (namespace === 'sync') {
        console.log('检测到设置变化:', changes);
        
        // 更新本地设置
        for (const [key, { oldValue, newValue }] of Object.entries(changes)) {
          this.settings[key] = newValue;
          console.log(`设置更新: ${key}: ${oldValue} → ${newValue}`);
        }
        
        // 如果总结开关变化，更新当前显示
        if (changes.enableSummary) {
          this.updateSummaryDisplay();
        }
        
        // 如果目标语言变化，更新选择器
        if (changes.targetLanguage && this.translationPanel) {
          const languageSelect = this.translationPanel.querySelector('#target-language');
          if (languageSelect) {
            languageSelect.value = changes.targetLanguage.newValue;
          }
        }
      }
    });
  }
  
  /**
   * 更新总结显示状态
   */
  updateSummaryDisplay() {
    if (!this.translationPanel) return;
    
    const summarySection = this.translationPanel.querySelector('#summary-section');
    if (!summarySection) return;
    
    const summaryContent = summarySection.querySelector('#summary-content');
    const hasSummaryContent = summaryContent && summaryContent.textContent.trim();
    
    // 只要有总结内容就显示（不管是简单总结还是DeepSeek智能总结）
    if (hasSummaryContent) {
      summarySection.style.display = 'block';
      console.log('✅ 显示总结区域');
    } else {
      summarySection.style.display = 'none';
      console.log('ℹ️ 隐藏总结区域（无内容）');
    }
  }
  
  /**
   * 创建翻译面板
   */
  createTranslationPanel() {
    // 创建面板容器
    this.translationPanel = document.createElement('div');
    this.translationPanel.id = 'ai-translation-panel';
    this.translationPanel.className = 'ai-translation-panel hidden';
    
    this.translationPanel.innerHTML = `
      <div class="panel-header" id="panel-header">
        <div class="drag-handle" title="拖动面板">⋮⋮</div>
        <span class="panel-title">AI翻译</span>
        <div class="panel-controls">
          <button id="minimize-panel" class="control-btn" title="最小化">−</button>
          <button id="maximize-panel" class="control-btn" title="最大化">□</button>
          <button id="speak-original" class="control-btn" title="朗读原文">🔊</button>
          <button id="speak-translation" class="control-btn" title="朗读翻译">📢</button>
          <button id="close-panel" class="control-btn" title="关闭">✕</button>
        </div>
      </div>
      <div class="panel-content" id="panel-content">
        <div class="summary-text" id="summary-section" style="display: none;">
          <label>💡 总结</label>
          <div class="text-content summary-content" id="summary-content"></div>
        </div>
        <div class="text-container">
          <div class="original-text">
            <label>原文</label>
            <div class="text-content" id="original-content"></div>
          </div>
          <div class="translated-text">
            <label>翻译</label>
            <div class="text-content" id="translated-content">正在翻译...</div>
          </div>
        </div>
      </div>
      <div class="panel-footer">
        <select id="target-language">
          <option value="zh-CN">中文</option>
          <option value="en">English</option>
          <option value="ja">日本語</option>
          <option value="ko">한국어</option>
          <option value="fr">Français</option>
          <option value="de">Deutsch</option>
          <option value="es">Español</option>
          <option value="ru">Русский</option>
        </select>
        <button id="retranslate" class="action-btn">重新翻译</button>
      </div>
      <div class="resize-handle" id="resize-handle" title="拖动调整大小">↘</div>
    `;
    
    document.body.appendChild(this.translationPanel);
    
    // 设置初始位置（右侧）
    this.setInitialPosition();
    
    // 绑定面板事件
    this.bindPanelEvents();
    
    // 绑定拖动和调整大小事件
    this.bindDragAndResizeEvents();
  }
  
  /**
   * 设置面板初始位置（右侧）
   */
  setInitialPosition() {
    const panel = this.translationPanel;
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    
    // 设置初始大小（增加宽度以适应左右布局）
    const initialWidth = 550;
    const initialHeight = 350;
    
    panel.style.width = initialWidth + 'px';
    panel.style.height = initialHeight + 'px';
    panel.style.minWidth = '450px';
    panel.style.minHeight = '250px';
    panel.style.maxWidth = (viewportWidth * 0.8) + 'px';
    panel.style.maxHeight = (viewportHeight * 0.8) + 'px';
    
    // 设置初始位置（右侧居中）
    const initialRight = 20;
    const initialTop = Math.max(20, (viewportHeight - initialHeight) / 2);
    
    panel.style.right = initialRight + 'px';
    panel.style.top = initialTop + 'px';
    panel.style.left = 'auto';
    panel.style.bottom = 'auto';
  }
  
  /**
   * 绑定拖动和调整大小事件
   */
  bindDragAndResizeEvents() {
    const panel = this.translationPanel;
    const header = panel.querySelector('#panel-header');
    const dragHandle = panel.querySelector('.drag-handle');
    const resizeHandle = panel.querySelector('#resize-handle');
    
    // 拖动事件
    dragHandle.addEventListener('mousedown', (e) => {
      this.startDragging(e);
    });
    
    header.addEventListener('mousedown', (e) => {
      // 只有点击标题区域才能拖动，避免与按钮冲突
      if (e.target === header || e.target.classList.contains('panel-title')) {
        this.startDragging(e);
      }
    });
    
    // 调整大小事件
    resizeHandle.addEventListener('mousedown', (e) => {
      this.startResizing(e);
    });
    
    // 全局鼠标事件
    document.addEventListener('mousemove', (e) => {
      if (this.isDragging) {
        this.handleDragging(e);
      } else if (this.isResizing) {
        this.handleResizing(e);
      }
    });
    
    document.addEventListener('mouseup', () => {
      this.stopDragging();
      this.stopResizing();
    });
    
    // 防止拖动时选中文本
    header.addEventListener('selectstart', (e) => e.preventDefault());
    dragHandle.addEventListener('selectstart', (e) => e.preventDefault());
    resizeHandle.addEventListener('selectstart', (e) => e.preventDefault());
  }
  
  /**
   * 开始拖动
   */
  startDragging(e) {
    this.isDragging = true;
    this.dragStartX = e.clientX;
    this.dragStartY = e.clientY;
    
    const panel = this.translationPanel;
    const rect = panel.getBoundingClientRect();
    this.panelStartX = rect.left;
    this.panelStartY = rect.top;
    
    panel.style.cursor = 'grabbing';
    document.body.style.userSelect = 'none';
    
    e.preventDefault();
  }
  
  /**
   * 处理拖动
   */
  handleDragging(e) {
    if (!this.isDragging) return;
    
    const deltaX = e.clientX - this.dragStartX;
    const deltaY = e.clientY - this.dragStartY;
    
    const newX = this.panelStartX + deltaX;
    const newY = this.panelStartY + deltaY;
    
    const panel = this.translationPanel;
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const panelWidth = panel.offsetWidth;
    const panelHeight = panel.offsetHeight;
    
    // 限制在视窗范围内
    const constrainedX = Math.max(0, Math.min(newX, viewportWidth - panelWidth));
    const constrainedY = Math.max(0, Math.min(newY, viewportHeight - panelHeight));
    
    panel.style.left = constrainedX + 'px';
    panel.style.top = constrainedY + 'px';
    panel.style.right = 'auto';
    panel.style.bottom = 'auto';
  }
  
  /**
   * 停止拖动
   */
  stopDragging() {
    if (!this.isDragging) return;
    
    this.isDragging = false;
    this.translationPanel.style.cursor = '';
    document.body.style.userSelect = '';
  }
  
  /**
   * 开始调整大小
   */
  startResizing(e) {
    this.isResizing = true;
    this.resizeStartX = e.clientX;
    this.resizeStartY = e.clientY;
    
    const panel = this.translationPanel;
    this.panelStartWidth = panel.offsetWidth;
    this.panelStartHeight = panel.offsetHeight;
    
    document.body.style.userSelect = 'none';
    
    e.preventDefault();
  }
  
  /**
   * 处理调整大小
   */
  handleResizing(e) {
    if (!this.isResizing) return;
    
    const deltaX = e.clientX - this.resizeStartX;
    const deltaY = e.clientY - this.resizeStartY;
    
    const newWidth = this.panelStartWidth + deltaX;
    const newHeight = this.panelStartHeight + deltaY;
    
    const panel = this.translationPanel;
    const minWidth = parseInt(panel.style.minWidth) || 300;
    const minHeight = parseInt(panel.style.minHeight) || 200;
    const maxWidth = parseInt(panel.style.maxWidth) || window.innerWidth * 0.8;
    const maxHeight = parseInt(panel.style.maxHeight) || window.innerHeight * 0.8;
    
    // 限制大小范围
    const constrainedWidth = Math.max(minWidth, Math.min(newWidth, maxWidth));
    const constrainedHeight = Math.max(minHeight, Math.min(newHeight, maxHeight));
    
    panel.style.width = constrainedWidth + 'px';
    panel.style.height = constrainedHeight + 'px';
  }
  
  /**
   * 停止调整大小
   */
  stopResizing() {
    if (!this.isResizing) return;
    
    this.isResizing = false;
    document.body.style.userSelect = '';
  }
  
  /**
   * 绑定面板事件
   */
  bindPanelEvents() {
    const panel = this.translationPanel;
    
    // 关闭按钮
    panel.querySelector('#close-panel').addEventListener('click', () => {
      this.hideTranslationPanel();
    });
    
    // 最小化按钮
    panel.querySelector('#minimize-panel').addEventListener('click', () => {
      this.toggleMinimize();
    });
    
    // 最大化按钮
    panel.querySelector('#maximize-panel').addEventListener('click', () => {
      this.toggleMaximize();
    });
    
    // 朗读原文按钮
    panel.querySelector('#speak-original').addEventListener('click', () => {
      const originalText = panel.querySelector('#original-content').textContent;
      this.speakText(originalText);
    });
    
    // 朗读翻译按钮
    panel.querySelector('#speak-translation').addEventListener('click', () => {
      const translatedText = panel.querySelector('#translated-content').textContent;
      if (translatedText !== '正在翻译...' && translatedText !== '翻译失败') {
        this.speakText(translatedText);
      }
    });
    
    // 重新翻译按钮
    panel.querySelector('#retranslate').addEventListener('click', () => {
      const originalText = panel.querySelector('#original-content').textContent;
      const targetLanguage = panel.querySelector('#target-language').value;
      this.translateText(originalText, targetLanguage);
    });
    
    // 语言选择变化
    panel.querySelector('#target-language').addEventListener('change', (e) => {
      this.settings.targetLanguage = e.target.value;
      // 保存设置
      chrome.runtime.sendMessage({
        action: 'saveSettings',
        settings: { targetLanguage: e.target.value }
      });
    });
    
    // 设置当前目标语言
    panel.querySelector('#target-language').value = this.settings.targetLanguage || 'zh-CN';
  }
  
  /**
   * 切换最小化状态
   */
  toggleMinimize() {
    const panel = this.translationPanel;
    const content = panel.querySelector('#panel-content');
    const footer = panel.querySelector('.panel-footer');
    const minimizeBtn = panel.querySelector('#minimize-panel');
    
    if (panel.classList.contains('minimized')) {
      // 恢复
      panel.classList.remove('minimized');
      content.style.display = 'block';
      footer.style.display = 'flex';
      minimizeBtn.textContent = '−';
      minimizeBtn.title = '最小化';
    } else {
      // 最小化
      panel.classList.add('minimized');
      content.style.display = 'none';
      footer.style.display = 'none';
      minimizeBtn.textContent = '□';
      minimizeBtn.title = '恢复';
    }
  }
  
  /**
   * 切换最大化状态
   */
  toggleMaximize() {
    const panel = this.translationPanel;
    const maximizeBtn = panel.querySelector('#maximize-panel');
    
    if (panel.classList.contains('maximized')) {
      // 恢复原始大小
      panel.classList.remove('maximized');
      panel.style.width = panel.dataset.originalWidth || '550px';
      panel.style.height = panel.dataset.originalHeight || '350px';
      panel.style.left = panel.dataset.originalLeft || 'auto';
      panel.style.top = panel.dataset.originalTop || '50px';
      panel.style.right = panel.dataset.originalRight || '20px';
      maximizeBtn.textContent = '□';
      maximizeBtn.title = '最大化';
    } else {
      // 保存当前状态
      panel.dataset.originalWidth = panel.style.width;
      panel.dataset.originalHeight = panel.style.height;
      panel.dataset.originalLeft = panel.style.left;
      panel.dataset.originalTop = panel.style.top;
      panel.dataset.originalRight = panel.style.right;
      
      // 最大化
      panel.classList.add('maximized');
      panel.style.width = '80vw';
      panel.style.height = '80vh';
      panel.style.left = '10vw';
      panel.style.top = '10vh';
      panel.style.right = 'auto';
      maximizeBtn.textContent = '❐';
      maximizeBtn.title = '恢复';
    }
  }
  
  /**
   * 处理窗口大小变化
   */
  handleWindowResize() {
    const panel = this.translationPanel;
    if (panel.classList.contains('hidden')) return;
    
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const rect = panel.getBoundingClientRect();
    
    // 确保面板不超出视窗边界
    let needsAdjustment = false;
    let newLeft = rect.left;
    let newTop = rect.top;
    let newWidth = rect.width;
    let newHeight = rect.height;
    
    // 检查右边界
    if (rect.right > viewportWidth) {
      if (panel.style.right !== 'auto') {
        // 如果使用right定位，保持right值
        const rightValue = parseInt(panel.style.right) || 20;
        newLeft = viewportWidth - rect.width - rightValue;
      } else {
        newLeft = viewportWidth - rect.width - 20;
      }
      needsAdjustment = true;
    }
    
    // 检查底边界
    if (rect.bottom > viewportHeight) {
      newTop = viewportHeight - rect.height - 20;
      needsAdjustment = true;
    }
    
    // 检查左边界
    if (newLeft < 0) {
      newLeft = 20;
      needsAdjustment = true;
    }
    
    // 检查顶边界
    if (newTop < 0) {
      newTop = 20;
      needsAdjustment = true;
    }
    
    // 检查面板大小是否超出视窗
    const maxWidth = viewportWidth * 0.9;
    const maxHeight = viewportHeight * 0.9;
    
    if (rect.width > maxWidth) {
      newWidth = maxWidth;
      needsAdjustment = true;
    }
    
    if (rect.height > maxHeight) {
      newHeight = maxHeight;
      needsAdjustment = true;
    }
    
    // 应用调整
    if (needsAdjustment) {
      panel.style.left = newLeft + 'px';
      panel.style.top = newTop + 'px';
      panel.style.right = 'auto';
      panel.style.bottom = 'auto';
      
      if (newWidth !== rect.width) {
        panel.style.width = newWidth + 'px';
      }
      
      if (newHeight !== rect.height) {
        panel.style.height = newHeight + 'px';
      }
    }
  }
  
  /**
   * 绑定页面事件监听器
   */
  bindEventListeners() {
    // 文本选择事件
    document.addEventListener('mouseup', (e) => {
      // 🔧 忽略翻译面板内部的 mouseup 事件，避免拖动/最小化/最大化时重新翻译
      if (this.translationPanel && this.translationPanel.contains(e.target)) {
        return;
      }
      
      setTimeout(() => this.handleTextSelection(e), 100);
    });
    
    // 键盘快捷键
    document.addEventListener('keydown', (e) => {
      // Ctrl+Shift+T 翻译选中文本
      if (e.ctrlKey && e.shiftKey && e.key === 'T') {
        e.preventDefault();
        this.handleQuickTranslation();
      }
      
      // Ctrl+Shift+R 朗读选中文本
      if (e.ctrlKey && e.shiftKey && e.key === 'R') {
        e.preventDefault();
        this.handleQuickReading();
      }
      
      // ESC 关闭翻译面板
      if (e.key === 'Escape') {
        this.hideTranslationPanel();
      }
    });
    
    // 点击其他地方隐藏面板
    document.addEventListener('click', (e) => {
      if (!this.translationPanel.contains(e.target) && 
          !this.translationPanel.classList.contains('hidden')) {
        // 延迟隐藏，避免与其他点击事件冲突
        setTimeout(() => {
          if (window.getSelection().toString().trim() === '') {
            this.hideTranslationPanel();
          }
        }, 200);
      }
    });
    
    // 窗口大小变化时调整面板位置
    window.addEventListener('resize', () => {
      this.handleWindowResize();
    });
  }
  
  /**
   * 处理文本选择
   */
  handleTextSelection(e) {
    const selection = window.getSelection();
    const selectedText = selection.toString().trim();
    
    // 🔧 忽略空选择或只有空白字符的选择
    if (!selectedText || selectedText.length === 0) {
      return;
    }
    
    // 🔧 忽略翻译面板内部的文本选择
    if (this.translationPanel && !this.translationPanel.classList.contains('hidden')) {
      const range = selection.rangeCount > 0 ? selection.getRangeAt(0) : null;
      if (range) {
        const container = range.commonAncestorContainer;
        const element = container.nodeType === Node.ELEMENT_NODE ? container : container.parentElement;
        
        // 如果选中的文本在翻译面板内，不触发新的翻译
        if (this.translationPanel.contains(element)) {
          console.log('ℹ️ 忽略面板内部的文本选择');
          return;
        }
      }
    }
    
    // 🔧 检查是否正在拖动面板
    if (this.isDragging || this.isResizing) {
      console.log('ℹ️ 正在拖动/调整面板，忽略文本选择');
      return;
    }
    
    this.currentSelection = {
      text: selectedText,
      range: selection.getRangeAt(0),
      x: e.pageX,
      y: e.pageY
    };
    
    // 显示翻译面板
    this.showTranslationPanel(selectedText, e.pageX, e.pageY);
  }
  
  /**
   * 快速翻译快捷键处理
   */
  handleQuickTranslation() {
    const selectedText = window.getSelection().toString().trim();
    if (selectedText) {
      this.translateText(selectedText);
    }
  }
  
  /**
   * 快速朗读快捷键处理
   */
  handleQuickReading() {
    const selectedText = window.getSelection().toString().trim();
    if (selectedText) {
      this.speakText(selectedText);
    }
  }
  
  /**
   * 显示翻译面板
   */
  showTranslationPanel(text, x, y) {
    const panel = this.translationPanel;
    
    // 🔧 检查是否是相同的文本，避免重复翻译
    const currentOriginalText = panel.querySelector('#original-content').textContent;
    const isSameText = currentOriginalText === text;
    
    // 设置原文内容
    panel.querySelector('#original-content').textContent = text;
    
    // 如果面板已经显示且是相同文本，不重新翻译
    if (!panel.classList.contains('hidden') && isSameText) {
      console.log('ℹ️ 面板已显示相同文本，不重新翻译');
      return;
    }
    
    // 如果是新文本，重置翻译内容
    panel.querySelector('#translated-content').textContent = '正在翻译...';
    
    // 如果面板已经显示，只更新内容，不改变位置
    if (!panel.classList.contains('hidden')) {
      console.log('📝 更新翻译内容');
      this.translateText(text);
      return;
    }
    
    // 首次显示时设置到右侧位置
    if (panel.style.right === '' || panel.style.right === 'auto') {
      this.setInitialPosition();
    }
    
    // 显示面板
    panel.classList.remove('hidden');
    
    // 添加显示动画
    panel.style.transform = 'translateX(100%)';
    panel.style.opacity = '0';
    
    // 使用requestAnimationFrame确保动画流畅
    requestAnimationFrame(() => {
      panel.style.transition = 'transform 0.3s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.3s ease';
      panel.style.transform = 'translateX(0)';
      panel.style.opacity = '1';
    });
    
    // 开始翻译
    this.translateText(text);
  }
  
  /**
   * 隐藏翻译面板
   */
  hideTranslationPanel() {
    const panel = this.translationPanel;
    
    // 停止朗读
    this.stopSpeaking();
    
    // 🔧 中断正在进行的翻译任务
    if (this.isTranslating && this.abortController) {
      console.log('⚠️ 中断翻译任务');
      this.abortController.abort();
      this.abortController = null;
      this.isTranslating = false;
    }
    
    // 添加退出动画
    panel.style.transition = 'transform 0.3s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.3s ease';
    panel.style.transform = 'translateX(100%)';
    panel.style.opacity = '0';
    
    // 动画完成后隐藏面板
    setTimeout(() => {
      panel.classList.add('hidden');
      panel.style.transform = '';
      panel.style.opacity = '';
      panel.style.transition = '';
    }, 300);
    
    this.currentSelection = null;
  }
  
  /**
   * 翻译文本
   */
  async translateText(text, targetLanguage = null) {
    const panel = this.translationPanel;
    const translatedContent = panel.querySelector('#translated-content');
    
    console.log('开始翻译:', { 
      textLength: text.length, 
      targetLanguage, 
      settings: this.settings 
    });
    
    // 根据文本长度显示不同的加载提示
    const loadingText = text.length > 1000 
      ? `正在翻译长文本 (${text.length} 字符)...` 
      : '正在翻译...';
    
    translatedContent.textContent = loadingText;
    translatedContent.className = 'text-content loading';
    
    try {
      // 判断是否使用本地模型
      if (this.settings.aiProvider === 'local') {
        // 🔧 使用 requestIdleCallback 优化性能，避免阻塞UI
        const result = await new Promise((resolve, reject) => {
          const performTranslation = async () => {
            try {
              const translationResult = await this.translateWithLocalModel(text);
              resolve(translationResult);
            } catch (error) {
              reject(error);
            }
          };
          
          // 如果浏览器支持 requestIdleCallback，使用它来避免阻塞
          if (typeof requestIdleCallback !== 'undefined') {
            requestIdleCallback(() => performTranslation(), { timeout: 100 });
          } else {
            // 否则使用 setTimeout 作为降级方案
            setTimeout(() => performTranslation(), 0);
          }
        });
        
        // 如果翻译被取消，不更新UI
        if (!result) {
          return;
        }
        
        translatedContent.textContent = result.text;
        translatedContent.className = 'text-content success';
        
        // 显示总结（如果有）
        this.displaySummary(result.summary);
        
        return;
      }
      
      // 其他翻译服务（通过background.js）
      const response = await new Promise((resolve, reject) => {
        chrome.runtime.sendMessage({
          action: 'translate',
          text: text,
          targetLanguage: targetLanguage || this.settings.targetLanguage
        }, (response) => {
          // 检查Chrome运行时错误
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
            return;
          }
          
          // 检查响应是否存在
          if (!response) {
            reject(new Error('未收到后台脚本响应'));
            return;
          }
          
          resolve(response);
        });
      });
      
      if (response && response.success) {
        translatedContent.textContent = response.data.text;
        translatedContent.className = 'text-content success';
        
        console.log('翻译成功:', {
          originalLength: text.length,
          translatedLength: response.data.text.length
        });
        
        // 显示总结（如果有）
        this.displaySummary(response.data.summary);
        
        // 如果启用了自动朗读
        if (this.settings.enableTTS && this.settings.autoRead) {
          setTimeout(() => {
            this.speakText(response.data.text);
          }, 500);
        }
      } else {
        throw new Error(response ? response.error : '翻译服务无响应');
      }
    } catch (error) {
      console.error('翻译失败:', error);
      translatedContent.textContent = `翻译失败: ${error.message}`;
      translatedContent.className = 'text-content error';
    }
  }
  
  /**
   * 显示翻译总结
   */
  displaySummary(summary) {
    const summarySection = this.translationPanel.querySelector('#summary-section');
    const summaryContent = this.translationPanel.querySelector('#summary-content');
    
    if (!summarySection || !summaryContent) {
      return;
    }
    
    // 总是更新内容
    if (summary) {
      summaryContent.textContent = summary;
      summaryContent.className = 'text-content summary-content';
      
      console.log('📋 总结内容已更新:', summary);
      console.log('📋 总结类型:', this.settings.enableSummary ? 'DeepSeek智能总结' : '简单总结');
      
      // 总是显示总结（无论是简单总结还是DeepSeek智能总结）
      summarySection.style.display = 'block';
      
      // 添加动画效果
      summarySection.style.opacity = '0';
      summarySection.style.transform = 'translateY(-10px)';
      
      setTimeout(() => {
        summarySection.style.transition = 'opacity 0.3s ease, transform 0.3s ease';
        summarySection.style.opacity = '1';
        summarySection.style.transform = 'translateY(0)';
      }, 100);
      
      console.log('✅ 总结区域已显示');
    } else {
      summarySection.style.display = 'none';
      console.log('ℹ️ 无总结内容（文本过短）');
    }
  }
  
  /**
   * 朗读文本
   */
  async speakText(text) {
    try {
      const response = await new Promise((resolve, reject) => {
        chrome.runtime.sendMessage({
          action: 'speak',
          text: text
        }, (response) => {
          // 检查Chrome运行时错误
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
            return;
          }
          
          // 检查响应是否存在
          if (!response) {
            reject(new Error('未收到后台脚本响应'));
            return;
          }
          
          resolve(response);
        });
      });
      
      if (!response || !response.success) {
        console.error('朗读失败:', response ? response.error : '朗读服务无响应');
      }
    } catch (error) {
      console.error('朗读失败:', error);
    }
  }
  
  /**
   * 使用本地模型翻译
   */
  async translateWithLocalModel(text) {
    const panel = this.translationPanel;
    const translatedContent = panel.querySelector('#translated-content');
    
    // 创建新的中断控制器
    this.abortController = new AbortController();
    this.isTranslating = true;
    
    try {
      // 获取模型类型
      const modelType = this.settings.localModelType || 'en-zh';
      
      console.log('📦 本地模型翻译开始:', {
        modelType,
        textLength: text.length,
        hasTranslator: !!this.localTranslator
      });
      
      // 检查是否被中断
      if (this.abortController.signal.aborted) {
        throw new Error('翻译已取消');
      }
      
      // 初始化或重新加载翻译器（如果模型类型变更）
      if (!this.localTranslator || this.localTranslator.currentModelKey !== modelType) {
        console.log('🔧 初始化本地翻译器，模型:', modelType);
        
        // 销毁旧实例
        if (this.localTranslator) {
          console.log('♻️ 销毁旧翻译器实例');
          this.localTranslator.destroy();
        }
        
        // 检查模块是否加载
        if (typeof LocalTranslator === 'undefined') {
          throw new Error('本地翻译模块未加载，请检查manifest.json配置');
        }
        
        // 创建新实例
        this.localTranslator = new LocalTranslator();
        this.localTranslator.currentModelKey = modelType;
        
        // 显示加载提示
        translatedContent.textContent = '正在初始化翻译模型...首次使用需下载模型文件，请稍候...';
        translatedContent.className = 'text-content loading';
        
        // 检查是否被中断
        if (this.abortController.signal.aborted) {
          throw new Error('翻译已取消');
        }
        
        // 初始化Worker
        console.log('⚙️ 初始化Web Worker...');
        await this.localTranslator.init(modelType);
        
        // 检查是否被中断
        if (this.abortController.signal.aborted) {
          throw new Error('翻译已取消');
        }
        
        // 加载模型
        console.log('📥 开始加载模型...');
        translatedContent.textContent = '正在下载模型文件...这可能需要1-2分钟，请耐心等待';
        
        await this.localTranslator.loadModel(modelType);
        
        console.log('✅ 模型加载完成');
        translatedContent.textContent = '模型加载完成，正在翻译...';
      } else {
        console.log('♻️ 使用已加载的模型');
        
        // 检查模型是否真的加载完成
        if (!this.localTranslator.isModelLoaded) {
          console.log('⏳ 模型正在加载中，等待完成...');
          translatedContent.textContent = '模型正在加载中，请稍候...';
          await this.localTranslator.loadPromise;
        }
      }
      
      // 检查是否被中断
      if (this.abortController.signal.aborted) {
        throw new Error('翻译已取消');
      }
      
      // 转换语言代码
      const sourceLang = this.localTranslator.convertLanguageCode(this.settings.sourceLanguage);
      const targetLang = this.localTranslator.convertLanguageCode(this.settings.targetLanguage);
      
      console.log('🌐 开始翻译:', { sourceLang, targetLang });
      translatedContent.textContent = '正在翻译...';
      
      // 执行翻译
      const result = await this.localTranslator.translate(text, sourceLang, targetLang);
      
      // 检查是否被中断
      if (this.abortController.signal.aborted) {
        throw new Error('翻译已取消');
      }
      
      console.log('✅ 本地模型翻译完成:', {
        model: result.model,
        originalLength: text.length,
        translatedLength: result.text.length
      });
      
      this.isTranslating = false;
      return result;
      
    } catch (error) {
      this.isTranslating = false;
      
      // 如果是取消操作，不显示错误
      if (error.message === '翻译已取消') {
        console.log('ℹ️ 翻译已被用户取消');
        return null;
      }
      
      console.error('❌ 本地模型翻译失败:', error);
      console.error('错误堆栈:', error.stack);
      
      // 显示友好的错误信息
      let errorMsg = '本地模型翻译失败';
      if (error.message.includes('未加载')) {
        errorMsg += '：请检查扩展配置或重新加载页面';
      } else if (error.message.includes('超时')) {
        errorMsg += '：网络较慢或模型文件较大，建议切换到WiFi后重试';
      } else {
        errorMsg += '：' + error.message;
      }
      
      throw new Error(errorMsg);
    }
  }
  
  /**
   * 停止朗读
   */
  stopSpeaking() {
    try {
      chrome.runtime.sendMessage({
        action: 'stopSpeak'
      }, (response) => {
        if (chrome.runtime.lastError) {
          console.error('停止朗读失败:', chrome.runtime.lastError.message);
          return;
        }
        
        if (response && response.success) {
          console.log('已停止朗读');
        }
      });
    } catch (error) {
      console.error('停止朗读失败:', error);
    }
  }
  
  /**
   * 开始自动翻译模式
   * AI模型集成点 - 可以利用AI进行智能文本识别和翻译
   */
  startAutoTranslation() {
    // 创建观察器监听页面内容变化
    this.observer = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        if (mutation.type === 'childList') {
          mutation.addedNodes.forEach((node) => {
            if (node.nodeType === Node.TEXT_NODE && node.textContent.trim()) {
              this.processTextNode(node);
            } else if (node.nodeType === Node.ELEMENT_NODE) {
              this.processElementNodes(node);
            }
          });
        }
      });
    });
    
    // 开始观察
    this.observer.observe(document.body, {
      childList: true,
      subtree: true
    });
    
    // 处理现有内容
    this.processExistingContent();
  }
  
  /**
   * 处理现有页面内容
   */
  processExistingContent() {
    const textNodes = this.getTextNodes(document.body);
    textNodes.forEach(node => this.processTextNode(node));
  }
  
  /**
   * 处理元素节点
   */
  processElementNodes(element) {
    const textNodes = this.getTextNodes(element);
    textNodes.forEach(node => this.processTextNode(node));
  }
  
  /**
   * 处理文本节点 - AI增强点
   */
  async processTextNode(textNode) {
    const text = textNode.textContent.trim();
    
    // 过滤条件：长度、语言检测等
    if (text.length < 10 || this.isTranslated(textNode)) {
      return;
    }
    
    // 检测是否需要翻译（可以集成AI语言检测）
    if (await this.shouldTranslate(text)) {
      this.addTranslationHover(textNode);
    }
  }
  
  /**
   * 判断是否应该翻译文本
   * AI模型集成点 - 可以使用AI进行语言检测和内容分析
   */
  async shouldTranslate(text) {
    // 简单的语言检测（可以替换为AI模型）
    const chineseRegex = /[\u4e00-\u9fa5]/;
    const englishRegex = /[a-zA-Z]/;
    
    const hasChinese = chineseRegex.test(text);
    const hasEnglish = englishRegex.test(text);
    
    // 根据目标语言决定是否翻译
    if (this.settings.targetLanguage === 'zh-CN') {
      return hasEnglish && !hasChinese;
    } else {
      return hasChinese && !hasEnglish;
    }
  }
  
  /**
   * 添加翻译悬停效果
   */
  addTranslationHover(textNode) {
    const parent = textNode.parentNode;
    if (!parent || parent.classList.contains('ai-translatable')) {
      return;
    }
    
    parent.classList.add('ai-translatable');
    parent.setAttribute('data-original-text', textNode.textContent);
    
    // 添加悬停事件
    parent.addEventListener('mouseenter', () => {
      this.showHoverTranslation(parent);
    });
    
    parent.addEventListener('mouseleave', () => {
      this.hideHoverTranslation(parent);
    });
  }
  
  /**
   * 显示悬停翻译
   */
  async showHoverTranslation(element) {
    const originalText = element.getAttribute('data-original-text');
    
    if (!element.getAttribute('data-translated')) {
      try {
        const response = await new Promise((resolve) => {
          chrome.runtime.sendMessage({
            action: 'translate',
            text: originalText
          }, resolve);
        });
        
        if (response.success) {
          element.setAttribute('data-translated', response.data.text);
          element.title = `原文: ${originalText}\n翻译: ${response.data.text}`;
        }
      } catch (error) {
        console.error('悬停翻译失败:', error);
      }
    }
  }
  
  /**
   * 隐藏悬停翻译
   */
  hideHoverTranslation(element) {
    // 可以在这里添加隐藏逻辑
  }
  
  /**
   * 获取所有文本节点
   */
  getTextNodes(element) {
    const textNodes = [];
    const walker = document.createTreeWalker(
      element,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode: (node) => {
          // 过滤脚本、样式等标签
          const parent = node.parentNode;
          if (parent.tagName === 'SCRIPT' || 
              parent.tagName === 'STYLE' || 
              parent.tagName === 'NOSCRIPT') {
            return NodeFilter.FILTER_REJECT;
          }
          return NodeFilter.FILTER_ACCEPT;
        }
      }
    );
    
    let node;
    while (node = walker.nextNode()) {
      textNodes.push(node);
    }
    
    return textNodes;
  }
  
  /**
   * 检查是否已翻译
   */
  isTranslated(textNode) {
    const parent = textNode.parentNode;
    return parent && parent.classList.contains('ai-translatable');
  }
  
  /**
   * 停止自动翻译
   */
  stopAutoTranslation() {
    if (this.observer) {
      this.observer.disconnect();
      this.observer = null;
    }
    
    // 移除所有翻译标记
    document.querySelectorAll('.ai-translatable').forEach(element => {
      element.classList.remove('ai-translatable');
      element.removeAttribute('data-original-text');
      element.removeAttribute('data-translated');
      element.removeAttribute('title');
    });
  }
}

/**
 * 监听来自后台脚本的消息
 */
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  switch (request.action) {
    case 'showTranslation':
      // 显示翻译结果
      if (translationManager.translationPanel) {
        const panel = translationManager.translationPanel;
        panel.querySelector('#original-content').textContent = request.originalText;
        panel.querySelector('#translated-content').textContent = request.translatedText;
        panel.classList.remove('hidden');
      }
      break;
      
    case 'showError':
      // 显示错误信息
      console.error('翻译错误:', request.message);
      if (translationManager.translationPanel) {
        const panel = translationManager.translationPanel;
        panel.querySelector('#translated-content').textContent = request.message;
        panel.querySelector('#translated-content').className = 'text-content error';
      }
      break;
      
    case 'toggleAutoTranslation':
      // 切换自动翻译模式
      if (request.enabled) {
        translationManager.startAutoTranslation();
      } else {
        translationManager.stopAutoTranslation();
      }
      break;
  }
  
  sendResponse({ success: true });
});

// 初始化翻译管理器
let translationManager;
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    translationManager = new TranslationManager();
  });
} else {
  translationManager = new TranslationManager();
}