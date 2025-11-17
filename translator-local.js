// =============================================================================
// 本地模型翻译服务（主线程版本）
// =============================================================================
// 
// 使用 Transformers.js 在浏览器主线程中运行本地翻译模型
// 优点: 完全离线、隐私保护、无需API密钥、简单易用
// 缺点: 首次加载模型较慢、占用内存较大
// 
// 推荐模型:
// 1. Xenova/opus-mt-en-zh (英中翻译，80MB，小巧快速) - 推荐
// 2. Xenova/m2m100_418M (100种语言，418MB，速度快)
// 3. Xenova/nllb-200-distilled-600M (200种语言，600MB，质量好)
// 
// =============================================================================

/**
 * 本地翻译管理器（主线程模式）
 */
class LocalTranslator {
  constructor() {
    this.isInitialized = false;
    this.isModelLoaded = false;
    this.isLoading = false;
    this.translator = null;
    this.currentModel = null;
    this.loadPromise = null;
    
    // 支持的模型配置
    this.models = {
      'nllb-600m': {
        name: 'Xenova/nllb-200-distilled-600M',
        description: '多语言翻译模型，支持200种语言，质量高',
        size: '600MB',
        languages: 200
      },
      'm2m100': {
        name: 'Xenova/m2m100_418M',
        description: '多对多翻译模型，支持100种语言，速度快',
        size: '418MB',
        languages: 100
      },
      'en-zh': {
        name: 'Xenova/opus-mt-en-zh',
        description: '英中翻译专用模型，小巧快速',
        size: '80MB',
        languages: 2
      }
    };
  }

  /**
   * 初始化本地翻译器（主线程方案）
   */
  async init(modelKey = 'en-zh') {
    if (this.isInitialized) {
      console.log('✅ 翻译器已初始化');
      return;
    }

    try {
      console.log('🔧 开始初始化本地翻译器（主线程模式）...');
      
      // 使用动态 import 加载 ES 模块版本的 Transformers.js
      if (!window.Transformers) {
        console.log('📦 动态导入 Transformers.js 模块...');
        const transformersUrl = chrome.runtime.getURL('libs/transformers.min.js');
        
        try {
          // 方案：使用动态 import（支持ES模块）
          const module = await import(transformersUrl);
          window.Transformers = module;
          console.log('✅ Transformers.js 模块已导入');
          console.log('可用方法:', Object.keys(module).slice(0, 10).join(', '));
        } catch (importError) {
          console.error('❌ 动态import失败:', importError);
          throw new Error('无法导入 Transformers.js 模块: ' + importError.message);
        }
      } else {
        console.log('✅ Transformers 已存在');
      }

      this.currentModel = this.models[modelKey];
      this.isInitialized = true;
      console.log('✅ 本地翻译器初始化完成，准备加载模型:', this.currentModel.name);
      
    } catch (error) {
      console.error('❌ 初始化本地翻译器失败:', error);
      throw error;
    }
  }

  /**
   * 加载翻译模型
   */
  async loadModel(modelKey = 'en-zh') {
    if (this.isModelLoaded) {
      console.log('模型已加载');
      return;
    }

    if (this.isLoading) {
      console.log('模型正在加载中...');
      return this.loadPromise;
    }

    this.isLoading = true;
    const modelConfig = this.models[modelKey];
    
    console.log('开始在主线程加载模型:', modelConfig.name);

    this.loadPromise = (async () => {
      try {
        // 确保 Transformers.js 已加载
        if (!window.Transformers) {
          throw new Error('Transformers.js 未加载，请先调用 init()');
        }

        console.log('📦 正在下载模型:', modelConfig.name);
        console.log('💡 首次下载可能需要几分钟，模型会缓存在浏览器中');
        
        // 使用 Transformers.pipeline 加载模型
        this.translator = await window.Transformers.pipeline('translation', modelConfig.name, {
          progress_callback: (progress) => {
            if (progress.status === 'progress' && progress.total) {
              const percent = Math.round((progress.loaded / progress.total) * 100);
              console.log(`⬇️ ${progress.file}: ${percent}%`);
            } else if (progress.status === 'done') {
              console.log(`✅ ${progress.file} 下载完成`);
            }
          }
        });

        this.isModelLoaded = true;
        this.isLoading = false;
        console.log('✅ 模型加载完成:', modelConfig.name);
        console.log('ℹ️ 模型已缓存，下次使用将直接加载');
        
        return;
      } catch (error) {
        this.isLoading = false;
        this.loadPromise = null;
        console.error('❌ 模型加载失败:', error);
        throw error;
      }
    })();

    return this.loadPromise;
  }

