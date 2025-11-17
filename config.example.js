// DeepSeek API 配置示例
// 使用说明:
// 1. 复制此文件并重命名为 config.js
// 2. 将 your_api_key_here 替换为你的实际API密钥
// 3. 访问 https://platform.deepseek.com 获取API密钥

const DEEPSEEK_CONFIG = {
  // 在这里填写你的DeepSeek API密钥
  apiKey: 'your_api_key_here',
  
  // DeepSeek API地址（通常不需要修改）
  apiUrl: 'https://api.deepseek.com',
  
  // 使用的模型
  model: 'deepseek-chat',
  
  // API请求配置
  maxTokens: 1000,      // 最大生成token数
  temperature: 0.7,     // 生成温度 (0.0-1.0)
  
  // 总结提示词模板
  summaryPrompt: '请用简洁的中文总结以下内容,提取关键信息:\n\n'
};

// 导出配置（支持ES6模块）
if (typeof module !== 'undefined' && module.exports) {
  module.exports = DEEPSEEK_CONFIG;
}
