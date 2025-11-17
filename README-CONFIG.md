# 配置说明

## 环境变量配置方式

本项目使用 `.env` 文件管理敏感配置信息（如API密钥），避免硬编码到代码中。

### 📁 文件说明

- **`.env`** - 实际配置文件（包含真实API密钥，已加入.gitignore）
- **`.env.example`** - 配置模板文件（可以提交到Git）
- **`config.js`** - 自动生成的配置文件（已加入.gitignore）
- **`generate-config.js`** - 配置生成脚本

### 🚀 使用步骤

#### 1. 首次配置

```bash
# 如果没有 .env 文件，复制模板
cp .env.example .env

# 编辑 .env 文件，填入你的 API Key
# DEEPSEEK_API_KEY=sk-your-actual-api-key-here
```

#### 2. 生成配置文件

```bash
# 方式一：使用npm脚本（推荐）
npm run config

# 方式二：直接运行脚本
node generate-config.js
```

#### 3. 加载插件

生成 `config.js` 后，即可在Chrome中加载插件。

### 🔄 修改配置

当需要更新API配置时：

1. 编辑 `.env` 文件
2. 运行 `npm run config` 重新生成配置
3. 重新加载Chrome插件

### ⚠️ 安全提示

- ✅ `.env` 已加入 `.gitignore`，不会被提交到代码仓库
- ✅ `config.js` 已加入 `.gitignore`，不会被提交到代码仓库  
- ❌ **永远不要**将真实的API密钥提交到Git仓库
- ❌ **永远不要**将包含API密钥的文件分享给他人

### 📝 配置项说明

| 变量名 | 说明 | 示例 |
|--------|------|------|
| `DEEPSEEK_API_KEY` | DeepSeek API密钥 | `sk-xxxxx` |
| `DEEPSEEK_API_URL` | API服务地址 | `https://api.deepseek.com` |
| `DEEPSEEK_MODEL` | 使用的模型 | `deepseek-chat` |

### 🛠️ 开发工作流

```bash
# 安装依赖（如果需要）
npm install

# 生成配置并准备开发
npm run dev

# 仅生成配置
npm run config
```

### ❓ 常见问题

**Q: 为什么不直接在代码中写API Key？**  
A: 硬编码API密钥容易导致密钥泄露，使用.env可以更安全地管理敏感信息。

**Q: generate-config.js 做了什么？**  
A: 它从 `.env` 文件读取环境变量，生成 `config.js` 供浏览器插件使用。

**Q: 每次修改.env都要重新生成吗？**  
A: 是的，修改 `.env` 后需要运行 `npm run config` 重新生成 `config.js`。

**Q: 团队协作时如何配置？**  
A: 每个开发者都应该：
1. 复制 `.env.example` 为 `.env`
2. 填入自己的API密钥
3. 运行 `npm run config`
4. `.env` 和 `config.js` 都不会被提交到Git

### 🔗 获取API密钥

访问 [DeepSeek开放平台](https://platform.deepseek.com) 获取你的API密钥。
