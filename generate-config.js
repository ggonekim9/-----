#!/usr/bin/env node
// =============================================================================
// 配置文件生成脚本
// =============================================================================
// 
// 功能: 从 .env 文件读取环境变量，生成 config.js 配置文件
// 用法: node generate-config.js
// 
// =============================================================================

const fs = require('fs');
const path = require('path');

// 读取 .env 文件
function loadEnv(filePath) {
  const envConfig = {};
  
  if (!fs.existsSync(filePath)) {
    console.error('❌ 错误: .env 文件不存在！');
    console.log('💡 请先创建 .env 文件，参考 .env.example');
    process.exit(1);
  }
  
  const envContent = fs.readFileSync(filePath, 'utf-8');
  const lines = envContent.split('\n');
  
  for (const line of lines) {
    // 跳过注释和空行
    if (line.trim().startsWith('#') || !line.trim()) {
      continue;
    }
    
    // 解析键值对
    const match = line.match(/^([^=]+)=(.*)$/);
    if (match) {
      const key = match[1].trim();
      let value = match[2].trim();
      
      // 移除引号
      value = value.replace(/^["']|["']$/g, '');
      
      envConfig[key] = value;
    }
  }
  
  return envConfig;
}

// 生成 config.js 文件
function generateConfig(envConfig) {
  const apiKey = envConfig.DEEPSEEK_API_KEY || '';
  const apiUrl = envConfig.DEEPSEEK_API_URL || 'https://api.deepseek.com';
  const model = envConfig.DEEPSEEK_MODEL || 'deepseek-chat';
  
  // 检查 API Key 是否已配置
  if (!apiKey || apiKey === 'your_api_key_here') {
    console.warn('⚠️  警告: DEEPSEEK_API_KEY 未配置或使用默认值');
    console.warn('💡 请在 .env 文件中设置你的 DeepSeek API Key');
  }
  
  const configContent = `// =============================================================================
// DeepSeek API 配置文件（自动生成）
// =============================================================================
// 
// ⚠️  警告: 此文件由 generate-config.js 自动生成，请勿手动编辑！
// 要修改配置，请编辑 .env 文件，然后运行: node generate-config.js
// 
// 生成时间: ${new Date().toISOString()}
// =============================================================================

const DEEPSEEK_CONFIG = {
  // ========== API认证配置 ==========
  apiKey: '${apiKey}',  // DeepSeek API密钥（从 .env 读取）
  apiUrl: '${apiUrl}',  // API服务地址
  model: '${model}',    // 使用的AI模型
  
  // ========== API请求参数 ==========
  maxTokens: 1000,      // 最大生成token数（限制回复长度）
  temperature: 0.7,     // 生成温度（0-1，越高越随机创新）
  
  // ========== 提示词模板 ==========
  summaryPrompt: '请用简洁的中文总结以下内容,提取关键信息:\\n\\n'
};

// 导出配置（兼容CommonJS模块系统）
if (typeof module !== 'undefined' && module.exports) {
  module.exports = DEEPSEEK_CONFIG;
}
`;
  
  return configContent;
}

// 主函数
function main() {
  console.log('🔧 开始生成配置文件...\n');
  
  const envPath = path.join(__dirname, '.env');
  const configPath = path.join(__dirname, 'config.js');
  
  try {
    // 加载环境变量
    console.log('📖 读取 .env 文件...');
    const envConfig = loadEnv(envPath);
    
    // 生成配置文件
    console.log('✍️  生成 config.js 文件...');
    const configContent = generateConfig(envConfig);
    
    // 写入文件
    fs.writeFileSync(configPath, configContent, 'utf-8');
    
    console.log('\n✅ 配置文件生成成功！');
    console.log(`📁 输出路径: ${configPath}`);
    console.log('\n📋 配置信息:');
    console.log(`   - API URL: ${envConfig.DEEPSEEK_API_URL || 'https://api.deepseek.com'}`);
    console.log(`   - Model: ${envConfig.DEEPSEEK_MODEL || 'deepseek-chat'}`);
    console.log(`   - API Key: ${envConfig.DEEPSEEK_API_KEY ? '***' + envConfig.DEEPSEEK_API_KEY.slice(-8) : '未配置'}`);
    
  } catch (error) {
    console.error('\n❌ 生成配置文件失败:', error.message);
    process.exit(1);
  }
}

// 执行
main();