  /**
   * 翻译文本
   * @param {string} text - 要翻译的文本
   * @param {string} sourceLang - 源语言代码
   * @param {string} targetLang - 目标语言代码
   * @returns {Promise<Object>} 翻译结果
   */
  async translate(text, sourceLang = 'eng_Latn', targetLang = 'zho_Hans') {
    // 等待模型加载完成
    if (this.isLoading) {
      console.log('等待模型加载完成...');
      await this.loadPromise;
    }
    
    if (!this.isModelLoaded || !this.translator) {
      throw new Error('模型未加载，请先调用 loadModel()');
    }

    try {
      console.log('🔄 开始翻译（主线程）...');
      
      // 直接在主线程执行翻译
      const result = await this.translator(text, {
        src_lang: sourceLang,
        tgt_lang: targetLang,
        max_length: 512
      });

      console.log('✅ 翻译完成');
      
      return {
        text: result[0].translation_text,
        sourceLanguage: sourceLang,
        targetLanguage: targetLang,
        model: this.currentModel.name,
        summary: null
      };
    } catch (error) {
      console.error('❌ 翻译失败:', error);
      throw error;
    }
  }

  /**
   * 卸载模型，释放内存
   */
  unloadModel() {
    this.translator = null;
    this.isModelLoaded = false;
    this.loadPromise = null;
    console.log('✅ 模型已卸载');
  }

  /**
   * 销毁翻译器
   */
  destroy() {
    this.unloadModel();
    this.isInitialized = false;
    console.log('✅ 本地翻译器已销毁');
  }

  /**
   * 获取支持的语言列表
   */
  getSupportedLanguages() {
    // NLLB-200 支持的主要语言代码
    return {
      'eng_Latn': '英语',
      'zho_Hans': '简体中文',
      'zho_Hant': '繁体中文',
      'jpn_Jpan': '日语',
      'kor_Hang': '韩语',
      'fra_Latn': '法语',
      'deu_Latn': '德语',
      'spa_Latn': '西班牙语',
      'rus_Cyrl': '俄语',
      'arb_Arab': '阿拉伯语',
      'por_Latn': '葡萄牙语',
      'ita_Latn': '意大利语',
      'tha_Thai': '泰语',
      'vie_Latn': '越南语',
      'ind_Latn': '印度尼西亚语'
    };
  }

  /**
   * 转换标准语言代码到模型语言代码
   */
  convertLanguageCode(standardCode) {
    const codeMap = {
      'en': 'eng_Latn',
      'zh-CN': 'zho_Hans',
      'zh-TW': 'zho_Hant',
      'ja': 'jpn_Jpan',
      'ko': 'kor_Hang',
      'fr': 'fra_Latn',
      'de': 'deu_Latn',
      'es': 'spa_Latn',
      'ru': 'rus_Cyrl',
      'ar': 'arb_Arab',
      'pt': 'por_Latn',
      'it': 'ita_Latn',
      'th': 'tha_Thai',
      'vi': 'vie_Latn',
      'id': 'ind_Latn'
    };

    return codeMap[standardCode] || 'eng_Latn';
  }
}

/**
 * 使用本地模型翻译（集成到 background.js）
 * @param {string} text - 要翻译的文本
 * @param {Object} settings - 翻译设置
 * @returns {Promise<Object>} 翻译结果
 */
async function translateWithLocal(text, settings) {
  try {
    // 获取用户选择的模型类型
    const modelType = settings.localModelType || 'en-zh';
    
    // 检查是否需要重新初始化（模型类型变更）
    if (!self.localTranslator || self.localTranslator.currentModelKey !== modelType) {
      // 如果存在旧的翻译器，先销毁
      if (self.localTranslator) {
        console.log('模型类型已变更，重新加载模型...');
        self.localTranslator.destroy();
      }
      
      console.log('🚀 创建新的本地翻译器，模型:', modelType);
      self.localTranslator = new LocalTranslator();
      self.localTranslator.currentModelKey = modelType; // 记录当前模型
      
      // 初始化翻译器
      await self.localTranslator.init(modelType);
      
      // 加载模型
      await self.localTranslator.loadModel(modelType);
    }

    // 转换语言代码
    const sourceLang = self.localTranslator.convertLanguageCode(settings.sourceLanguage);
    const targetLang = self.localTranslator.convertLanguageCode(settings.targetLanguage);

    console.log('🔄 开始翻译:', { sourceLang, targetLang, textLength: text.length });

    // 执行翻译
    const result = await self.localTranslator.translate(text, sourceLang, targetLang);

    console.log('✅ 本地模型翻译完成:', {
      originalLength: text.length,
      translatedLength: result.text.length,
      model: result.model
    });

    return result;

  } catch (error) {
    console.error('❌ 本地模型翻译失败:', error);
    throw new Error(`本地模型翻译失败: ${error.message}`);
  }
}

// 导出（如果使用ES6模块）
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { LocalTranslator, translateWithLocal };
}
